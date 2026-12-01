// The merge train's thin GitHub adapter: it reads the pull request state a tick
// needs and posts the required `merge-train` check run. Everything from
// GitHub is untrusted, so each response is checked as it is read and a
// malformed one throws (a tick that cannot read GitHub posts nothing). All
// calls go through a `Gh` runner: production shells out to `gh`, tests feed
// recorded responses (./fixtures). The repository comes from `GH_REPO`.

import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { chooseBase, COMPARE_CAP } from "../catch-up-tests.ts";
import { trustedRuns } from "../shot-carry-over.ts";

/** Runs `gh` with the arguments and resolves to its stdout; rejects on failure. */
export type Gh = (args: readonly string[]) => Promise<string>;

/** What the train remembers about a PR's `merge-train` check run. */
export interface TrainMeta {
  /** The `main` commit the group was checked on top of. */
  checkedMain: string;
  /** The PR numbers checked together. */
  group: number[];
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

const SHA = /^[0-9a-f]{40}$/;

/** The `gh` that production uses. */
export const ghCli: Gh = async (args) => {
  const { stdout } = await promisify(execFile)("gh", [...args], {
    maxBuffer: 256 * 1024 * 1024,
  });
  return stdout;
};

// ---- validation helpers: each narrows an untrusted value or throws ----

function bad(what: string): never {
  throw new Error(`github: unexpected response (${what})`);
}

/** An array (Array.isArray alone narrows to any[]). */
function arr(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) return bad(what);
  const items: unknown[] = v;
  return items;
}

function rec(v: unknown, what: string): object {
  if (typeof v === "object" && v !== null && !Array.isArray(v)) return v;
  return bad(what);
}

function field(v: unknown, key: string, what: string): unknown {
  return Reflect.get(rec(v, what), key);
}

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

function list(v: unknown, key: string, what: string): unknown[] {
  return arr(field(v, key, what), `${what}.${key}`);
}

function parse(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return bad(`${what} is not JSON`);
  }
}

function sha(v: string, what: string): string {
  return SHA.test(v) ? v : bad(`${what} is not a commit sha`);
}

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

/** The newest run of each check name (a rerun replaces the earlier result). */
function latestByName(contexts: Context[]): Map<string, Context> {
  const latest = new Map<string, Context>();
  for (const c of contexts) {
    const old = latest.get(c.name);
    if (old === undefined || c.at >= old.at) latest.set(c.name, c);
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
    return { checkedMain, group: numbers };
  } catch {
    return undefined;
  }
}

/** The required check names from the branch protection response. */
function requiredNames(json: string): string[] {
  const what = "required_status_checks";
  const body = parse(json, what);
  const checks = list(body, "checks", what).map((c) => str(c, "context", what));
  const names =
    checks.length > 0
      ? checks
      : list(body, "contexts", what).map((c) =>
          typeof c === "string" ? c : bad(`${what}.contexts`),
        );
  return names.filter((n) => n !== TRAIN_CHECK);
}

const QUERY = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, baseRefName: "main", first: 50, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number isDraft mergeable headRefOid headRefName
        autoMergeRequest { enabledAt }
        reviewThreads(first: 100) { pageInfo { hasNextPage } nodes { isResolved } }
        commits(last: 1) { nodes { commit { statusCheckRollup {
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

/** The open pull requests to `main` that may be landed: not a draft,
 * auto-merge requested, mergeable, no unresolved review thread and every
 * required check but `merge-train` green on the head. */
export async function readyPrs(gh: Gh): Promise<ReadyPr[]> {
  const repo = repoName();
  const [owner = "", name = ""] = repo.split("/");
  const required = requiredNames(
    await gh([
      "api",
      `repos/${repo}/branches/main/protection/required_status_checks`,
    ]),
  );
  if (required.length === 0) bad("no required checks, so nothing can be ready");

  const ready: ReadyPr[] = [];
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
    for (const node of list(prs, "nodes", "pullRequests")) {
      const pr = readyPr(node, required);
      if (pr !== undefined) ready.push(pr);
    }
    const info = field(prs, "pageInfo", "pullRequests");
    if (field(info, "hasNextPage", "pageInfo") !== true) return ready;
    after = str(info, "endCursor", "pageInfo");
  }
  return bad("more than 2,000 open pull requests");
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
  const commit = list(field(node, "commits", what), "nodes", "commits")[0];
  const rollup = field(
    field(commit, "commit", "commit"),
    "statusCheckRollup",
    "commit",
  );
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

  if (field(node, "isDraft", what) !== false) return undefined;
  if (field(node, "autoMergeRequest", what) === null) return undefined;
  if (field(node, "mergeable", what) !== "MERGEABLE" || open || !complete)
    return undefined;
  const checks = required.map((n) => latest.get(n));
  if (checks.some((c) => c?.result !== "SUCCESS")) return undefined;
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
    ...(meta && conclusion && { trainCheck: { ...meta, conclusion } }),
  };
}

// ---- what a PR was tested against, and what changed ----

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
      const text = readFileSync(join(dir, "tested-base.json"), "utf8");
      const mine = parse(text, "tested-base");
      if (
        field(mine, "head", "tested-base") !== headSha ||
        field(mine, "pr", "tested-base") !== pr
      )
        continue;
      const base = chooseBase([text], "");
      if (base !== "") return base;
    } catch {
      // this run has no readable artifact: try the next one
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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
  const compare = await pages(
    gh,
    `repos/${repoName()}/compare/${sha(base, "base")}...${sha(head, "head")}`,
  );
  const files = compare.flatMap((p) => list(p, "files", "compare"));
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

/** The numbers of the PRs merged into `main` after `sha`, oldest first. */
export async function mainSince(gh: Gh, sha0: string): Promise<number[]> {
  const compare = await pages(
    gh,
    `repos/${repoName()}/compare/${sha(sha0, "sha")}...main`,
  );
  const commits = compare.flatMap((p) => list(p, "commits", "compare"));
  const total = compare.map((p) => field(p, "total_commits", "compare"));
  if (total.some((t) => typeof t !== "number" || t !== commits.length))
    bad("compare commits cut off");
  const merged: number[] = [];
  for (const c of commits) {
    const message = str(field(c, "commit", "commit"), "message", "commit");
    const m = /^Merge pull request #(\d+) /.exec(message);
    if (m?.[1] !== undefined) merged.push(Number(m[1]));
  }
  return merged;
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
    `output[text]=${JSON.stringify({ checkedMain: meta.checkedMain, group: meta.group })}`,
  ]);
}

/** Merges `main` into the PR's branch, if its head is still `expectedHead`. */
export async function updateBranch(
  gh: Gh,
  pr: number,
  expectedHead: string,
): Promise<void> {
  if (!Number.isInteger(pr)) bad("pull request number");
  await gh([
    "api",
    "-X",
    "PUT",
    `repos/${repoName()}/pulls/${pr}/update-branch`,
    "-f",
    `expected_head_sha=${sha(expectedHead, "expectedHead")}`,
  ]);
}
