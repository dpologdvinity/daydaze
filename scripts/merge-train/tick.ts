// One tick of the merge train, in three phases that run as three workflow
// jobs (see .github/workflows/merge-train.yml) so the code of a pull request
// never runs where a token is:
//
//   plan   reads GitHub, resets stale successes, picks the largest group that
//          cannot affect each other, and asks stale PRs to update when there
//          is no group. Holds the write tokens. Writes a plan.
//   check  merges the group onto main and runs the checks (check-group.sh),
//          bisecting a red group, with no token at all. Writes a result.
//   post   re-reads GitHub and posts the required `merge-train` check on
//          exactly what was checked. Holds the check-writing token only.
//
// The plan and result cross job boundaries as JSON; the result comes from a
// job that ran PR code, so `parseResult` trusts nothing in it that the plan
// does not already name. The decisions are in ./plan.ts and ./interact.ts;
// the GitHub calls in ./github.ts. A GitHub API error propagates, so a failed
// phase posts nothing further (each post is idempotent per sha, so the writes
// made before it are harmless). `runTick` composes the three phases in one
// process, for tests.
//
//   REQUIRED_CHECKS=a,b LANDER_TOKEN=... GH_REPO=owner/repo \
//     node --experimental-strip-types scripts/merge-train/tick.ts plan [--dry-run] --out=plan.json <map-dir>
//   PLAN=<plan json> node --experimental-strip-types scripts/merge-train/tick.ts check --out=result.json
//   PLAN=<plan json> RESULT=<result json> REQUIRED_CHECKS=a,b GH_REPO=owner/repo \
//     node --experimental-strip-types scripts/merge-train/tick.ts post [--dry-run]

import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  readMap,
  specImportClosure,
  type TestMapEntry,
} from "../select-tests.ts";
import {
  changedFiles,
  ghAs,
  mainHead,
  mainSince,
  openPrNodes,
  postTrainCheck,
  prFiles,
  readyPrs,
  refreshPrTests,
  testedBase,
  trainHolders,
  updateBranch,
  type Gh,
  type TrainMeta,
} from "./github.ts";
import { footprint, type Footprint } from "./interact.ts";
import {
  planTick,
  resolveGroup,
  staleSuccesses,
  type Candidate,
} from "./plan.ts";

/** What the plan phase needs. */
export interface PlanDeps {
  /** Reads, and posts the pending resets (the workflow's `GITHUB_TOKEN`). */
  gh: Gh;
  /** Writes PR branch updates that trigger CI; undefined skips updates. */
  lander: Gh | undefined;
  /** The required check names, from the workflow's config. */
  requiredChecks: readonly string[];
  map: readonly TestMapEntry[];
  specImports: ReadonlySet<string>;
  /** Decide and log, post and update nothing. */
  dryRun: boolean;
  /** The clock, for the holder stall rule. */
  now: () => Date;
  log: (line: string) => void;
}

/** What the post phase needs: no lander, no map. */
export type PostDeps = Pick<
  PlanDeps,
  "gh" | "requiredChecks" | "dryRun" | "log"
>;

/** What a whole tick needs, for `runTick`. */
export interface TickDeps extends PlanDeps {
  /** True when `main` plus these heads, merged in order, passes everything. */
  check: (main: string, heads: readonly string[]) => Promise<boolean>;
}

/** The plan phase's output: the group to check, on this `main`. */
export interface Plan {
  mainHead: string;
  /** Oldest first; empty when there is nothing to check. */
  group: Array<{ number: number; headSha: string }>;
}

/** The check phase's output: which PRs of the plan's group landed or failed. */
export interface Result {
  mainHead: string;
  land: number[];
  fail: number[];
  /** Set when a red group's check of `main` alone was red too: nobody is
   * blamed or landed, and the post phase fails the run. */
  mainRed?: true;
}

