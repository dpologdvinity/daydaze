// Carries over a PR's screenshot approval after it merges main if the PR
// diff is unchanged and each file from main is known to be safe or maps to
// shots outside the PR's set. Changes to the capture tools always recapture.
//
//   node --experimental-strip-types scripts/shots/shot-carry-over.ts \
//     <patch-id> "<pr shots>" <delta-files.txt> <approvals-dir> [<pr-file-count>]
//   node --experimental-strip-types scripts/shots/shot-carry-over.ts \
//     runs <runs.json> <owner/repo> <p1-sha> <pr-number>
//
// The second form prints the ids of the earlier runs whose approval may be
// trusted (see trustedRuns).
//
// <approvals-dir> holds one folder per earlier run (named by run id) with its
// `shot-approval` artifact, {"patchId":"...","shots":["..."]}. Prints the run
// id to carry the approval from, or nothing. shot-carry-over.sh gathers the
// inputs from GitHub; any failure there means a fresh capture, never a pass.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { COMPARE_CAP } from "../ci/catch-up-tests.ts";
import { isClientSpec } from "../client-specs.ts";
import { isDocsOnly } from "../ci/docs-only.ts";
import { knownShots, MAX_SHOTS, pickShots } from "./pr-shots.ts";

/** An earlier approved run: the PR diff it approved and the run's id. */
export interface Approved {
  patchId: string;
  runId: number;
}

/** Files that decide how any shot is captured or drawn (the shot list and
 * its queries, the capture workflow, the renderer's dependencies and build).
 * pickShots maps none of them, yet a change to one can alter every shot. */
const CAPTURE_INPUTS =
  /^(scripts\/shots\/(screenshots|shot-plan|lineup-shot|pr-shots)\.ts|scripts\/wait-for-frames\.ts|\.github\/workflows\/(pr-)?screenshots\.yml|package(-lock)?\.json|vite\.config\.ts|index\.html)$/;

/** The run id of the approved run with the PR's patch id, unless the files
 * main brought in touch one of the PR's shots (or there is no such run). */
export function canCarryOver(input: {
  patchId: string;
  approved: ReadonlyArray<Approved>;
  prShots: readonly string[];
  deltaShots: readonly string[];
}): number | undefined {
  if (input.patchId === "") return undefined;
  if (input.prShots.some((s) => input.deltaShots.includes(s))) return undefined;
  return input.approved.find((a) => a.patchId === input.patchId)?.runId;
}

/** Decide from the raw files main brought in. An unmapped file might affect any
 * shot. A capped file or shot list might omit relevant changes, so recapture
 * when either the PR's diff or main's delta reaches a cap. */
export function carryDecision(
  patchId: string,
  prShots: readonly string[],
  deltaFiles: readonly string[],
  approved: ReadonlyArray<Approved>,
  known: readonly string[],
  prFileCount = 0,
): number | undefined {
  if (deltaFiles.length >= COMPARE_CAP || prFileCount >= COMPARE_CAP)
    return undefined;
  for (const file of deltaFiles) {
    if (CAPTURE_INPUTS.test(file)) return undefined;
    // The capture script runs Chromium directly. It imports helpers from
    // e2e/, but the browser runner is the only consumer of this spec.
    if (isClientSpec(file) || isDocsOnly([file])) continue;
    if (pickShots([file], known).length === 0) return undefined;
  }
  const deltaShots = pickShots(deltaFiles, known);
  if (deltaShots.length >= MAX_SHOTS) return undefined;
  return canCarryOver({ patchId, approved, prShots, deltaShots });
}

/** The workflow whose runs may vouch for a PR. */
const WORKFLOW_PATH = ".github/workflows/pr-screenshots.yml";

/** The ids of the runs in a `repos/.../actions/runs` response whose
 * `shot-approval` artifact can be trusted for a PR: a pr-screenshots run of
 * this repository (a fork's same-named branch could forge the artifact), at
 * exactly `p1`, the PR head before the catch-up merge (an approval of an older
 * head never saw the main commits merged since), and for this PR when the run
 * names its PRs. Newest first as GitHub lists them. `workflow` picks another
 * workflow file (the merge train asks about the `Tests` runs). */
