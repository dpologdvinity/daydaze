// The merge train's thin GitHub adapter: it reads the pull request state a tick
// needs and posts the required `merge-train` check run. Everything from
// GitHub is untrusted, so each response is checked as it is read and a
// malformed one throws (a tick that cannot read GitHub posts nothing). All
// calls go through a `Gh` runner: production shells out to `gh`, tests feed
// recorded responses (./fixtures). The repository comes from `GH_REPO`.

import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { chooseBase, COMPARE_CAP } from "../ci/catch-up-tests.ts";
import { trustedRuns } from "../shots/shot-carry-over.ts";

/** Runs `gh` with the arguments and resolves to its stdout; rejects on failure. */
export type Gh = (args: readonly string[]) => Promise<string>;

/** What the train remembers about a PR's `merge-train` check run. */
export interface TrainMeta {
  /** The `main` commit the group was checked on top of. */
  checkedMain: string;
  /** The PR numbers checked together. */
  group: number[];
  /** On a failure: 1 for the first, 2 once it was re-checked and failed again
   * (or stalled); only a 2 keeps the PR out of the next tick. Absent counts as
   * not yet retried. */
  attempt?: 1 | 2;
}

/** A pull request that may be landed. */
export interface ReadyPr {
  number: number;
  headSha: string;
  headRef: string;
  /** When its last required check finished (ISO 8601, so strings sort). */
  readyAt: string;
  /** The train's own check on this head, if it posted one. */
  trainCheck?: TrainMeta & { conclusion: "success" | "failure" | "pending" };
}

/** The name of the required check the train posts. */
export const TRAIN_CHECK = "merge-train";

/** The compare API lists commits and files up to this many; pulls/files stops at 3,000. */
const PR_FILES_CAP = 3000;

/** A full 40-character commit SHA (anything shorter is refused before it reaches a URL). */
const SHA = /^[0-9a-f]{40}$/;

/** Results that satisfy a required check (a skipped or neutral one counts). */
const PASSING: ReadonlySet<string> = new Set(["SUCCESS", "SKIPPED", "NEUTRAL"]);

/** A `gh` that authenticates as the owner of `token` (else as the ambient
 * `GH_TOKEN`); the train uses a second one for PR branch updates. */
export const ghAs =
  (token?: string): Gh =>
  async (args) => {
    const { stdout } = await promisify(execFile)("gh", [...args], {
      maxBuffer: 256 * 1024 * 1024,
      env:
        token === undefined ? process.env : { ...process.env, GH_TOKEN: token },
    });
    return stdout;
  };

// ---- validation helpers: each narrows an untrusted value or throws ----

/** Throws the uniform "unexpected response" error. */
function bad(what: string): never {
  throw new Error(`github: unexpected response (${what})`);
}

/** An array (Array.isArray alone narrows to any[]). */
function arr(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) return bad(what);
  const items: unknown[] = v;
  return items;
}

/** A plain (non-array) object, or throws. */
function rec(v: unknown, what: string): object {
  if (typeof v === "object" && v !== null && !Array.isArray(v)) return v;
  return bad(what);
}

/** Reads `key` from an object value (undefined when absent); throws if `v` is not an object. */
function field(v: unknown, key: string, what: string): unknown {
  return Reflect.get(rec(v, what), key);
}

/** A required string field, or throws naming `what.key`. */
function str(v: unknown, key: string, what: string): string {
  const x = field(v, key, what);
  return typeof x === "string" ? x : bad(`${what}.${key}`);
}

/** A string, or undefined for null / absent. */
function optStr(v: unknown, key: string, what: string): string | undefined {
  const x = field(v, key, what);
  if (x === null || x === undefined) return undefined;
  return typeof x === "string" ? x : bad(`${what}.${key}`);
}

/** A required array field. */
function list(v: unknown, key: string, what: string): unknown[] {
  return arr(field(v, key, what), `${what}.${key}`);
}

/** JSON.parse that throws the uniform error instead of a SyntaxError. */
function parse(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return bad(`${what} is not JSON`);
  }
}