/** How long GitHub gets to merge a PR after `merge-train` passed on it. */
const STALL_MS = 15 * 60 * 1000;

/** Comment on the failure posted for a PR GitHub never merged. */
const STALL_SUMMARY =
  "GitHub did not merge this within 15 minutes of merge-train passing. Check that REQUIRED_CHECKS in merge-train.yml matches branch protection and that no other rule (reviews) blocks it.";

/** A footprint that interacts with every game change: the delta was too big to list. */
const EVERYTHING: Footprint = {
  files: new Set(),
  game: true,
  tests: "all",
  unknown: true,
};

/** " Run: <url>" when running inside a workflow, else "". */
function runLink(): string {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  return GITHUB_SERVER_URL && GITHUB_REPOSITORY && GITHUB_RUN_ID
    ? ` Run: ${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`
    : "";
}

/** The number of a raw pull request node (github.ts has validated it already). */
const prNumber = (node: unknown): number => {
  const n: unknown = Reflect.get(Object(node), "number");
  if (typeof n !== "number")
    throw new Error("tick: pull request has no number");
  return n;
};

/** Seven-character SHA for logs. */
const short = (sha: string): string => sha.slice(0, 7);
/** `#1, #2` for log and check summaries. */
const prs = (nums: readonly number[]): string =>
  nums.map((n) => `#${n}`).join(", ");

/** Posts (or, in a dry run, logs) a `merge-train` check run. */
function poster(deps: PostDeps) {
  return async (
    pr: { number: number; headSha: string },
    conclusion: "success" | "failure" | "pending",
    summary: string,
    meta: TrainMeta,
  ): Promise<void> => {
    deps.log(
      `${deps.dryRun ? "would post" : "post"} ${conclusion} on #${pr.number}: ${summary}`,
    );
    if (!deps.dryRun)
      await postTrainCheck(
        deps.gh,
        pr.headSha,
        conclusion,
        summary + runLink(),
        meta,
      );
  };
}

/**
 * Phase 1. Reads GitHub, resets successes that cannot merge, and picks the
 * group. An empty group means nothing to check: either nothing is ready, a
 * success is waiting to merge, or the stale PRs were just asked to update.
 */
