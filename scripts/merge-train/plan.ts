// The merge train's pure planning: which ready PRs form a group (a maximum
// independent set under `interacts`), what a tick does with them, how a red
// group is bisected so exactly one checked set lands, and which earlier
// successes a newer `main` has made stale. Used by ./tick.ts; tested in plan.test.ts.

import { interacts, type Footprint } from "./interact.ts";

/** A PR that is ready to land. */
export interface Candidate {
  number: number;
  headSha: string;
  /** ISO time the PR became ready; older lands first. */
  readyAt: string;
  own: Footprint;
  /** Footprint of the files `main` gained since the PR's tested base. */
  delta: Footprint;
  /** No tested base is known: never fresh, so it is asked to update (its new CI run records one). */
  untested?: true;
}

/** Most PRs one group check may hold, so bisecting a red group takes a bounded
 * number of checks (at most 2n - 1 for n PRs). */
export const MAX_GROUP = 8;

/** Largest exact search; above this the 2^n worst case is too slow. */
const EXACT_LIMIT = 20;

/**
 * A maximum set of items with no conflicting pair. `items` is oldest first.
 * Up to 20 items it is exact: the largest set, ties going to the set that
 * keeps the earliest items. Above that it is greedy: fewest conflicts first,
 * then oldest. Returned oldest first.
 */
export function maxIndependentSet<T>(
  items: readonly T[],
  conflict: (a: T, b: T) => boolean,
): T[] {
  const n = items.length;
  const adj = items.map((a) => items.map((b) => a !== b && conflict(a, b)));
  if (n > EXACT_LIMIT) {
    // shortcut: greedy is not optimal, fine for a queue this long.
    const degree = adj.map((row) => row.filter(Boolean).length);
    const order = items
      .map((_, i) => i)
      .sort((a, b) => degree[a] - degree[b] || a - b);
    const chosen: number[] = [];
    for (const i of order) if (chosen.every((j) => !adj[i][j])) chosen.push(i);
    return chosen.sort((a, b) => a - b).map((i) => items[i]);
  }
  // Branch and bound in index order, include-first, replacing the best only
  // when strictly larger: the first maximum found is the lexicographically
  // earliest one.
  let best: number[] = [];
  const current: number[] = [];
  const walk = (i: number): void => {
    if (current.length + (n - i) <= best.length) return;
    if (i === n) {
      best = [...current];
      return;
    }
    if (current.every((j) => !adj[i][j])) {
      current.push(i);
      walk(i + 1);
      current.pop();
    }
    walk(i + 1);
  };
  walk(0);
  return best.map((i) => items[i]);
}

/**
 * What a tick does. Fresh PRs (nothing they touch changed on `main` since
 * their tested base) form the group. Only when there is no group and nothing
 * is in flight are stale PRs (also an independent set) asked to update.
 * Outputs are PR numbers, oldest first.
 */
export function planTick(
  candidates: readonly Candidate[],
  inFlight: boolean,
): { group: number[]; updates: number[] } {
  const sorted = [...candidates].sort(
    (a, b) => a.readyAt.localeCompare(b.readyAt) || a.number - b.number,
  );
  // `apart` is true when two PRs interact (they cannot share a group); `isStale`
  // means main moved something the PR touches since its tests ran.
  const apart = (a: Candidate, b: Candidate): boolean =>
    interacts(a.own, b.own);
  const isStale = (c: Candidate): boolean =>
    c.untested === true || interacts(c.own, c.delta);
  const fresh = sorted.filter((c) => !isStale(c));
  // the largest independent set, then its oldest MAX_GROUP; the rest wait
  const group = maxIndependentSet(fresh, apart)
    .slice(0, MAX_GROUP)
    .map((c) => c.number);
  if (group.length > 0 || inFlight) return { group, updates: [] };
  const stale = sorted.filter(isStale);
  return {
    group,
    updates: maxIndependentSet(stale, apart).map((c) => c.number),
  };
}

/**
 * Bisect a group whose combined check may be red. Only one checked set ever
 * lands, so what lands is exactly what was checked. If the older half is red
 * alone, its failures are recorded and the newer half is checked on its own.
 */
export async function resolveGroup(
  group: readonly number[],
  check: (prs: readonly number[]) => Promise<boolean>,
): Promise<{ land: number[]; fail: number[] }> {
  if (await check(group)) return { land: [...group], fail: [] };
  if (group.length <= 1) return { land: [], fail: [...group] };
  const half = Math.ceil(group.length / 2);
  const rL = await resolveGroup(group.slice(0, half), check);
  if (rL.land.length > 0) return rL; // the newer half waits for a later tick
  const rR = await resolveGroup(group.slice(half), check);
  return { land: rR.land, fail: [...rL.fail, ...rR.fail] };
}

/**
 * Unmerged successes to reset: those with a merge on `main` after their
 * `checkedMain` that is not from their own group. `mainSince` gives the PR
 * numbers merged after a sha, `-1` for a commit that is not a PR merge.
 */
export function staleSuccesses(
  successes: ReadonlyArray<{
    number: number;
    checkedMain: string;
    group: number[];
  }>,
  mainSince: (sha: string) => number[],
): number[] {
  return successes
    .filter((s) =>
      mainSince(s.checkedMain).some((n) => n === -1 || !s.group.includes(n)),
    )
    .map((s) => s.number);
}
