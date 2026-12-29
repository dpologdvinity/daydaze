// The Directory's pure rules for room copies: given each copy's head count, list
// the copies a player can choose from and pick the one to join, and decide when
// a room host must report its presence and venues. Copies are numbered from 1;
// copy 1 is always listed.

import type { RoomId } from "../../src/game/rooms.ts";

/** How many players one room copy reported. */
export type CopyCount = { copy: number; count: number };
/**
 * The copies to show, each flagged full at capacity, and the copy number to
 * join by default.
 */
export type CopyListing = {
  copies: (CopyCount & { full: boolean; venues?: VenueCounts })[];
  pick: number;
};

/** How many of a copy's players are in each walk-in venue (never "city"). */
export type VenueCounts = Partial<Record<RoomId, number>>;

/**
 * Adds each copy's per-venue headcount to a listing. Only the subset in a
 * venue is counted here; `full` and `pick` stay on the whole copy's count, so
 * a quiet venue in a full copy is still full for new arrivals (#668).
 */
export function withVenueCounts(
  listing: CopyListing,
  rows: readonly { copy: number; venue: RoomId; count: number }[],
): CopyListing {
  return {
    ...listing,
    copies: listing.copies.map((entry) => {
      const mine = rows.filter((r) => r.copy === entry.copy && r.count > 0);
      return mine.length === 0
        ? entry
        : {
            ...entry,
            venues: Object.fromEntries(mine.map((r) => [r.venue, r.count])),
          };
    }),
  };
}

/** Lists live copies and picks the least-full one with space, or opens a new one. */
export function listCopies(
  reports: readonly CopyCount[],
  capacity: number,
): CopyListing {
  const sorted = [...reports].sort((a, b) => a.copy - b.copy);
  const open = sorted.filter((report) => report.count < capacity);
  const pick =
    open.reduce<CopyCount | null>(
      (best, report) => (!best || report.count < best.count ? report : best),
      null,
    )?.copy ?? Math.max(0, ...sorted.map((report) => report.copy)) + 1;
  const copies = sorted
    .filter(({ copy, count }) => count > 0 || copy === 1 || copy === pick)
    .map((report) => ({ ...report, full: report.count >= capacity }));
  // A newly opened copy has no report yet; it is always the highest number.
  if (!copies.some(({ copy }) => copy === pick))
    copies.push({ copy: pick, count: 0, full: false });
  return { copies, pick };
}

/**
 * Whether a room host should flush restored presence to the Directory when
 * waking from hibernation before any later WebSocket message arrives (#1426).
 */
export function shouldFlushRestoredRoom({
  isListed,
  restoredCount,
}: {
  isListed: boolean;
  restoredCount: number;
}): boolean {
  return isListed && restoredCount > 0;
}

/**
 * Whether a room host should send a fresh Directory report after handling a
 * socket message. Compares `venueAfter` against `inFlightVenueRevision ??
 * reportedVenueRevision` so an unconfirmed wake/restore revision is flushed
 * without queuing redundant writes while a report for the same state is in
 * flight (#1426).
 */
export function shouldReportRoom({
  isListed,
  occupancyChanged,
  venueBefore,
  venueAfter,
  reportedVenueRevision,
  inFlightVenueRevision = null,
  reportFailedAt,
  now,
  retryAfterMs = 5000,
}: {
  isListed: boolean;
  occupancyChanged: boolean;
  venueBefore: number;
  venueAfter: number;
  reportedVenueRevision: number | null;
  inFlightVenueRevision?: number | null;
  reportFailedAt: number | null;
  now: number;
  retryAfterMs?: number;
}): boolean {
  // Unlisted copies (never reported, or not yet joined) have nothing to update.
  if (!isListed) return false;
  const targetRevision = inFlightVenueRevision ?? reportedVenueRevision;
  // A report is already on the wire: only send another if the headcount moved
  // or the venue state has moved past what that report carries.
  if (inFlightVenueRevision !== null) {
    return occupancyChanged || venueAfter !== targetRevision;
  }
  // This message itself changed something the Directory shows.
  if (occupancyChanged || venueAfter !== venueBefore) return true;
  // A previous report failed: retry, but at most once per `retryAfterMs`.
  if (reportFailedAt !== null) return now - reportFailedAt > retryAfterMs;
  // Otherwise report only if the last confirmed revision is stale.
  return venueAfter !== targetRevision;
}

/**
 * The players whose apartments a ban must reach. Apartments are never in the
 * Directory, and only the owner or a mutual friend (each asked the other) can
 * be inside one, so a banned player can only be in their own or a mutual
 * friend's. `sentTo` and `receivedFrom` are the ids of their friend requests.
 */
export function apartmentHostIds(
  targetId: string,
  sentTo: readonly string[],
  receivedFrom: readonly string[],
): string[] {
  const received = new Set(receivedFrom);
  return [targetId, ...new Set(sentTo.filter((id) => received.has(id)))];
}
