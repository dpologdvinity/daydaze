// Single source of truth for the sharded Playwright client spec files.
// Imported by shard.ts and select-tests.ts.
// Zero dependencies so lightweight CI jobs (like playwright.yml's plan job)
// can import it without running npm ci.

/** Every Playwright spec file belonging to the sharded client suite. */
export const CLIENT_SPECS = [
  "adult.spec.ts",
  "apartment-civic.spec.ts",
  "avatar.spec.ts",
  "budgets.spec.ts",
  "city.spec.ts",
  "festival-decor.spec.ts",
  "hud-a11y.spec.ts",
  "real-city.spec.ts",
  "secret-journal.spec.ts",
  "venues.spec.ts",
] as const;

/** Repo-relative paths of CLIENT_SPECS for O(1) lookup. */
const CLIENT_SPEC_PATHS = new Set<string>(
  CLIENT_SPECS.map((name) => `e2e/${name}`),
);

/** True when `file` (repo-relative path) is one of the client suite specs. */
export function isClientSpec(file: string): boolean {
  return CLIENT_SPEC_PATHS.has(file);
}
