// Headlines based on real weekly standings, never on invented events.

/** The current leader, if there is one. */
export function boardHeadline(
  activity: string,
  entries: readonly { rank: number; name: string }[],
): string | null {
  const leader = entries.find((entry) => entry.rank === 1);
  return leader ? `${leader.name} leads this week's ${activity} board.` : null;
}