export function trustedRuns(
  json: string,
  repo: string,
  p1: string,
  pr: number,
  workflow: string = WORKFLOW_PATH,
): number[] {
  let runs: unknown;
  try {
    runs = Reflect.get(Object(JSON.parse(json)), "workflow_runs");
  } catch {
    return [];
  }
  if (!Array.isArray(runs)) return [];
  const ids: number[] = [];
  const list: unknown[] = runs;
  for (const run of list) {
    const get = (o: unknown, k: string): unknown => Reflect.get(Object(o), k);
    const id = get(run, "id");
    const path = get(run, "path");
    const prs = get(run, "pull_requests");
    if (typeof id !== "number" || typeof path !== "string") continue;
    if (path !== workflow && !path.startsWith(`${workflow}@`)) continue;
    if (get(run, "head_sha") !== p1) continue;
    if (get(get(run, "head_repository"), "full_name") !== repo) continue;
    if (
      Array.isArray(prs) &&
      prs.length > 0 &&
      !prs.some((x: unknown) => get(x, "number") === pr)
    )
      continue;
    ids.push(id);
  }
  return ids;
}

/** A `shot-approval` artifact, or undefined when it isn't one. */
export function parseApproval(
  text: string,
): { patchId: string; shots: string[] } | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    const patchId: unknown = Reflect.get(Object(parsed), "patchId");
    const shots: unknown = Reflect.get(Object(parsed), "shots");
    if (typeof patchId !== "string" || patchId === "") return undefined;
    if (!Array.isArray(shots) || !shots.every((s) => typeof s === "string"))
      return undefined;
    return { patchId, shots };
  } catch {
    return undefined;
  }
}

/** The earlier approvals in `dir` (newest run first) that approved every one
 * of the PR's shots; folders without a readable artifact are skipped. */
export function readApproved(
  dir: string,
  prShots: readonly string[],
): Approved[] {
  if (!existsSync(dir)) return [];
  const found: Approved[] = [];
  for (const name of readdirSync(dir)) {
    const file = join(dir, name, "shot-approval.json");
    if (!/^\d+$/.test(name) || !existsSync(file)) continue;
    const approval = parseApproval(readFileSync(file, "utf8"));
    if (approval && prShots.every((s) => approval.shots.includes(s)))
      found.push({ patchId: approval.patchId, runId: Number(name) });
  }
  return found.sort((a, b) => b.runId - a.runId);
}

// CLI: `runs ...` lists trusted run ids; otherwise decide on a carry-over (see the header).
if (import.meta.main && process.argv[2] === "runs") {
  const [, , , file, repo, p1, pr] = process.argv;
  if (!file || !repo || !p1 || !pr || !/^\d+$/.test(pr))
    throw new Error(
      "usage: shot-carry-over.ts runs <runs.json> <repo> <p1> <pr>",
    );
  console.log(
    trustedRuns(readFileSync(file, "utf8"), repo, p1, Number(pr)).join("\n"),
  );
} else if (import.meta.main) {
  const [patchId, shots, deltaFile, dir, count] = process.argv.slice(2);
  if (patchId === undefined || shots === undefined || !deltaFile || !dir)
    throw new Error(
      'usage: shot-carry-over.ts <patch-id> "<pr shots>" <delta-files> <approvals-dir>',
    );
  const prShots = shots.split(/\s+/).filter(Boolean);
  const deltaFiles = readFileSync(deltaFile, "utf8")
    .split("\n")
    .filter((l) => l.trim());
  const run = carryDecision(
    patchId,
    prShots,
    deltaFiles,
    readApproved(dir, prShots),
    knownShots(readFileSync("scripts/shots/screenshots.ts", "utf8")),
    Number(count ?? 0),
  );
  console.error(
    run === undefined
      ? "shot-carry-over: no carry-over, capture fresh"
      : `shot-carry-over: approval of run ${run} carries over`,
  );
  if (run !== undefined) console.log(run);
}