export async function planPhase(deps: PlanDeps): Promise<Plan> {
  const { gh, lander, dryRun, log } = deps;
  const post = poster(deps);

  const main = await mainHead(gh);
  const nodes = await openPrNodes(gh);
  const ready = await readyPrs(gh, deps.requiredChecks, nodes);
  const holders = await trainHolders(gh, nodes);
  log(
    `main ${short(main)}: ${ready.length} ready, ${holders.length} holding a success`,
  );

  // Housekeeping: a success must go back to pending when it cannot merge now
  // (the PR is not ready: a thread was reopened, say) or when `main` has outrun
  // it (a merge that is not its own group's). Otherwise it would auto-merge
  // unchecked the moment it is ready again.
  const readyNumbers = new Set(ready.map((p) => p.number));
  const live = holders.filter((h) => readyNumbers.has(h.number));
  const since = new Map<string, number[]>();
  for (const h of live)
    if (!since.has(h.meta.checkedMain))
      since.set(h.meta.checkedMain, await mainSince(gh, h.meta.checkedMain));
  const stale = new Set(
    staleSuccesses(
      live.map((h) => ({ number: h.number, ...h.meta })),
      (checkedMain) => since.get(checkedMain) ?? [],
    ),
  );
  // A group is released whole or not at all. A success whose group has a
  // member that is still open but holds no success of that group (a post
  // failed half way, or the member's head moved) would merge on its own.
  // Each other member must be a ready holder of the same check, or have
  // merged since (a member that is gone without a merge counts against it).
  const open = new Set(nodes.map(prNumber));
  for (const h of live) {
    const merged = since.get(h.meta.checkedMain) ?? [];
    if (
      h.meta.group.some(
        (n) =>
          n !== h.number &&
          (open.has(n)
            ? !live.some(
                (o) =>
                  o.number === n && o.meta.checkedMain === h.meta.checkedMain,
              )
            : !merged.includes(n)),
      )
    )
      stale.add(h.number);
  }
  for (const h of holders)
    if (stale.has(h.number) || !readyNumbers.has(h.number))
      await post(
        h,
        "pending",
        "This was checked against an older main, cannot merge now or its group was not released whole, so it will be checked again.",
        h.meta,
      );
  // A success that has not merged 15 minutes on means GitHub is not merging what the train released (the
  // required checks drifted from branch protection, a review rule): fail it
  // for good (attempt 2) and the run, so somebody looks, rather than wait on
  // it for ever.
  const stalled = live.filter(
    (h) =>
      !stale.has(h.number) &&
      deps.now().getTime() - Date.parse(h.at) > STALL_MS,
  );
  for (const h of stalled)
    await post(h, "failure", STALL_SUMMARY, {
      checkedMain: h.meta.checkedMain,
      group: [h.number],
      attempt: 2,
    });
  if (stalled.length > 0)
    throw new Error(
      `merge train: ${prs(stalled.map((h) => h.number))} not merged within 15 minutes of passing: ${STALL_SUMMARY}`,
    );
  // A ready, current success merges within seconds. A group checked now would
  // land together with it, a combination nobody checked, so wait for it.
  const inFlight = live.filter((h) => !stale.has(h.number));
  if (inFlight.length > 0) {
    log(`waiting for ${prs(inFlight.map((h) => h.number))} to merge`);
    return { mainHead: main, group: [] };
  }

  // Build a candidate per ready PR: its own footprint and the footprint of what
  // main gained since the main its tests ran against (the `delta`).
  const candidates: Array<Candidate & { headRef: string }> = [];
  for (const pr of ready) {
    // a first failure is checked once more (it may have been a flake)
    if (
      pr.trainCheck?.conclusion === "failure" &&
      pr.trainCheck.checkedMain === main &&
      pr.trainCheck.attempt === 2
    ) {
      log(`#${pr.number}: skipped, failed twice against this main and head`);
      continue;
    }
    const base = await testedBase(gh, pr.number, pr.headSha);
    // No tested base (the artifact expired, or its Tests run predates it): the PR
    // is stale, so it is updated and that CI run records a fresh base.
    if (base === undefined)
      log(`#${pr.number}: no tested base, treated as stale (to be updated)`);
    const delta =
      base === undefined || base === main
        ? []
        : await changedFiles(gh, base, main);
    const mine = await prFiles(gh, pr.number);
    candidates.push({
      number: pr.number,
      headSha: pr.headSha,
      headRef: pr.headRef,
      readyAt: pr.readyAt,
      own: footprint(mine.files, mine.added, deps.map, deps.specImports),
      ...(base === undefined && { untested: true as const }),
      delta:
        base === undefined || delta === "everything"
          ? EVERYTHING
          : footprint(delta, new Set(), deps.map, deps.specImports),
    });
  }

  const plan = planTick(candidates, false);
  log(`group: ${prs(plan.group)}; updates: ${prs(plan.updates)}`);
  const candidate = (n: number) => {
    const c = candidates.find((x) => x.number === n);
    if (c === undefined) throw new Error(`tick: #${n} is not a candidate`);
    return c;
  };

  // Update stale PRs (only offered when there is no group to check).
  // planTick offers updates only when there is no group. When no update or
  // recovery started, plan again without the no-ops so they cannot hold back
  // conflicting PRs. Once CI starts, leave the conflicts for the next tick.
  const noop = new Set<number>();
  let updates = plan.updates;
  while (updates.length > 0) {
    let started = false;
    for (const n of updates) {
      if (lander === undefined) log(`#${n}: update skipped, no LANDER_TOKEN`);
      else if (dryRun) log(`would update #${n}`);
      else {
        const pr = candidate(n);
        log(`update #${n}`);
        if ((await updateBranch(lander, n, pr.headSha)) === "updated") {
          started = true;
        } else if (
          pr.untested &&
          (await refreshPrTests(gh, lander, pr.headRef, pr.headSha))
        ) {
          started = true;
          log(
            `#${n}: started fresh PR tests with an empty commit to recover the tested base`,
          );
        } else {
          noop.add(n);
          if (pr.untested)
            log(
              `::warning::#${n} still has no tested base after the recovery commit. Check its Tests run for a tested-base artifact.`,
            );
          else
            log(
              `#${n}: already up to date with main; it waits for main to move`,
            );
        }
      }
    }
    if (started || noop.size === 0) break;
    const next = planTick(
      candidates.filter((c) => !noop.has(c.number)),
      false,
    ).updates.filter((n) => !noop.has(n));
    if (next.length === 0) break;
    updates = next;
  }
  return {
    mainHead: main,
    group: plan.group.map((number) => ({
      number,
      headSha: candidate(number).headSha,
    })),
  };
}