/** Passes a full commit SHA through, else throws (guards values interpolated into API paths). */
function sha(v: string, what: string): string {
  return SHA.test(v) ? v : bad(`${what} is not a commit sha`);
}

/** The `owner/name` from GH_REPO, validated before it is used in any API path. */
function repoName(): string {
  const repo = process.env.GH_REPO ?? "";
  return /^[\w.-]+\/[\w.-]+$/.test(repo)
    ? repo
    : bad("GH_REPO is not owner/name");
}

/** `gh api --paginate --slurp`: every page of a list endpoint, as an array. */
async function pages(gh: Gh, path: string): Promise<unknown[]> {
  return arr(
    parse(await gh(["api", "--paginate", "--slurp", path]), path),
    `${path} pages`,
  );
}

// ---- the ready set ----

/** One required-check candidate from a head's status rollup, normalized. */
interface Context {
  name: string;
  /** SUCCESS, FAILURE, PENDING, NEUTRAL...: a check run's conclusion once it
   * completed, else PENDING; a commit status's state. */
  result: string;
  /** When it finished (or started, or was created), ISO 8601. */
  at: string;
  text?: string | undefined;
}

/** Normalizes a rollup node (a CheckRun or a commit StatusContext) into a Context. */
function parseContext(node: unknown): Context {
  const what = "rollup context";
  if (field(node, "__typename", what) === "StatusContext") {
    return {
      name: str(node, "context", what),
      result: str(node, "state", what),
      at: str(node, "createdAt", what),
    };
  }
  const done = str(node, "status", what) === "COMPLETED";
  const finished = optStr(node, "completedAt", what);
  return {
    name: str(node, "name", what),
    result: done ? (optStr(node, "conclusion", what) ?? "PENDING") : "PENDING",
    at: finished ?? optStr(node, "startedAt", what) ?? "",
    text: optStr(node, "text", what),
  };
}

/** How little a result lets through: pending, then a failure, then a pass. */
function strictness(c: Context): number {
  return c.result === "PENDING" ? 2 : PASSING.has(c.result) ? 0 : 1;
}

/** The newest run of each check name (a rerun replaces the earlier result).
 * For a required check, a run still in progress always replaces a finished
 * one, whatever the timestamps say, and a finished run replaces it only when
 * it ended later; the `merge-train` check is the newest run, running or not. */
function latestByName(contexts: Context[]): Map<string, Context> {
  const latest = new Map<string, Context>();
  for (const c of contexts) {
    const old = latest.get(c.name);
    // `running` = a check still in progress; `byClock` = compare by timestamp (see above)
    const running = (x: Context): boolean => x.result === "PENDING";
    // One rule whatever the response order: running beats finished and the
    // clock decides between two of the same kind. The train's own check is
    // the exception: its pending is a run that is never completed, and GitHub
    // counts the newest run, so there the newest wins, running or not.
    const byClock =
      old === undefined ||
      c.name === TRAIN_CHECK ||
      running(c) === running(old);
    // Equal times: the less permissive result wins (pending, then a failure,
    // then a pass), then the larger text, so the answer never depends on the
    // order of the response.
    const newer = (o: Context): boolean =>
      c.at !== o.at
        ? c.at > o.at
        : strictness(c) !== strictness(o)
          ? strictness(c) > strictness(o)
          : (c.text ?? "") >= (o.text ?? "");
    if (old === undefined || (byClock ? newer(old) : running(c)))
      latest.set(c.name, c);
  }
  return latest;
}

/** The train's meta from a check run's `output.text`, or undefined if unreadable. */
function parseMeta(text: string | undefined): TrainMeta | undefined {
  if (text === undefined) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    const checkedMain = str(parsed, "checkedMain", "meta");
    const group = list(parsed, "group", "meta");
    if (!SHA.test(checkedMain)) return undefined;
    const numbers = group.filter((n) => typeof n === "number");
    if (numbers.length !== group.length) return undefined;
    const attempt: unknown = Reflect.get(rec(parsed, "meta"), "attempt");
    return {
      checkedMain,
      group: numbers,
      ...((attempt === 1 || attempt === 2) && { attempt }),
    };
  } catch {
    return undefined;
  }
}

