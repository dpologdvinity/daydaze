// The car meet journal and its merge, kept apart from carMeets.ts so the
// save-merging code can use it without importing progression (a cycle).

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
