// Pure view-model helpers for the Happening Now discovery panel: tier
// filtering, truthful live/stale/offline status, travel route reuse via
// `friendTrip`, upcoming event selection from the existing read-only schedule
// helpers, and nearby/solo playable choices. No React or network I/O.

import { mayEnter } from "../game/core/age.ts";
import { contestSchedule } from "../game/events/contests.ts";
import { formatWait, schedule } from "../game/events/events.ts";
import { hotspotsIn, type Hotspot } from "../game/hotspots.ts";
import { ROOMS, type RoomId } from "../game/rooms.ts";
import { friendTrip, type FriendTrip } from "./friends.ts";
import { isPublicHotspot } from "./hotspotVenue.ts";
import type { HotspotsListing, HotspotVenue } from "./client/api.ts";

/** How old a directory snapshot may be before it is marked stale. */
export const STALE_HOTSPOTS_MS = 60_000;

/** Truthful discovery state shown in the Happening Now header. */
export type HotspotStatus =
  "offline" | "loading" | "error" | "stale" | "empty" | "live";

/** One live or upcoming scheduled session for the concise discovery view. */
export type UpcomingSession = {
  key: string;
  label: string;
  where: string;
  when: string;
  on: boolean;
  /** Optional public room the player can jump to directly. */
  roomId?: RoomId;
};

/** Solo playable options for the current room and nearby public venues. */
export type SoloOptions = {
  nearby: readonly Hotspot[];
  destinations: readonly RoomId[];
};

// Public venues with reliable solo activities when nobody else is online.
const SOLO_DESTINATIONS: readonly RoomId[] = [
  "arcade-bar",
  "pulse",
  "plaza",
  "amusement-park",
  "bowling",
  "karaoke",
];

/** Keeps only public destinations and host rooms allowed for this content tier. */
export function filterHotspots(
  venues: readonly HotspotVenue[],
  adultOk: boolean,
): HotspotVenue[] {
  return venues.filter(
    // A validated host is the destination itself or the public city.
    (v) => isPublicHotspot(v.roomId, v.hostRoom) && mayEnter(v.roomId, adultOk),
  );
}

/** Computes the truthful UI status from connectivity, fetch state, and freshness. */
export function hotspotStatus({
  online,
  loading,
  failed,
  data,
  venues,
  now,
}: {
  online: boolean;
  loading: boolean;
  failed: boolean;
  data: HotspotsListing | null;
  venues: readonly HotspotVenue[];
  now: number;
}): HotspotStatus {
  if (!online) return "offline";
  if (loading && !data) return "loading";
  if (failed) return data ? "stale" : "error";
  if (!data) return "loading";
  if (now - data.updatedAt > STALE_HOTSPOTS_MS) return "stale";
  if (venues.length === 0) return "empty";
  return "live";
}

/** Reuses `friendTrip` so traveling to a hotspot uses normal room and walk-in routes. */
export function hotspotTrip(
  currentRoom: RoomId | undefined,
  venue: HotspotVenue,
): FriendTrip {
  return friendTrip(
    currentRoom,
    {
      roomId: venue.hostRoom,
      copy: venue.copy,
      venue: venue.roomId,
    },
    venue.roomId,
  );
}

/** Picks the soonest/live public sessions from existing schedules without modifying them. */
export function pickUpcomingSessions({
  nightMs,
  contestMs,
  showSec,
  paradeSec,
  prideSec,
  adultOk,
  limit = 4,
}: {
  nightMs: number;
  contestMs: number;
  showSec: number;
  paradeSec: number;
  prideSec: number;
  adultOk: boolean;
  limit?: number;
}): UpcomingSession[] {
  const nights = schedule(nightMs).flatMap((r) => {
    const clubs = r.clubs.filter((c) => mayEnter(c, adultOk));
    if (clubs.length === 0) return [];
    const first = clubs[0];
    return [
      {
        key: `night:${r.id}`,
        label: r.label,
        where: clubs.map((c) => ROOMS[c].name).join(", "),
        on: r.on,
        wait: r.on ? r.leftMs : r.inMs,
        when: r.on
          ? `on now · ${formatWait(r.leftMs)} left`
          : `in ${formatWait(r.inMs)}`,
        roomId: first,
      },
    ];
  });
  const contests = contestSchedule(contestMs).map<
    UpcomingSession & { wait: number }
  >((r) => ({
    key: `contest:${r.id}`,
    label: r.label,
    where: r.where,
    on: r.on,
    wait: r.on ? r.leftMs : r.inMs,
    when: r.on
      ? `on now · ${formatWait(r.leftMs)} left`
      : `in ${formatWait(r.inMs)}`,
    roomId: "marina",
  }));
  const quick: (UpcomingSession & { wait: number })[] = [
    {
      key: "quick:pride",
      label: "Pride night",
      where: "in the clubs",
      on: prideSec === 0,
      wait: prideSec * 1000,
      when: prideSec === 0 ? "on now" : `in ${formatWait(prideSec * 1000)}`,
      roomId: "pulse",
    },
    {
      key: "quick:fireworks",
      label: "Fireworks",
      where: "over the beach",
      on: showSec === 0,
      wait: showSec * 1000,
      when: showSec === 0 ? "on now" : `in ${formatWait(showSec * 1000)}`,
      roomId: "city",
    },
    {
      key: "quick:parade",
      label: "Pride parade",
      where: "along the boardwalk",
      on: paradeSec === 0,
      wait: paradeSec * 1000,
      when: paradeSec === 0 ? "on now" : `in ${formatWait(paradeSec * 1000)}`,
      roomId: "city",
    },
  ];
  return [...quick, ...nights, ...contests]
    .sort((a, b) => Number(b.on) - Number(a.on) || a.wait - b.wait)
    .slice(0, Math.max(0, limit))
    .map(({ wait: _wait, ...rest }) => rest);
}

/** Nearby playable minigames in `currentRoom` plus public solo venues to visit. */
export function soloSuggestions(
  currentRoom: RoomId,
  ms: number,
  adultOk: boolean,
): SoloOptions {
  const nearby = mayEnter(currentRoom, adultOk)
    ? hotspotsIn(currentRoom, ms)
    : [];
  const destinations = SOLO_DESTINATIONS.filter(
    (room) => room !== currentRoom && mayEnter(room, adultOk),
  ).slice(0, 4);
  return { nearby, destinations };
}
