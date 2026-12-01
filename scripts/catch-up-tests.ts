// Picks the browser tests a pull request re-runs after a catch-up merge of
// main: only those both the PR's own changes and the main commits just merged
// in reach. Anything else was already tested on the PR branch, or cannot be
// affected by what main moved by; main's full run still follows the merge.
//
//   node --experimental-strip-types scripts/catch-up-tests.ts \
//     <map-dir> <pr-files.txt> <delta-files.txt> <pr-added.txt>
//
// Prints "all", "none" or a Playwright grep, like select-tests.ts.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { footprint, type Footprint } from "./merge-train/interact.ts";
import {
  grepFor,
  readMap,
  selectTests,
  specImportClosure,
  type Selection,
} from "./select-tests.ts";

/** The catch-up selection; `own` is the PR's normal selection, used whenever
 * either side's tests can't be narrowed. */
export function catchUpTests(
  pr: Footprint,
  delta: Footprint,
  own: Selection,
): Selection {
  const [a, b] = [pr.tests, delta.tests];
  if (a === "all" || b === "all") return own;
  const shared = [...a].filter((t) => b.has(t)).sort();
  return shared.length === 0
    ? { kind: "none" }
    : { kind: "some", titles: shared };
}

if (import.meta.main) {
  const [mapDir = "test-map", prFile, deltaFile, addedFile] =
    process.argv.slice(2);
  if (!prFile || !deltaFile || !addedFile)
    throw new Error(
      "usage: catch-up-tests.ts <map-dir> <pr-files> <delta-files> <pr-added>",
    );
  const lines = (path: string) =>
    readFileSync(path, "utf8")
      .split("\n")
      .filter((l) => l.trim());
  const prFiles = lines(prFile);
  const map = readMap(mapDir);
  const specs = readdirSync("tests")
    .filter((f) => f.endsWith(".spec.ts"))
    .map((f) => `tests/${f}`);
  const read = (p: string) =>
    existsSync(p) ? readFileSync(p, "utf8") : undefined;
  const imports = specImportClosure(specs, read);
  const pick = catchUpTests(
    footprint(prFiles, new Set(lines(addedFile)), map, imports),
    footprint(lines(deltaFile), new Set(), map, imports),
    selectTests(prFiles, map, imports),
  );
  if (pick.kind === "all")
    console.error(`catch-up-tests: full suite (${pick.reason})`);
  if (pick.kind === "some")
    console.error(
      `catch-up-tests: ${pick.titles.length} tests\n  ${pick.titles.join("\n  ")}`,
    );
  console.log(pick.kind === "some" ? grepFor(pick.titles) : pick.kind);
}