/** Phase 2. Checks the plan's group, bisecting a red one. Needs no token. */
export async function checkPhase(
  plan: Plan,
  check: TickDeps["check"],
): Promise<Result> {
  const head = (n: number): string => {
    const g = plan.group.find((x) => x.number === n);
    if (g === undefined) throw new Error(`tick: #${n} is not in the plan`);
    return g.headSha;
  };
  if (plan.group.length === 0)
    return { mainHead: plan.mainHead, land: [], fail: [] };
  // each distinct set is checked once, so the red whole group is not redone
  const memo = new Map<string, boolean>();
  const run = async (nums: readonly number[]): Promise<boolean> => {
    const key = nums.join(",");
    const known = memo.get(key);
    if (known !== undefined) return known;
    const verdict = await check(plan.mainHead, nums.map(head));
    memo.set(key, verdict);
    return verdict;
  };
  const all = plan.group.map((g) => g.number);
  // A red group may be red because `main` is, a lone PR included (a docs-only
  // PR fails on a red build too): look before bisecting or blaming it.
  if (!(await run(all)) && !(await run([])))
    return { mainHead: plan.mainHead, land: [], fail: [], mainRed: true };
  const { land, fail } = await resolveGroup(all, run);
  return { mainHead: plan.mainHead, land, fail };
}

/**
 * Phase 3. Posts what the check found, if it is still true. A PR whose head
 * moved, or that is no longer ready, is no longer what was checked; a success
 * is only true on the main it was checked on.
 */