/** One page (50) of open PRs to main with everything `readyPr` needs: draft and
 * fork flags, auto-merge, mergeability, review-thread state and the head commit's checks.
 * Threads and checks are first-100 lists; their `hasNextPage` flags make a long one count as not ready. */
const QUERY = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, baseRefName: "main", first: 50, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number isDraft isCrossRepository mergeable headRefOid headRefName
        autoMergeRequest { enabledAt }
        reviewThreads(first: 100) { pageInfo { hasNextPage } nodes { isResolved } }
        commits(last: 1) { nodes { commit { oid statusCheckRollup {
          contexts(first: 100) {
            pageInfo { hasNextPage }
            nodes {
              __typename
              ... on CheckRun { name status conclusion startedAt completedAt text }
              ... on StatusContext { context state createdAt }
            }
          }
        } } } }
      }
    }
  }
}`;

/** Every open pull request to `main` as a raw GraphQL node, all pages. */
export async function openPrNodes(gh: Gh): Promise<unknown[]> {
  const [owner = "", name = ""] = repoName().split("/");
  const nodes: unknown[] = [];
  let after: string | undefined;
  for (let page = 0; page < 40; page++) {
    const args = [
      "api",
      "graphql",
      "-f",
      `query=${QUERY}`,
      "-f",
      `owner=${owner}`,
      "-f",
      `name=${name}`,
    ];
    if (after !== undefined) args.push("-f", `after=${after}`);
    const body = parse(await gh(args), "pull requests");
    if (field(body, "errors", "pull requests") !== undefined)
      bad("graphql errors");
    const prs = field(
      field(field(body, "data", "pull requests"), "repository", "data"),
      "pullRequests",
      "repository",
    );
    nodes.push(...list(prs, "nodes", "pullRequests"));
    const info = field(prs, "pageInfo", "pullRequests");
    const more = field(info, "hasNextPage", "pageInfo");
    if (more === false) return nodes;
    // only a literal true continues; a missing or odd flag is not the last page
    if (more !== true) bad("pageInfo.hasNextPage");
    after = str(info, "endCursor", "pageInfo");
  }
  return bad("more than 2,000 open pull requests");
}

/** The open pull requests to `main` that may be landed: not a draft,
 * auto-merge requested, mergeable, no unresolved review thread and every
 * required check (`requiredChecks`, which the caller reads from its config
 * since the token can't read branch protection; `merge-train` is ignored)
 * passing on the head: SUCCESS, SKIPPED or NEUTRAL, as branch protection counts. */
export async function readyPrs(
  gh: Gh,
  requiredChecks: readonly string[],
  nodes?: readonly unknown[],
): Promise<ReadyPr[]> {
  const required = requiredChecks.filter((n) => n !== TRAIN_CHECK);
  if (required.length === 0) bad("no required checks, so nothing can be ready");
  const ready: ReadyPr[] = [];
  for (const node of nodes ?? (await openPrNodes(gh))) {
    const pr = readyPr(node, required);
    if (pr !== undefined) ready.push(pr);
  }
  return ready;
}

/** An open PR holding a `merge-train` success on its head. */
export interface Holder {
  number: number;
  headSha: string;
  meta: TrainMeta;
  /** When the success was posted (ISO 8601). */
  at: string;
}

/** Every open PR holding a `merge-train` success on its head, ready or not
 * (a thread reopened after the success makes it not ready, and it would
 * auto-merge the moment it is ready again unless the tick resets it). Pass
 * `nodes` (from `openPrNodes`) to share one read with `readyPrs`. */
export async function trainHolders(
  gh: Gh,
  nodes?: readonly unknown[],
): Promise<Holder[]> {
  const what = "pull request";
  const holders: Holder[] = [];
  for (const node of nodes ?? (await openPrNodes(gh))) {
    const number = field(node, "number", what);
    if (typeof number !== "number") return bad("pull request.number");
    if (fromFork(node)) continue;
    const headSha = sha(str(node, "headRefOid", what), "headRefOid");
    const commit = field(
      list(field(node, "commits", what), "nodes", "commits")[0],
      "commit",
      "commit",
    );
    const rollup = field(commit, "statusCheckRollup", "commit");
    // the rollup is for the newest commit; if that is not the head, don't trust it
    if (
      str(commit, "oid", "commit") !== headSha ||
      rollup === null ||
      rollup === undefined
    )
      continue;
    const contexts = field(rollup, "contexts", "rollup");
    // a rollup of more than 100 contexts may hide the train's check: ask for
    // that check run alone rather than conclude there is none
    const complete =
      field(
        field(contexts, "pageInfo", "contexts"),
        "hasNextPage",
        "pageInfo",
      ) === false;
    const train = complete
      ? latestByName(list(contexts, "nodes", "contexts").map(parseContext)).get(
          TRAIN_CHECK,
        )
      : await latestTrainRun(gh, headSha);
    const meta =
      train?.result === "SUCCESS" ? parseMeta(train.text) : undefined;
    // the check run belongs to a commit, which several PRs can share: it
    // counts for this PR only if the checked group named it
    if (train && meta?.group.includes(number))
      holders.push({ number, headSha, meta, at: train.at });
  }
  return holders;
}

/** The newest `merge-train` check run on a commit, read straight from the
 * checks API (for a head whose status rollup is longer than one page). */
async function latestTrainRun(
  gh: Gh,
  headSha: string,
): Promise<Context | undefined> {
  const what = "check runs";
  const body = parse(
    await gh([
      "api",
      `repos/${repoName()}/commits/${sha(headSha, "headSha")}/check-runs?check_name=${TRAIN_CHECK}&filter=latest`,
    ]),
    what,
  );
  const run = list(body, "check_runs", what)[0];
  if (run === undefined) return undefined;
  const done = str(run, "status", what) === "completed";
  const output = field(run, "output", what);
  return {
    name: TRAIN_CHECK,
    result: done
      ? (optStr(run, "conclusion", what) ?? "pending").toUpperCase()
      : "PENDING",
    at:
      optStr(run, "completed_at", what) ??
      optStr(run, "started_at", what) ??
      "",
    text: output === null ? undefined : optStr(output, "text", what),
  };
}

/** True for a pull request from a fork. The train admits only same-repository
 * PRs (their authors already run code with the repository's access in their
 * own PR workflows); a missing or non-boolean field throws, never counts as
 * same-repository. */
function fromFork(node: unknown): boolean {
  const cross = field(node, "isCrossRepository", "pull request");
  return typeof cross === "boolean" ? cross : bad("isCrossRepository");
}

/** The sha `main` points at. */
export async function mainHead(gh: Gh): Promise<string> {
  const body = parse(
    await gh(["api", `repos/${repoName()}/commits/main`]),
    "main",
  );
  return sha(str(body, "sha", "main"), "main head");
}

/** The ready PR for one GraphQL node, or undefined when it is not ready. */
function readyPr(
  node: unknown,
  required: readonly string[],
): ReadyPr | undefined {
  const what = "pull request";
  const number = field(node, "number", what);
  if (typeof number !== "number") return bad("pull request.number");
  const headSha = sha(str(node, "headRefOid", what), "headRefOid");
  const headRef = str(node, "headRefName", what);
  // read everything first so a malformed node throws even for a draft
  const threads = field(node, "reviewThreads", what);
  const open =
    field(
      field(threads, "pageInfo", "reviewThreads"),
      "hasNextPage",
      "pageInfo",
    ) !== false ||
    list(threads, "nodes", "reviewThreads").some(
      (t) => field(t, "isResolved", "reviewThread") !== true,
    );
  const commit = field(
    list(field(node, "commits", what), "nodes", "commits")[0],
    "commit",
    "commit",
  );
  // the rollup is for the newest commit; if that is not the head, don't trust it
  const rollupIsHead = str(commit, "oid", "commit") === headSha;
  const rollup = field(commit, "statusCheckRollup", "commit");
  const contexts =
    rollup === null || rollup === undefined
      ? undefined
      : field(rollup, "contexts", "rollup");
  const complete =
    contexts !== undefined &&
    field(
      field(contexts, "pageInfo", "contexts"),
      "hasNextPage",
      "pageInfo",
    ) === false;
  const latest = latestByName(
    contexts === undefined
      ? []
      : list(contexts, "nodes", "contexts").map(parseContext),
  );

  if (fromFork(node)) return undefined;
  if (field(node, "isDraft", what) !== false) return undefined;
  // null means no auto-merge; anything but null or an object is a bad response
  const autoMerge = field(node, "autoMergeRequest", what);
  if (autoMerge === null) return undefined;
  rec(autoMerge, "pull request.autoMergeRequest");
  if (field(node, "mergeable", what) !== "MERGEABLE" || open || !complete)
    return undefined;
  if (!rollupIsHead) return undefined;
  const checks = required.map((n) => latest.get(n));
  if (!checks.every((c) => c !== undefined && PASSING.has(c.result)))
    return undefined;
  const readyAt = checks.reduce(
    (max, c) => (c !== undefined && c.at > max ? c.at : max),
    "",
  );

  const train = latest.get(TRAIN_CHECK);
  const meta = train && parseMeta(train.text);
  const conclusion =
    train?.result === "SUCCESS"
      ? "success"
      : train?.result === "PENDING"
        ? "pending"
        : train?.result === "NEUTRAL"
          ? undefined
          : "failure";
  return {
    number,
    headSha,
    headRef,
    readyAt,
    // the check run belongs to the commit: trust its meta only if its group named this PR
    ...(meta?.group.includes(number) &&
      conclusion && { trainCheck: { ...meta, conclusion } }),
  };
}

// ---- what a PR was tested against, and what changed ----

/** The text of a run's `tested-base` artifact, or undefined when the run has
 * none (expired or never uploaded). Any other failure (network, rate limit)
 * propagates, so a tick never mistakes an outage for "no artifact". */
async function downloadTestedBase(
  gh: Gh,
  repo: string,
  id: number,
): Promise<string | undefined> {
  const dir = mkdtempSync(join(tmpdir(), "tested-base-"));
  try {
    await gh([
      "run",
      "download",
      String(id),
      "-R",
      repo,
      "-n",
      "tested-base",
      "-D",
      dir,
    ]);
    const file = join(dir, "tested-base.json");
    return existsSync(file) ? readFileSync(file, "utf8") : undefined;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (
      /no valid artifacts found|no artifact matches|artifact .*not found/i.test(
        message,
      )
    )
      return undefined;
    throw error;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The `main` the PR's newest passing `Tests` run for exactly `headSha` was
 * tested against (its `tested-base` artifact), or undefined when no trusted
 * run has one. Only runs of this repository's workflow at `headSha` count
 * (a fork's same-named branch could forge the artifact). */
export async function testedBase(
  gh: Gh,
  pr: number,
  headSha: string,
): Promise<string | undefined> {
  const repo = repoName();
  sha(headSha, "headSha");
  const runs = await gh([
    "api",
    `repos/${repo}/actions/workflows/playwright.yml/runs?event=pull_request&status=success&per_page=30&head_sha=${headSha}`,
  ]);
  const ids = trustedRuns(
    runs,
    repo,
    headSha,
    pr,
    ".github/workflows/playwright.yml",
  );
  for (const id of ids.slice(0, 5)) {
    const text = await downloadTestedBase(gh, repo, id);
    if (text === undefined) continue;
    let mine: unknown;
    try {
      mine = parse(text, "tested-base");
      if (
        field(mine, "head", "tested-base") !== headSha ||
        field(mine, "pr", "tested-base") !== pr
      )
        continue;
    } catch {
      continue; // a malformed artifact: try the next run
    }
    const base = chooseBase([text], "");
    if (base !== "") return base;
  }
  return undefined;
}

/** The files on `head` that differ from `base`, or "everything" when the
 * compare API may have cut the list off (300 files or more). */
export async function changedFiles(
  gh: Gh,
  base: string,
  head: string,
): Promise<string[] | "everything"> {
  // GitHub lists `files` on the first page of a compare only (later pages
  // omit it), so read exactly that page
  const compare = parse(
    await gh([
      "api",
      `repos/${repoName()}/compare/${sha(base, "base")}...${sha(head, "head")}`,
    ]),
    "compare",
  );
  const files = list(compare, "files", "compare");
  if (files.length >= COMPARE_CAP) return "everything";
  return fileNames(files);
}

/** The paths named by compare / pulls file entries (a rename names both). */
function fileNames(files: readonly unknown[]): string[] {
  const names = new Set<string>();
  for (const f of files) {
    names.add(str(f, "filename", "file"));
    const old = optStr(f, "previous_filename", "file");
    if (old !== undefined) names.add(old);
  }
  return [...names];
}

/** A PR's changed files, and the subset it adds. At the API's 3,000-file cap a
 * last "*" entry follows (a path no check can vouch for), as pr-files.sh does. */
export async function prFiles(
  gh: Gh,
  pr: number,
): Promise<{ files: string[]; added: Set<string> }> {
  if (!Number.isInteger(pr)) bad("pull request number");
  const entries = (
    await pages(gh, `repos/${repoName()}/pulls/${pr}/files`)
  ).flatMap((p) => arr(p, "pulls files page"));
  const files = fileNames(entries);
  if (entries.length >= PR_FILES_CAP) files.push("*");
  const added = new Set(
    entries
      .filter((f) => str(f, "status", "file") === "added")
      .map((f) => str(f, "filename", "file")),
  );
  return { files, added };
}

/** What landed on `main` after `sha`, oldest first, one entry per commit on
 * main's first-parent chain: the PR number of a "Merge pull request #N"
 * merge commit, or -1 for anything else (a squash, a direct push, a revert).
 * Commits inside a merged PR are not on that chain, so their messages cannot
 * pass for a merge. Throws when the chain can't be followed back to `sha`
 * within what the compare API returned (it stops at 250 commits). */
export async function mainSince(gh: Gh, sha0: string): Promise<number[]> {
  const compare = await pages(
    gh,
    `repos/${repoName()}/compare/${sha(sha0, "sha")}...main`,
  );
  const commits = compare.flatMap((p) => list(p, "commits", "compare"));
  for (const p of compare) {
    const total = field(p, "total_commits", "compare");
    if (typeof total !== "number" || total !== commits.length)
      bad("compare commits cut off");
  }
  if (commits.length === 0) {
    // nothing after sha, but only if sha really is main's head
    return compare.every((p) => str(p, "status", "compare") === "identical")
      ? []
      : bad("compare is empty but main is not at sha");
  }
  const bySha = new Map<string, { message: string; parents: string[] }>();
  for (const c of commits) {
    bySha.set(str(c, "sha", "commit"), {
      message: str(field(c, "commit", "commit"), "message", "commit"),
      parents: list(c, "parents", "commit").map((x) => str(x, "sha", "parent")),
    });
  }
  const landed: number[] = [];
  // main's head is the newest commit the compare lists
  let at = str(commits[commits.length - 1], "sha", "commit");
  for (let step = 0; at !== sha0; step++) {
    const commit = bySha.get(at);
    const next = commit?.parents[0];
    if (commit === undefined || next === undefined || step > commits.length)
      return bad("main's first-parent chain does not lead back to sha");
    const m = /^Merge pull request #(\d+) /.exec(commit.message);
    landed.push(commit.parents.length >= 2 && m?.[1] ? Number(m[1]) : -1);
    at = next;
  }
  return landed.reverse();
}

// ---- writes ----

/** Posts the `merge-train` check run on a PR head. "pending" is a run still
 * in progress; the others are completed with that conclusion. `meta` rides in
 * `output.text` as one JSON line for `readyPrs` to read back. */
export async function postTrainCheck(
  gh: Gh,
  headSha: string,
  conclusion: "success" | "failure" | "neutral" | "pending",
  summary: string,
  meta: TrainMeta,
): Promise<void> {
  const done = conclusion !== "pending";
  await gh([
    "api",
    "-X",
    "POST",
    `repos/${repoName()}/check-runs`,
    "-f",
    `name=${TRAIN_CHECK}`,
    "-f",
    `head_sha=${sha(headSha, "headSha")}`,
    "-f",
    `status=${done ? "completed" : "in_progress"}`,
    ...(done ? ["-f", `conclusion=${conclusion}`] : []),
    "-f",
    `output[title]=${TRAIN_CHECK}`,
    "-f",
    `output[summary]=${summary}`,
    "-f",
    `output[text]=${JSON.stringify({ checkedMain: meta.checkedMain, group: meta.group, attempt: meta.attempt })}`,
  ]);
}

/** Merges `main` into the PR's branch, if its head is still `expectedHead`.
 * GitHub answers 422 "no new commits on the base branch" when the branch
 * already holds `main`: that is "up-to-date", not a failure. Any other error
 * (a moved head, auth, 5xx) still throws. */
export async function updateBranch(
  gh: Gh,
  pr: number,
  expectedHead: string,
): Promise<"updated" | "up-to-date"> {
  if (!Number.isInteger(pr)) bad("pull request number");
  try {
    await gh([
      "api",
      "-X",
      "PUT",
      `repos/${repoName()}/pulls/${pr}/update-branch`,
      "-f",
      `expected_head_sha=${sha(expectedHead, "expectedHead")}`,
    ]);
  } catch (e) {
    // execFile's message carries gh's stderr: "gh: <message> (HTTP 422)"
    const text = e instanceof Error ? e.message : "";
    if (/HTTP 422/.test(text) && /no new commits/i.test(text))
      return "up-to-date";
    throw e;
  }
  return "updated";
}

/** Headline of the empty commit that restarts a PR's tests; seeing it at the tip means one was already made. */
const RECOVERY_MESSAGE = "ci: refresh merge train test evidence";

/** GraphQL mutation for an empty commit (no file changes) on a branch, guarded by `expectedHeadOid`. */
const REFRESH_TESTS = `mutation($repo: String!, $ref: String!, $head: GitObjectID!, $message: String!) {
  createCommitOnBranch(input: {
    branch: {repositoryNameWithOwner: $repo, branchName: $ref}
    expectedHeadOid: $head
    message: {headline: $message}
    fileChanges: {}
  }) { commit { oid } }
}`;

/** Starts a new pull_request run with an empty commit. GitHub applies it only
 * if the branch still has the expected head. An earlier recovery commit at
 * the tip means this head already had a fresh run, so leave it alone. */
export async function refreshPrTests(
  gh: Gh,
  lander: Gh,
  headRef: string,
  headSha: string,
): Promise<boolean> {
  if (headRef === "main" || headRef.length === 0) bad("PR head branch");
  const repo = repoName();
  const head = sha(headSha, "headSha");
  const commit = parse(
    await gh(["api", `repos/${repo}/git/commits/${head}`]),
    "head commit",
  );
  if (str(commit, "message", "head commit").trimEnd() === RECOVERY_MESSAGE)
    return false;

  const response = parse(
    await lander([
      "api",
      "graphql",
      "-f",
      `query=${REFRESH_TESTS}`,
      "-f",
      `repo=${repo}`,
      "-f",
      `ref=refs/heads/${headRef}`,
      "-f",
      `head=${head}`,
      "-f",
      `message=${RECOVERY_MESSAGE}`,
    ]),
    "recovery commit",
  );
  const what = "recovery commit";
  if (field(response, "errors", what) !== undefined) bad("graphql errors");
  const mutation = field(
    field(response, "data", what),
    "createCommitOnBranch",
    what,
  );
  const created = sha(str(field(mutation, "commit", what), "oid", what), what);
  if (created === head) bad("recovery did not create a new head");
  return true;
}
