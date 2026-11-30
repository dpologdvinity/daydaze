// Distributes Playwright browser tests round-robin across CI runners.
//
// When SHARD (1-based index) and TOTAL_SHARDS are set, browser tests are
// distributed modulo the shard index instead of contiguous slicing. This
// balances heavy interactive minigames at the bottom of client.spec.ts evenly
// across all runners, flattening wall-clock runtime.

import { readFileSync } from "node:fs";

/** Extracts test titles from a Playwright spec file in file definition order. */
export function extractTestTitles(filePath: string): string[] {
  const content = readFileSync(filePath, "utf-8");
  const matches = content.matchAll(/(?:^|\n)\s*test\(\s*(["'`])(.*?)\1/g);
  return Array.from(matches, (m) => m[2]);
}

/** Given a list of titles, a shard (1-based), total shards, and an optional grep regex string,
 * returns the grep RegExp matching only the tests for this shard. */
export function computeShardGrep(
  allTitles: readonly string[],
  shard: number,
  totalShards: number,
  baseGrep?: string,
): RegExp {
  const filter = baseGrep ? new RegExp(baseGrep) : null;
  const filtered = filter ? allTitles.filter((t) => filter.test(t)) : allTitles;
  const selected = filtered.filter((_, i) => i % totalShards === shard - 1);
  if (selected.length === 0) {
    return /$^/;
  }
  const escaped = selected.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^(?:${escaped.join("|")})$`);
}
