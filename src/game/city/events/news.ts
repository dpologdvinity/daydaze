// Headlines based on real weekly standings, never on invented events (so no
// generated news text: every line is a template filled from leaderboard data).
// Used by the news ticker in the client UI.

/** The headline naming the rank-1 entry of `activity`'s weekly board, or null
 * when the board has no rank-1 entry yet. */
export function boardHeadline(
  activity: string,
  entries: readonly { rank: number; name: string }[],
): string | null {
  const leader = entries.find((entry) => entry.rank === 1);
  return leader ? `${leader.name} leads this week's ${activity} board.` : null;
}
