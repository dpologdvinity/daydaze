// Festival discovery derives street arrivals, activity markers, news and
// opt-in reminder transitions from the tier-filtered annual schedule.
import { neighborhoodAt } from "../../city/cells.ts";
import type { Neighborhood } from "../../city/layout.ts";
import { isWalkInVenue } from "../../city/buildings/walkIns.ts";
import { CITY_PLACES, VENUE_PLACES } from "../../city/places.ts";
import { mayEnter, type ContentTier } from "../../core/age.ts";
import { ROOMS, SOLO_ROOMS, type RoomId, type Spawn } from "../../rooms.ts";
import { isCivilDate } from "./civilDate.ts";
import { FESTIVAL_IDS, type FestivalLocation } from "./registry.ts";
import type { FestivalScheduleRow } from "./schedule.ts";

export type FestivalRoute = { name: string; spawn: Spawn; directions: string };

/** Public location labels, shared by map, phone and news. */
export function festivalLocationName(location: FestivalLocation): string {
  return location.kind === "room"
    ? ROOMS[location.room].name
    : (CITY_PLACES.find((p) => p.id === location.neighborhood)?.label ??
        location.neighborhood);
}

/** A route lands outside the first venue. Remaining venue transitions must
 * be walked through existing portals. Never route through private rooms. */
export function festivalRoute(
  location: FestivalLocation,
  tier: ContentTier,
): FestivalRoute | null {
  const name = festivalLocationName(location);
  if (location.kind === "neighborhood") {
    const place = CITY_PLACES.find((p) => p.id === location.neighborhood);
    return place
      ? { name, spawn: place.spawn, directions: `Explore ${name} on foot.` }
      : null;
  }
  const allowed = (room: RoomId) =>
    !SOLO_ROOMS.has(room) && mayEnter(room, tier === "adult");
  if (!allowed(location.room)) return null;
  if (location.room === "city")
    return {
      name,
      spawn: ROOMS.city.spawn,
      directions: "Explore the city on foot.",
    };
  // First choices are the existing sidewalk landings, including walk-ins.
  const roots = VENUE_PLACES.filter((p) => allowed(p.room)).map((p) => ({
    room: p.room,
    spawn: p.spawn,
    directions: `Enter ${p.label}.`,
  }));
  // Some standalone trips start from a city portal rather than a building.
  for (const portal of ROOMS.city.portals) {
    if (!allowed(portal.target) || roots.some((p) => p.room === portal.target))
      continue;
    const exit = ROOMS[portal.target].portals.find((p) => p.target === "city");
    if (exit)
      roots.push({
        room: portal.target,
        spawn: exit.targetSpawn,
        directions: `Enter ${ROOMS[portal.target].name}.`,
      });
  }
  const visited = new Set<RoomId>(["city"]);
  for (const candidate of roots) {
    if (visited.has(candidate.room)) continue;
    visited.add(candidate.room);
    if (candidate.room === location.room)
      return { name, spawn: candidate.spawn, directions: candidate.directions };
    // Walk-ins mount in city coordinates; their legacy standalone portals
    // are not world interactions. They remain valid final destinations only.
    if (isWalkInVenue(candidate.room)) continue;
    for (const portal of ROOMS[candidate.room].portals) {
      if (allowed(portal.target) && !visited.has(portal.target))
        roots.push({
          room: portal.target,
          spawn: candidate.spawn,
          directions: `${candidate.directions} Then ${portal.label}.`,
        });
    }
  }
  return null;
}

/** Multiple public events sharing one physical arrival share one map marker;
 * the calendar still retains every individual location and occurrence. */
export type FestivalMarker = { route: FestivalRoute; labels: string[] };
export function festivalMarkers(
  rows: readonly FestivalScheduleRow[],
  tier: ContentTier,
): FestivalMarker[] {
  const markers = new Map<string, FestivalMarker>();
  for (const row of rows) {
    if (!row.on) continue;
    for (const location of row.locations) {
      const route = festivalRoute(location, tier);
      if (!route) continue;
      const key = route.spawn.position.join(",");
      const existing = markers.get(key);
      if (existing) {
        if (!existing.labels.includes(row.label))
          existing.labels.push(row.label);
      } else markers.set(key, { route, labels: [row.label] });
    }
  }
  return [...markers.values()];
}

/** Nearby events are the active markers reachable from the player's current
 * city district. Overlapping markers for the same festival produce one label. */
export function nearbyFestivalLabels(
  markers: readonly FestivalMarker[],
  neighborhood: Neighborhood,
): string[] {
  return [
    ...new Set(
      markers
        .filter(
          (marker) =>
            neighborhoodAt(marker.route.spawn.position) === neighborhood,
        )
        .flatMap((marker) => marker.labels),
    ),
  ];
}

/** News comes only from verified, enabled occurrences. Upcoming news is
 * limited to the next day, so an annual schedule does not swamp score news. */
export function festivalHeadlines(
  rows: readonly FestivalScheduleRow[],
): string[] {
  return rows
    .filter(
      (row) =>
        row.status === "enabled" &&
        row.occurrence.verified &&
        (row.on || row.inMs <= 86_400_000),
    )
    .map(
      (row) =>
        `${row.label} ${row.on ? "is on now" : "starts within a day"} at ${row.locations.map(festivalLocationName).join(", ")}.`,
    );
}

/** Reminder preferences are local to the browser and keyed by occurrence.
 * Seen receipts prevent repeated announcements on reload or calendar reopen. */
export type FestivalReminders = Record<string, "pending" | "seen">;
const reminderId = (id: string): boolean => {
  const [festival, date, ...extra] = id.split(":");
  if (
    extra.length ||
    !FESTIVAL_IDS.some((value) => value === festival) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")
  )
    return false;
  const [year, month, day] = date.split("-").map(Number);
  return isCivilDate({ year, month, day });
};

/** Validate localStorage before consuming anything from it. */
export function parseReminders(raw: string | null): FestivalReminders {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};
    const state: FestivalReminders = {};
    for (const [id, value] of Object.entries(parsed)) {
      const preference: unknown = value;
      if (reminderId(id) && (preference === "pending" || preference === "seen"))
        state[id] = preference;
    }
    return state;
  } catch {
    return {};
  }
}

/** Disabling a reminder removes it; enabling a seen reminder preserves its receipt. */
export function toggleReminder(
  state: FestivalReminders,
  id: string,
  enable: boolean,
): FestivalReminders {
  if (!reminderId(id)) return state;
  const next = { ...state };
  if (enable) next[id] = state[id] ?? "pending";
  else delete next[id];
  return next;
}

/** Consume only active live schedule rows. Drop expired/ineligible keys and
 * commit seen receipts before showing the due reminders. */
export function updateReminders(
  state: FestivalReminders,
  rows: readonly FestivalScheduleRow[],
): { state: FestivalReminders; due: FestivalScheduleRow[] } {
  const next: FestivalReminders = {};
  const due: FestivalScheduleRow[] = [];
  for (const row of rows) {
    const id = row.occurrence.id;
    const value = state[id];
    if (!value || row.status !== "enabled" || !row.occurrence.verified)
      continue;
    if (row.on && value === "pending") {
      next[id] = "seen";
      due.push(row);
    } else next[id] = value;
  }
  return { state: next, due };
}