export async function postPhase(
  deps: PostDeps,
  plan: Plan,
  result: Result,
): Promise<void> {
  const { gh, log } = deps;
  const post = poster(deps);
  // fail loudly: a red `main` is for people to fix, and PRs are not to blame
  if (result.mainRed)
    throw new Error(
      `merge train: main is red (${short(plan.mainHead)}): a group of ${prs(plan.group.map((g) => g.number))} failed and so did main alone. Posting nothing.`,
    );
  const main = plan.mainHead;
  const head = (n: number): string => {
    const g = plan.group.find((x) => x.number === n);
    if (g === undefined) throw new Error(`tick: #${n} is not in the plan`);
    return g.headSha;
  };
  const readyNow = await readyPrs(gh, deps.requiredChecks);
  const sameIn = (ready: typeof readyNow) => (n: number) =>
    ready.find((p) => p.number === n)?.headSha === head(n);
  const same = sameIn(readyNow);
  for (const n of result.fail) {
    if (!same(n)) log(`#${n}: head moved, posting nothing`);
    else {
      // the first failure on this main is retried once; the second is final
      const before = readyNow.find((p) => p.number === n)?.trainCheck;
      const retried =
        before?.conclusion === "failure" &&
        before.checkedMain === main &&
        before.attempt === 1;
      await post(
        { number: n, headSha: head(n) },
        "failure",
        "Fails when combined with main: merge main and fix it.",
        { checkedMain: main, group: [n], attempt: retried ? 2 : 1 },
      );
    }
  }
  // One PR dropping out makes the checked set untrue: post nothing for it
  // and let the next tick plan again. Look again now: the failure posts above
  // took time, and the decision must rest on the state just before posting.
  const { land } = result;
  if (land.length === 0) return;
  const readyLater = await readyPrs(gh, deps.requiredChecks);
  const sameLater = sameIn(readyLater);
  const mainNow = await mainHead(gh);
  if (!land.every(sameLater)) {
    log(
      `${prs(land.filter((n) => !sameLater(n)))} changed, posting no success`,
    );
    return;
  }
  if (mainNow !== main) {
    log(`main moved to ${short(mainNow)} while checking, posting nothing`);
    return;
  }
  // A group is released whole. If a post fails part way, take back the
  // successes already posted (best effort; the next tick resets any it
  // misses) so a PR cannot merge alone on a check that covered its group.
  const posted: number[] = [];
  try {
    for (const n of land) {
      await post(
        { number: n, headSha: head(n) },
        "success",
        `Checked with main ${short(main)} together with ${prs(land)}: everything passed.`,
        { checkedMain: main, group: land },
      );
      posted.push(n);
    }
  } catch (error) {
    for (const n of posted)
      await post(
        { number: n, headSha: head(n) },
        "pending",
        "The group this was checked with could not be released whole, so it will be checked again.",
        { checkedMain: main, group: land },
      ).catch((e: unknown) => log(`#${n}: reset failed: ${String(e)}`));
    throw error;
  }
}

/** The three phases in one process (tests; the workflow runs them as jobs). */
export async function runTick(deps: TickDeps): Promise<void> {
  const plan = await planPhase(deps);
  if (plan.group.length === 0) return;
  await postPhase(deps, plan, await checkPhase(plan, deps.check));
}

// ---- the JSON that crosses job boundaries ----

/** A full commit SHA. */
const SHA = /^[0-9a-f]{40}$/;

/** JSON.parse that names the document in its error. */
function parseJson(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`tick: ${what} is not JSON`);
  }
}

/** True for a full commit SHA string. */
const isSha = (v: unknown): v is string => typeof v === "string" && SHA.test(v);

/** A PR number: a positive integer. */
const isNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0;

/** An array of distinct PR numbers, or undefined. */
function numbers(v: unknown): number[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const items: unknown[] = v;
  const nums = items.filter(isNumber);
  return nums.length === items.length && new Set(nums).size === nums.length
    ? nums
    : undefined;
}

/** The plan, or throws. */
export function parsePlan(text: string): Plan {
  const v = parseJson(text, "plan");
  const mainHead: unknown = Reflect.get(Object(v), "mainHead");
  const group: unknown = Reflect.get(Object(v), "group");
  if (!isSha(mainHead) || !Array.isArray(group))
    throw new Error("tick: malformed plan");
  const entries: unknown[] = group;
  const parsed = entries.map((g) => {
    const number: unknown = Reflect.get(Object(g), "number");
    const headSha: unknown = Reflect.get(Object(g), "headSha");
    if (!isNumber(number) || !isSha(headSha))
      throw new Error("tick: malformed plan entry");
    return { number, headSha };
  });
  if (new Set(parsed.map((g) => g.number)).size !== parsed.length)
    throw new Error("tick: plan names a PR twice");
  return { mainHead, group: parsed };
}

/**
 * The result, or throws. It comes from the job that ran PR code, so it must
 * be for this plan's main and name only PRs of the plan's group, each once.
 */
