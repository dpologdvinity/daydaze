// The persisted car-meet attendance record and its merge. Kept apart from
// carMeets.ts so the progression and hobby-merge modules can use it without a
// dependency cycle (carMeets.ts pays rewards through progression).
import { isRecord } from "../typed.ts";

export type CarMeetJournal = { slot: number; attended: number };

export function cleanCarMeetJournal(
  value: unknown,
): CarMeetJournal | undefined {
  if (
    !isRecord(value) ||
    typeof value.slot !== "number" ||
    !Number.isSafeInteger(value.slot) ||
    value.slot < 0 ||
    typeof value.attended !== "number" ||
    !Number.isSafeInteger(value.attended) ||
    value.attended < 1 ||
    value.attended > value.slot + 1
  )
    return undefined;
  return { slot: value.slot, attended: value.attended };
}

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
