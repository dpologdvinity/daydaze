// Decides whether a change touches files that can change a frame of the game,
// so the main gallery (`tree/screenshots/main`) needs a fresh tour. These are
// the same paths as the `push` trigger of screenshots.yml (a test keeps them
// equal). main-runs.yml reads the changed files from stdin, because merges
// armed with GITHUB_TOKEN (automerge.yml's fallback, Dependabot) start no
// push run:
//
//   gh api repos/<repo>/compare/<old>...<new> --jq '.files[].filename' | node --experimental-strip-types scripts/shots/shots-paths.ts
//
// It prints "true" or "false".

import { readFileSync } from "node:fs";

/** Path globs of screenshots.yml's push trigger: a `dir/**` or an exact file. */
export const FRAME_PATHS: readonly string[] = [
  "src/**",
  "public/**",
  "index.html",
  "vite.config.ts",
  "package-lock.json",
];

/** True when any changed file can change a frame of the game. */
export function canChangeFrame(files: readonly string[]): boolean {
  return files
    .map((f) => f.trim())
    .filter(Boolean)
    .some((f) =>
      FRAME_PATHS.some((glob) =>
        glob.endsWith("/**") ? f.startsWith(glob.slice(0, -2)) : f === glob,
      ),
    );
}

if (import.meta.main) {
  console.log(String(canChangeFrame(readFileSync(0, "utf8").split("\n"))));
}
