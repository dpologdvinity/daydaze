// Decides whether a pull request's changed files can affect the 2D minigames
// Playwright suite (e2e/minigames.spec.ts -> /minigames.html ->
// src/minigames/fixture.tsx).
//
// Pipe the PR's changed paths (one per line) on stdin:
//   bash scripts/pr-files.sh 12 | node --experimental-strip-types scripts/minigames-paths.ts
// Prints "true" when the minigames suite should run, "false" when it can skip.
// Fails safe ("true") if the import closure cannot be resolved or the change
// list is empty.
import { existsSync, readFileSync } from "node:fs";
import { specImportClosure } from "./select-tests.ts";

/** Entry points whose import closure decides whether the suite is affected. */
const ENTRY_FILES: readonly string[] = [
  "src/minigames/fixture.tsx",
  "e2e/minigames.spec.ts",
];

/** Config and toolchain files that affect the suite without being imported by it. */
const CONFIG_FILES = new Set([
  "minigames.html",
  "e2e/config/playwright.minigames.config.ts",
  "package.json",
  "package-lock.json",
  "vite.config.ts",
  "tsconfig.json",
  "tsconfig.app.json",
  ".nvmrc",
  ".github/workflows/playwright.yml",
  "scripts/minigames-paths.ts",
  "scripts/select-tests.ts",
]);

/** True when any changed path can affect e2e/minigames.spec.ts. */
export function affectsMinigames(
  changed: readonly string[],
  read: (path: string) => string | undefined = (p) =>
    existsSync(p) ? readFileSync(p, "utf8") : undefined,
): boolean {
  const files = changed.map((f) => f.trim()).filter(Boolean);
  if (files.length === 0) return true;
  if (files.some((f) => CONFIG_FILES.has(f) || f.startsWith("src/minigames/")))
    return true;
  const closure = specImportClosure(ENTRY_FILES, read);
  // Fail safe when an entry file is missing/unreadable.
  if (ENTRY_FILES.some((e) => !closure.has(e))) return true;
  return files.some((f) => closure.has(f));
}

if (import.meta.main) {
  console.log(String(affectsMinigames(readFileSync(0, "utf8").split("\n"))));
}
