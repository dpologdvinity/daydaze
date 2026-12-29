// Pure fuzzy/substring search and ranking for the dev panel command palette.
// Kept framework-free so it runs directly under the Node test runner.
// Development only.

/** What a palette entry does; also a search field and the badge shown. */
export type CommandKind =
  "room" | "spot" | "game" | "night" | "event" | "tab" | "action";

/** One palette entry. */
export type CommandEntry = {
  id: string;
  kind: CommandKind;
  label: string;
  /** Extra searchable words (aliases, ids). */
  keywords?: string;
  /** Performs the command. */
  run: () => void;
};

/**
 * Scores how well `query` matches `target` (higher is better, -1 is no match).
 * Prefers exact matches, prefixes, contiguous substrings, then ordered
 * character subsequences with mild bonus for word-boundary hits.
 */
export function fuzzyScore(query: string, target: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const t = target.toLowerCase();
  if (t === q) return 1000;
  if (t.startsWith(q)) return 800 - (t.length - q.length) * 0.5;
  const idx = t.indexOf(q);
  if (idx !== -1) {
    const boundary = idx === 0 || /[\s\-_/:]/.test(t[idx - 1] ?? "");
    return (boundary ? 650 : 500) - idx * 2 - (t.length - q.length) * 0.25;
  }
  let qi = 0;
  let score = 0;
  let prevMatch = -2;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      const boundary = ti === 0 || /[\s\-_/:]/.test(t[ti - 1] ?? "");
      score += 10 + (ti === prevMatch + 1 ? 15 : 0) + (boundary ? 12 : 0);
      prevMatch = ti;
      qi++;
    }
  }
  return qi === q.length ? score - (t.length - q.length) * 0.1 : -1;
}

/**
 * Filters and ranks command items by label, kind (weighted 0.6) and optional
 * keywords (0.8); ties keep input order. An empty query returns the first
 * `limit` items unranked.
 */
export function searchCommands<
  T extends { label: string; kind: string; keywords?: string },
>(items: readonly T[], query: string, limit = 24): T[] {
  const q = query.trim();
  if (!q) return items.slice(0, limit);
  const scored: { item: T; score: number; index: number }[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item) continue;
    const labelScore = fuzzyScore(q, item.label);
    const kindScore = fuzzyScore(q, item.kind);
    const kwScore = item.keywords ? fuzzyScore(q, item.keywords) : -1;
    const best = Math.max(labelScore, kindScore * 0.6, kwScore * 0.8);
    if (best >= 0) {
      scored.push({ item, score: best, index: i });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, limit).map((s) => s.item);
}
