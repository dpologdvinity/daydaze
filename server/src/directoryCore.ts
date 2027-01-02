// The Directory's pure rules for room copies: given each copy's head count, list
// the copies a player can choose from and pick the one to join, and decide when
// a room host must report its presence and venues. Copies are numbered from 1;
// copy 1 is always listed.

import { mayEnter } from "../../src/game/core/age.ts";
import { isRoomId, type RoomId } from "../../src/game/rooms.ts";
import { parseCopy } from "./routes.ts";
import { isPublicHotspot } from "../../src/net/hotspotVenue.ts";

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

/** Maximum number of occupied public destinations returned by `/api/hotspots`. */
export const MAX_HOTSPOTS = 12;

/** One occupied public destination returned by the directory summary. */
export type HotspotVenue = {
  /** Destination room or walk-in venue id. */
  roomId: RoomId;
  /** Transport room that hosts the destination (equals `roomId` for standalone rooms). */
  hostRoom: RoomId;
  /** Aggregate player count across live same-tier copies of this destination. */
  count: number;
  /** Suggested copy number with players (prefers an open copy). */
  copy: number;
  /** True when every occupied copy of this destination is at capacity. */
  full: boolean;
};

/** Aggregate public directory snapshot with no player identities. */
export type HotspotsListing = {
  updatedAt: number;
  total: number;
  venues: HotspotVenue[];
};

type RawCopyRow = { roomId: string; copy: number; count: number };
type RawVenueRow = {
  roomId: string;
  copy: number;
  venue: string;
  count: number;
};

function pickCopy(
  entries: readonly { copy: number; venueCount: number; full: boolean }[],
): { copy: number; full: boolean } {
  const open = entries.filter((entry) => !entry.full);
  const pool = open.length > 0 ? open : entries;
  const best = [...pool].sort(
    (a, b) => b.venueCount - a.venueCount || a.copy - b.copy,
  )[0];
  return { copy: best?.copy ?? 1, full: open.length === 0 };
}

/**
 * Aggregates live public room copies and walk-in venues into a bounded,
 * identity-free hotspot summary for the requested content tier.
 */
export function aggregateHotspots({
  copyRows,
  venueRows,
  capacity,
  adultOk,
  now,
  limit = MAX_HOTSPOTS,
}: {
  copyRows: readonly RawCopyRow[];
  venueRows: readonly RawVenueRow[];
  capacity: number;
  adultOk: boolean;
  now: number;
  limit?: number;
}): HotspotsListing {
  const copyTotals = new Map<string, number>();
  const roomBuckets = new Map<
    RoomId,
    { copy: number; venueCount: number; full: boolean }[]
  >();
  let total = 0;

  for (const row of copyRows) {
    if (!isRoomId(row.roomId) || !parseCopy(row.copy)) continue;
    if (!Number.isInteger(row.count) || row.count < 0) continue;
    if (
      !isPublicHotspot(row.roomId, row.roomId) ||
      !mayEnter(row.roomId, adultOk)
    )
      continue;
    copyTotals.set(`${row.roomId}:${row.copy}`, row.count);
    total += row.count;
    if (row.count === 0) continue;
    const bucket = roomBuckets.get(row.roomId) ?? [];
    bucket.push({
      copy: row.copy,
      venueCount: row.count,
      full: row.count >= capacity,
    });
    roomBuckets.set(row.roomId, bucket);
  }

  const venueBuckets = new Map<
    RoomId,
    {
      hostRoom: RoomId;
      entries: { copy: number; venueCount: number; full: boolean }[];
    }
  >();
  for (const row of venueRows) {
    if (!isRoomId(row.roomId) || !isRoomId(row.venue)) continue;
    if (row.venue === row.roomId || !parseCopy(row.copy)) continue;
    if (!Number.isInteger(row.count) || row.count < 1) continue;
    if (
      !isPublicHotspot(row.venue, row.roomId) ||
      !mayEnter(row.venue, adultOk)
    )
      continue;
    const hostTotal = copyTotals.get(`${row.roomId}:${row.copy}`);
    // Venue occupancy is a subset of a live host copy, never a new crowd.
    if (hostTotal === undefined || row.count > hostTotal) continue;
    const existing = venueBuckets.get(row.venue) ?? {
      hostRoom: row.roomId,
      entries: [],
    };
    existing.entries.push({
      copy: row.copy,
      venueCount: row.count,
      full: hostTotal >= capacity,
    });
    venueBuckets.set(row.venue, existing);
  }

  const combined = new Map<RoomId, HotspotVenue>();
  for (const [roomId, entries] of roomBuckets) {
    const count = entries.reduce((sum, entry) => sum + entry.venueCount, 0);
    const chosen = pickCopy(entries);
    combined.set(roomId, {
      roomId,
      hostRoom: roomId,
      count,
      copy: chosen.copy,
      full: chosen.full,
    });
  }
  for (const [venueId, { hostRoom, entries }] of venueBuckets) {
    const count = entries.reduce((sum, entry) => sum + entry.venueCount, 0);
    const prev = combined.get(venueId);
    if (prev && prev.count >= count) continue;
    const chosen = pickCopy(entries);
    combined.set(venueId, {
      roomId: venueId,
      hostRoom,
      count,
      copy: chosen.copy,
      full: chosen.full,
    });
  }

  const cap = Math.max(0, Math.min(limit, MAX_HOTSPOTS));
  const venues = [...combined.values()]
    .sort((a, b) => b.count - a.count || a.roomId.localeCompare(b.roomId))
    .slice(0, cap);

  return { updatedAt: now, total, venues };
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