export function parseResult(text: string, plan: Plan): Result {
  const v = parseJson(text, "result");
  const mainHead: unknown = Reflect.get(Object(v), "mainHead");
  const land = numbers(Reflect.get(Object(v), "land"));
  const fail = numbers(Reflect.get(Object(v), "fail"));
  const mainRed: unknown = Reflect.get(Object(v), "mainRed");
  if (mainHead !== plan.mainHead || land === undefined || fail === undefined)
    throw new Error("tick: malformed result");
  if (mainRed !== undefined && mainRed !== true)
    throw new Error("tick: malformed result");
  if (mainRed && (land.length > 0 || fail.length > 0))
    throw new Error("tick: a red main lands and blames nobody");
  const inPlan = new Set(plan.group.map((g) => g.number));
  const all = [...land, ...fail];
  if (all.some((n) => !inPlan.has(n)))
    throw new Error("tick: result names a PR that is not in the plan");
  if (new Set(all).size !== all.length)
    throw new Error("tick: result lists a PR twice");
  return { mainHead, land, fail, ...(mainRed === true && { mainRed }) };
}

/**
 * What check-group.sh's exit status means: 0 green, 1 red (a merge conflict,
 * `npm run verify` or ruff failed). Anything else (3 setup failed, 2 bad
 * arguments, null killed by a signal) is not a verdict on the PRs, so it
 * throws and the tick posts nothing.
 */
export function verdictFor(code: number | null): boolean {
  if (code === 0) return true;
  if (code === 1) return false;
  throw new Error(`check-group.sh did not finish its checks (exit ${code})`);
}

/** Runs check-group.sh for a group and reads its verdict. */
function checkGroup(main: string, heads: readonly string[]): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "bash",
      [
        fileURLToPath(new URL("./check-group.sh", import.meta.url)),
        main,
        ...heads,
      ],
      { stdio: "inherit" },
    );
    child.on("error", reject);
    child.on("close", (code) => {
      try {
        resolve(verdictFor(code));
      } catch (error) {
        reject(error);
      }
    });
  });
}

/** The text of a required environment variable. */
function envText(name: string): string {
  const v = process.env[name];
  if (v === undefined || v === "") throw new Error(`tick: ${name} is not set`);
  return v;
}

// CLI: `plan`, `check` or `post` (see the header); state crosses jobs in PLAN and RESULT.
if (import.meta.main) {
  const [command, ...args] = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const out = args.find((a) => a.startsWith("--out="))?.slice("--out=".length);
  const mapDir = args.find((a) => !a.startsWith("--")) ?? "test-map";
  const log = (line: string): void => console.log(line);
  const requiredChecks = (process.env.REQUIRED_CHECKS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const run = async (): Promise<void> => {
    if (command === "plan") {
      const token = process.env.LANDER_TOKEN;
      const read = (p: string): string | undefined =>
        existsSync(p) ? readFileSync(p, "utf8") : undefined;
      const specs = readdirSync("e2e")
        .filter((f) => f.endsWith(".spec.ts"))
        .map((f) => `e2e/${f}`);
      const plan = await planPhase({
        gh: ghAs(),
        lander: token ? ghAs(token) : undefined,
        requiredChecks,
        map: readMap(mapDir),
        specImports: specImportClosure(specs, read),
        dryRun,
        now: () => new Date(),
        log,
      });
      if (out) writeFileSync(out, JSON.stringify(plan));
    } else if (command === "check") {
      const result = await checkPhase(parsePlan(envText("PLAN")), checkGroup);
      if (out) writeFileSync(out, JSON.stringify(result));
    } else if (command === "post") {
      const plan = parsePlan(envText("PLAN"));
      const result = parseResult(envText("RESULT"), plan);
      await postPhase(
        { gh: ghAs(), requiredChecks, dryRun, log },
        plan,
        result,
      );
    } else {
      throw new Error(
        "usage: tick.ts plan|check|post [--dry-run] [--out=<file>] [<map-dir>]",
      );
    }
  };
  run().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
