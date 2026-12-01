// One tick of the merge train: read the ready pull requests, reset successes
// that `main` has made stale, pick the largest group that cannot affect each
// other, check its combination once (bisecting a red one), and post the
// required `merge-train` check on exactly what was checked. Only when nothing
// is in flight does it ask stale PRs to merge `main`. The decisions are in
// ./plan.ts and ./interact.ts; the GitHub calls in ./github.ts. A GitHub API
// error propagates, so a failed tick posts nothing further (each post is
// idempotent per sha, so the writes made before it are harmless).
//
//   REQUIRED_CHECKS=a,b LANDER_TOKEN=... GH_REPO=owner/repo \
//     node --experimental-strip-types scripts/merge-train/tick.ts [--dry-run] <map-dir>

import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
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
  postTrainCheck,
  prFiles,
  readyPrs,
  testedBase,
  trainHolders,
  updateBranch,
  type Gh,
} from "./github.ts";
import { footprint, type Footprint } from "./interact.ts";
import {
  planTick,
  resolveGroup,
  staleSuccesses,
  type Candidate,
} from "./plan.ts";

/** What a tick needs from the outside world. */
export interface TickDeps {
  /** Reads and posts checks (the workflow's `GITHUB_TOKEN`). */
  gh: Gh;
  /** Only for `update-branch`, so CI runs on the push; undefined skips updates. */
  lander: Gh | undefined;
  /** The required check names, from the workflow's config. */
  requiredChecks: readonly string[];
  /** True when `main` plus these heads, merged in order, passes everything. */
  check: (main: string, heads: readonly string[]) => Promise<boolean>;
  map: readonly TestMapEntry[];
  specImports: ReadonlySet<string>;
  /** Decide and log, post nothing (the group check still runs). */
  dryRun: boolean;
  log: (line: string) => void;
}

/** A footprint that interacts with every game change: the delta was too big to list. */
const EVERYTHING: Footprint = {
  files: new Set(),
  game: true,
  tests: "all",
};

/** " Run: <url>" when running inside a workflow, else "". */
function runLink(): string {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  return GITHUB_SERVER_URL && GITHUB_REPOSITORY && GITHUB_RUN_ID
    ? ` Run: ${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`
    : "";
}

const short = (sha: string): string => sha.slice(0, 7);
const prs = (nums: readonly number[]): string =>
  nums.map((n) => `#${n}`).join(", ");

