// The merge train's decision core: what a pull request touches (its footprint)
// and whether two pull requests can affect each other (interact). PRs that do
// not interact may land as one group, because neither can change what the
// other's browser tests load. Pure functions; the train's later steps feed them
// the PR's files, the test map and the spec import closure.

import { isDocsOnly } from "../ci/docs-only.ts";
import { selectTests, type TestMapEntry } from "../select-tests.ts";

/** What a pull request touches. */
export interface Footprint {
  /** Every changed file, for overlap checks. */
  files: ReadonlySet<string>;
  /** True when any changed file is code the browser or build can notice. */
  game: boolean;
  /** The browser tests it needs, or "all" when the map can't narrow them. */
  tests: ReadonlySet<string> | "all";
  /** The file list was cut off (a "*" entry, or a compare too long to list):
   * the footprint may include any file, so it can't prove two PRs apart. */
  unknown?: true;
}

/** Footprint of a change. `added` files under src/ or public/ are new on the
 * PR: no test loaded them yet, and they only run through a modified file, so
 * they skip the map lookup (selectTests would say "all"). Any other added file
 * stays in it: a config the tooling finds on its own (postcss.config.js) or a
 * file a spec imports changes every test without anything importing it. */
export function footprint(
  changed: readonly string[],
  added: ReadonlySet<string>,
  map: readonly TestMapEntry[],
  specImports: ReadonlySet<string>,
): Footprint {
  const files = changed.map((f) => f.trim()).filter(Boolean);
  // Spec files only name tests, they load no game code; helpers in tests/ do.
  const code = files.filter(
    (f) =>
      !isDocsOnly([f]) &&
      !/\.test\.tsx?$/.test(f) &&
      !/^tests\/[^/]+\.spec\.ts$/.test(f),
  );
  const viaImport = (f: string) =>
    (f.startsWith("src/") || f.startsWith("public/")) && !specImports.has(f);
  const lookup = code.filter((f) => !(added.has(f) && viaImport(f)));
  // toolchain assumed moved: the train never treats a dependency change as inert
  const pick =
    lookup.length > 0 ? selectTests(lookup, map, specImports, true) : null;
  return {
    files: new Set(files),
    game: code.length > 0,
    tests:
      pick === null || pick.kind === "none"
        ? new Set()
        : pick.kind === "all"
          ? "all"
          : new Set(pick.titles),
    ...(files.includes("*") && { unknown: true as const }),
  };
}

/** True when the two PRs could affect each other, so they must not share a group. */
export function interacts(a: Footprint, b: Footprint): boolean {
  // an unknown footprint may share any file with anything that changed
  const changed = (f: Footprint): boolean => f.files.size > 0 || !!f.unknown;
  if ((a.unknown && changed(b)) || (b.unknown && changed(a))) return true;
  if ([...a.files].some((f) => b.files.has(f))) return true;
  if (a.tests === "all" && b.game) return true;
  if (b.tests === "all" && a.game) return true;
  const [ta, tb] = [a.tests, b.tests];
  if (ta === "all" || tb === "all") return false;
  return [...ta].some((t) => tb.has(t));
}
