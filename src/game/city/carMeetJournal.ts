// The car-meet attendance record and its merge rule. Kept apart from
// carMeets.ts (which pays XP through progression) so the save-sync merge in
// hobbyMilestones.ts can use it without an import cycle.

/** The last meet slot attended and the lifetime attendance count. */
export type CarMeetJournal = { slot: number; attended: number };

/** A stale device cannot erase a previously recorded attendance or reopen its slot. */
export function mergeCarMeetJournal(
  current: CarMeetJournal | undefined,
  incoming: CarMeetJournal | undefined,
): CarMeetJournal | undefined {
  if (!current) return incoming;
  if (!incoming) return current;
  const slot = Math.max(current.slot, incoming.slot);
  const attended = Math.max(current.attended, incoming.attended);
  return slot === current.slot && attended === current.attended
    ? current
    : { slot, attended };
}