export async function runTick(deps: TickDeps): Promise<void> {
  const { gh, lander, dryRun, log } = deps;
  const post = async (
    pr: { number: number; headSha: string },
    conclusion: "success" | "failure" | "pending",
    summary: string,
    meta: { checkedMain: string; group: number[] },
  ): Promise<void> => {
    log(
      `${dryRun ? "would post" : "post"} ${conclusion} on #${pr.number}: ${summary}`,
    );
    if (!dryRun)
      await postTrainCheck(
        gh,
        pr.headSha,
        conclusion,
        summary + runLink(),
        meta,
      );
  };

  const main = await mainHead(gh);
  const ready = await readyPrs(gh, deps.requiredChecks);
  const holders = await trainHolders(gh);
  log(
    `main ${short(main)}: ${ready.length} ready, ${holders.length} holding a success`,
  );

  // Housekeeping: a success that `main` has outrun (a merge that is not its own
  // group's) must not merge, so it goes back to pending.
  const since = new Map<string, number[]>();
  for (const h of holders)
    if (!since.has(h.meta.checkedMain))
      since.set(h.meta.checkedMain, await mainSince(gh, h.meta.checkedMain));
  const stale = new Set(
    staleSuccesses(
      holders.map((h) => ({ number: h.number, ...h.meta })),
      (checkedMain) => since.get(checkedMain) ?? [],
    ),
  );
  for (const h of holders)
    if (stale.has(h.number))
      await post(
        h,
        "pending",
        "Main moved since this was checked, so it will be checked again.",
        h.meta,
      );
  const inFlight = holders.some((h) => !stale.has(h.number));
  const waiting = new Set(
    holders.filter((h) => !stale.has(h.number)).map((h) => h.number),
  );

  const cands: Candidate[] = [];
  for (const pr of ready) {
    if (waiting.has(pr.number)) continue; // already checked, waiting to merge
    if (
      pr.trainCheck?.conclusion === "failure" &&
      pr.trainCheck.checkedMain === main
    ) {
      log(`#${pr.number}: skipped, failed against this main and head`);
      continue;
    }
    const base = await testedBase(gh, pr.number, pr.headSha);
    if (base === undefined) {
      log(`#${pr.number}: skipped, no tested base`);
      continue;
    }
    const delta = base === main ? [] : await changedFiles(gh, base, main);
    const mine = await prFiles(gh, pr.number);
    cands.push({
      number: pr.number,
      headSha: pr.headSha,
      readyAt: pr.readyAt,
      own: footprint(mine.files, mine.added, deps.map, deps.specImports),
      delta:
        delta === "everything"
          ? EVERYTHING
          : footprint(delta, new Set(), deps.map, deps.specImports),
    });
  }

  const plan = planTick(cands, inFlight);
  log(
    `group: ${prs(plan.group)}; updates: ${prs(plan.updates)}; in flight: ${inFlight}`,
  );
  const head = (n: number): string => {
    const c = cands.find((x) => x.number === n);
    if (c === undefined) throw new Error(`tick: #${n} is not a candidate`);
    return c.headSha;
  };

  if (plan.group.length > 0) {
    const { land, fail } = await resolveGroup(plan.group, (nums) =>
      deps.check(main, nums.map(head)),
    );
    // A PR whose head moved while checking is no longer what was checked, and
    // a success is only true on the main it was checked on.
    const now = new Map(
      (await readyPrs(gh, deps.requiredChecks)).map((p) => [
        p.number,
        p.headSha,
      ]),
    );
    const mainNow = await mainHead(gh);
    const same = (n: number): boolean => now.get(n) === head(n);
    for (const n of fail) {
      if (!same(n)) log(`#${n}: head moved, posting nothing`);
      else
        await post(
          { number: n, headSha: head(n) },
          "failure",
          "Fails when combined with main: merge main and fix it.",
          { checkedMain: main, group: [n] },
        );
    }
    const landed = land.filter(same);
    if (landed.length < land.length)
      log(
        `head moved for ${prs(land.filter((n) => !same(n)))}, posting nothing for them`,
      );
    if (mainNow !== main && landed.length > 0)
      log(`main moved to ${short(mainNow)} while checking, posting nothing`);
    else
      for (const n of landed)
        await post(
          { number: n, headSha: head(n) },
          "success",
          `Checked with main ${short(main)} together with ${prs(landed)}: everything passed.`,
          { checkedMain: main, group: landed },
        );
  }

  for (const n of plan.updates) {
    if (lander === undefined) log(`#${n}: update skipped, no LANDER_TOKEN`);
    else if (dryRun) log(`would update #${n}`);
    else {
      log(`update #${n}`);
      await updateBranch(lander, n, head(n));
    }
  }
}

/** Runs check-group.sh for a group; true when it exits 0. */
function checkGroup(main: string, heads: readonly string[]): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "bash",
      [new URL("./check-group.sh", import.meta.url).pathname, main, ...heads],
      { stdio: "inherit" },
    );
    child.on("error", reject);
    child.on("close", (code) => resolve(code === 0));
  });
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const mapDir = args.find((a) => !a.startsWith("--")) ?? "test-map";
  const token = process.env.LANDER_TOKEN;
  const read = (p: string): string | undefined =>
    existsSync(p) ? readFileSync(p, "utf8") : undefined;
  const specs = readdirSync("tests")
    .filter((f) => f.endsWith(".spec.ts"))
    .map((f) => `tests/${f}`);
  runTick({
    gh: ghAs(),
    lander: token ? ghAs(token) : undefined,
    requiredChecks: (process.env.REQUIRED_CHECKS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    check: checkGroup,
    map: readMap(mapDir),
    specImports: specImportClosure(specs, read),
    dryRun,
    log: (line) => console.log(line),
  }).catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
