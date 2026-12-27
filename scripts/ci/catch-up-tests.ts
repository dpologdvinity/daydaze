// Picks the browser tests a pull request re-runs after a catch-up merge of
// main: only those both the PR's own changes and the main commits just merged
// in reach. Anything else was already tested on the PR branch, or cannot be
// affected by what main moved by; main's full run still follows the merge.
//
//   node --experimental-strip-types scripts/ci/catch-up-tests.ts \
//     <map-dir> <pr-files.txt> <delta-files.txt> <pr-added.txt>
//
// Prints "all", "none" or a Playwright grep, like select-tests.ts. Also:
//
//   node --experimental-strip-types scripts/ci/catch-up-tests.ts base <merge-base> <tested-base.json>...
//
// prints the main the PR was last tested against (see chooseBase).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { footprint, type Footprint } from "../merge-train/interact.ts";
import {
  grepFor,
  readMap,
  selectTests,
  specImportClosure,
  type Selection,
  type TestMapEntry,
} from "../select-tests.ts";

/** The compare API lists at most 300 files; a delta that long may be cut off. */
export const COMPARE_CAP = 300;

/** A browser spec: the PR edits tests the map has never recorded. */
const SPEC = /^tests\/[^/]+\.spec\.ts$/;

/** The catch-up selection; `own` is the PR's normal selection, used whenever
 * either side's tests can't be narrowed or the PR edits a spec itself.
 * A spec main changed (an assertion edited) is in no test's recorded files, so
 * the map can't say which tests it affects: every test the PR reaches re-runs.
 * A title new in that spec isn't in the map yet; main's full run covers it. */
export function catchUpTests(
  pr: Footprint,
  delta: Footprint,
  own: Selection,
): Selection {
  const [a, b] = [pr.tests, delta.tests];
  if (a === "all" || b === "all" || [...pr.files].some((f) => SPEC.test(f)))
    return own;
  const specChanged = [...delta.files].some((f) => SPEC.test(f));
  const shared = [...a].filter((t) => specChanged || b.has(t)).sort();
  return shared.length === 0
    ? { kind: "none" }
    : { kind: "some", titles: shared };
}

/** The whole catch-up decision from the raw file lists. */
export function catchUpPick(
  prFiles: readonly string[],
  added: ReadonlySet<string>,
  deltaFiles: readonly string[],
  map: readonly TestMapEntry[],
  specImports: ReadonlySet<string>,
): Selection {
  if (deltaFiles.length >= COMPARE_CAP)
    return { kind: "all", reason: `${deltaFiles.length} files from main` };
  return catchUpTests(
    footprint(prFiles, added, map, specImports),
    footprint(deltaFiles, new Set(), map, specImports),
    // toolchain assumed moved: the catch-up never skips a dependency change
    selectTests(prFiles, map, specImports, true),
  );
}

/** The main a PR was last tested against: the first `tested-base` artifact
 * (newest first; undefined when it couldn't be read) holding a full commit
 * SHA, else the merge base of the head's parents. */
export function chooseBase(
  artifacts: readonly (string | undefined)[],
  mergeBase: string,
): string {
  for (const text of artifacts) {
    if (text === undefined) continue;
    try {
      const base: unknown = Reflect.get(JSON.parse(text), "base");
      if (typeof base === "string" && /^[0-9a-f]{40}$/.test(base)) return base;
    } catch {
      // malformed artifact: try the next run
    }
  }
  return mergeBase;
}

/** Lines of a file, or none when it can't be read. */
function readText(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

if (import.meta.main) {
  const [first = "test-map", ...rest] = process.argv.slice(2);
  if (first === "base") {
    const [mergeBase, ...files] = rest;
    if (!mergeBase)
      throw new Error("usage: catch-up-tests.ts base <merge-base> <file>...");
    console.log(chooseBase(files.map(readText), mergeBase));
  } else {
    const [prFile, deltaFile, addedFile] = rest;
    if (!prFile || !deltaFile || !addedFile)
      throw new Error(
        "usage: catch-up-tests.ts <map-dir> <pr-files> <delta-files> <pr-added>",
      );
    const lines = (path: string) =>
      (readText(path) ?? "").split("\n").filter((l) => l.trim());
    const specs = readdirSync("tests")
      .filter((f) => f.endsWith(".spec.ts"))
      .map((f) => `tests/${f}`);
    const pick = catchUpPick(
      lines(prFile),
      new Set(lines(addedFile)),
      lines(deltaFile),
      readMap(first),
      specImportClosure(specs, readText),
    );
    if (pick.kind === "all")
      console.error(`catch-up-tests: full suite (${pick.reason})`);
    if (pick.kind === "some")
      console.error(
        `catch-up-tests: ${pick.titles.length} tests\n  ${pick.titles.join("\n  ")}`,
      );
    console.log(pick.kind === "some" ? grepFor(pick.titles) : pick.kind);
  }
}
