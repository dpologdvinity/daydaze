// Regenerates e2e/config/test-durations.json, the committed table of per-test
// durations that scripts/shard.ts uses to split the browser tests across CI
// shards (the four client shards and the two online shards).
//
//   node --experimental-strip-types scripts/ci/shard-durations.ts [--runs 12]
//
// A table of medians over many main runs balances better than the last run's
// timings: the runner's speed moves every test of a run at once (a run's total
// ranged 188 to 281 test-minutes), so one run mispredicts the next. Sources:
//   - client tests: the `test-map-*` artifacts of recent successful `Tests`
//     runs on main (e2e/test-map.ts records `durationMs` per test);
//   - online tests: the Playwright list-reporter lines in the logs of recent
//     successful `online-test` and `nightly-online` runs (the online spec
//     records no test map, and a test file must not change for this).
// Only titles that exist in the specs today are kept, so the table never
// carries a renamed or deleted test. Needs an authenticated `gh`.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DURATIONS_FILE,
  extractAllClientTestTitles,
  extractTestTitles,
  readTestDurations,
} from "../shard.ts";

/** Median of a non-empty list (the mean of the middle two when even). */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const hi = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? hi : ((sorted[mid - 1] ?? hi) + hi) / 2;
}

/**
 * The per-title median over several runs' duration maps, in whole ms, keeping
 * only titles in `keep`. A title missing from some runs is the median of the
 * runs that have it.
 */
export function medianDurations(
  runs: readonly ReadonlyMap<string, number>[],
  keep: ReadonlySet<string>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const title of [...keep].sort()) {
    const seen = runs.flatMap((run) => {
      const d = run.get(title);
      return d === undefined ? [] : [d];
    });
    if (seen.length > 0) out[title] = Math.round(median(seen));
  }
  return out;
}

/** Playwright list-reporter units to ms. */
const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
};

/**
 * Passed-test durations in a Playwright `list` reporter log, by title:
 * `✓  4 [chromium] › e2e/online.spec.ts:431:1 › title (27.3s)`. Failed and
 * retried attempts are skipped, and ANSI colors and CI timestamps are ignored.
 */
export function parseListLog(log: string): Map<string, number> {
  const durations = new Map<string, number>();
  // eslint-disable-next-line no-control-regex -- strips terminal color codes
  const plain = log.replace(/\u001b\[[0-9;]*m/g, "");
  for (const line of plain.split("\n")) {
    const m =
      /✓\s+\d+ \[[^\]]+\] › [^›]+? › (.+) \((\d+(?:\.\d+)?)(ms|s|m|h)\)\s*$/.exec(
        line,
      );
    const [, title, amount, unit] = m ?? [];
    const factor = unit === undefined ? undefined : UNIT_MS[unit];
    if (title === undefined || amount === undefined || factor === undefined)
      continue;
    durations.set(
      title,
      Math.max(durations.get(title) ?? 0, Number(amount) * factor),
    );
  }
  return durations;
}

/** Runs `gh` and returns its stdout. */
function gh(...args: string[]): string {
  return execFileSync("gh", args, {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
}

/** Ids of the newest successful runs of a workflow on main (push or manual only). */
function recentRuns(workflow: string, limit: number): string[] {
  return gh(
    "run",
    "list",
    "--workflow",
    workflow,
    "--branch",
    "main",
    "--status",
    "success",
    "-L",
    String(limit * 2),
    "--json",
    "databaseId,event",
    "-q",
    '.[] | select(.event == "push" or .event == "workflow_dispatch" or .event == "schedule") | .databaseId',
  )
    .split("\n")
    .filter(Boolean)
    .slice(0, limit);
}

if (import.meta.main) {
  const flag = process.argv.indexOf("--runs");
  const limit = flag === -1 ? 12 : Number(process.argv[flag + 1]);
  if (!Number.isInteger(limit) || limit < 1)
    throw new Error("--runs needs a positive integer");

  const clientTitles = extractAllClientTestTitles();
  const onlineTitles = extractTestTitles("e2e/online.spec.ts");
  const keep = new Set([...clientTitles, ...onlineTitles]);
  const tmp = mkdtempSync(join(tmpdir(), "shard-durations-"));
  try {
    const runs: Map<string, number>[] = [];
    for (const id of recentRuns("Tests", limit)) {
      const dir = join(tmp, id);
      try {
        gh("run", "download", id, "-p", "test-map-*", "-D", dir);
      } catch {
        continue; // an expired or missing artifact: that run adds nothing
      }
      runs.push(readTestDurations(dir));
    }
    // the online suite is two shards of one job each; both jobs' logs hold test lines
    for (const workflow of ["online-test.yml", "nightly-online.yml"]) {
      for (const id of recentRuns(workflow, Math.ceil(limit / 2))) {
        runs.push(parseListLog(gh("run", "view", id, "--log")));
      }
    }
    const durations = medianDurations(runs, keep);
    const missing = [...keep].filter((t) => !(t in durations));
    const table = {
      generated: new Date().toISOString().slice(0, 10),
      runs: runs.length,
      durations,
    };
    writeFileSync(DURATIONS_FILE, `${JSON.stringify(table, null, 2)}\n`);
    console.log(
      `Wrote ${Object.keys(durations).length} durations from ${runs.length} runs; ${missing.length} current tests have none (they get the median at split time).`,
    );
    for (const title of missing) console.log(`  no data: ${title}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
