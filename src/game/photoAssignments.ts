// City photography assignments match the game world at the moment of capture.
import type { Neighborhood } from "./city/layout.ts";
import type { RoomId } from "./core/rooms.ts";
import { addXp, type Progression } from "./progression/progression.ts";
import { earn } from "./economy/wallet.ts";

export const PHOTO_SET_XP = 40;

export const PHOTO_SETS = [
  { id: "waterfront", title: "Waterfront" },
  { id: "street-life", title: "Street Life" },
  { id: "inside-daydaze", title: "Inside Daydaze" },
] as const;

type PhotoSetId = (typeof PHOTO_SETS)[number]["id"];

type Assignment = {
  id: string;
  set: PhotoSetId;
  title: string;
  clue: string;
  room: RoomId;
  district?: Neighborhood;
  hours?: readonly [number, number];
  minRain?: number;
};

export const PHOTO_ASSIGNMENTS = [
  {
    id: "marina-sunrise",
    set: "waterfront",
    title: "First Light",
    clue: "Marina, 5–9 AM city time",
    room: "marina",
    hours: [5, 9],
  },
  {
    id: "beachside-sunset",
    set: "waterfront",
    title: "Last Light",
    clue: "Beachside streets, 5–9 PM",
    room: "city",
    district: "beachside",
    hours: [17, 21],
  },
  {
    id: "aquarium-blue",
    set: "waterfront",
    title: "Through the Glass",
    clue: "Inside Uptown Aquarium",
    room: "aquarium",
  },
  {
    id: "fairground-over-water",
    set: "waterfront",
    title: "Wheel by the Water",
    clue: "Inside the amusement park",
    room: "amusement-park",
  },
  {
    id: "nightlife-showers",
    set: "street-life",
    title: "Neon in the Rain",
    clue: "Nightlife Row streets after 8 PM or before 5 AM, while it's raining",
    room: "city",
    district: "nightlife-row",
    hours: [20, 5],
    minRain: 0.3,
  },
  {
    id: "downtown-lunch",
    set: "street-life",
    title: "Lunch Hour",
    clue: "Downtown streets, 11 AM–3 PM",
    room: "city",
    district: "downtown",
    hours: [11, 15],
  },
  {
    id: "little-manila-streets",
    set: "street-life",
    title: "Little Manila",
    clue: "Little Manila streets",
    room: "city",
    district: "little-manila",
  },
  {
    id: "rooftop-after-dark",
    set: "street-life",
    title: "Above the Lights",
    clue: "Hotel rooftop after 8 PM or before 5 AM",
    room: "hotel-rooftop",
    hours: [20, 5],
  },
  {
    id: "museum-archive",
    set: "inside-daydaze",
    title: "In the Archives",
    clue: "Inside the museum",
    room: "museum",
  },
  {
    id: "pottery-studio",
    set: "inside-daydaze",
    title: "Made of Clay",
    clue: "Inside the pottery studio",
    room: "pottery",
  },
  {
    id: "garden-rows",
    set: "inside-daydaze",
    title: "Between the Rows",
    clue: "Inside the community garden",
    room: "garden",
  },
  {
    id: "apartment-gallery",
    set: "inside-daydaze",
    title: "Home in the City",
    clue: "Inside an apartment",
    room: "apartment",
  },
] as const satisfies readonly Assignment[];

export type PhotoAssignmentId = (typeof PHOTO_ASSIGNMENTS)[number]["id"];
export type PhotoContext = {
  room: RoomId;
  district: Neighborhood;
  hour: number;
  rain: number;
};

const ids: ReadonlySet<string> = new Set(PHOTO_ASSIGNMENTS.map(({ id }) => id));
const isAssignment = (id: unknown): id is PhotoAssignmentId =>
  typeof id === "string" && ids.has(id);

export function cleanPhotoAssignments(value: unknown): PhotoAssignmentId[] {
  return Array.isArray(value) ? [...new Set(value.filter(isAssignment))] : [];
}

export function mergePhotoAssignments(
  current: PhotoAssignmentId[],
  incoming: readonly PhotoAssignmentId[],
): PhotoAssignmentId[] {
  const newIds = incoming.filter((id) => !current.includes(id));
  return newIds.length ? [...new Set([...current, ...newIds])] : current;
}

function matches(entry: Assignment, shot: PhotoContext): boolean {
  if (
    entry.room !== shot.room ||
    (entry.district && entry.district !== shot.district)
  ) {
    return false;
  }
  if (entry.minRain !== undefined && !(shot.rain >= entry.minRain))
    return false;
  if (!entry.hours) return true;
  const [from, to] = entry.hours;
  return from < to
    ? shot.hour >= from && shot.hour < to
    : shot.hour >= from || shot.hour < to;
}

export function recordPhotoAssignment(
  current: PhotoAssignmentId[],
  shot: PhotoContext,
): PhotoAssignmentId[] {
  return mergePhotoAssignments(
    current,
    PHOTO_ASSIGNMENTS.filter((entry) => matches(entry, shot)).map(
      ({ id }) => id,
    ),
  );
}

export function photoSetsCompleted(
  photos: readonly PhotoAssignmentId[],
): PhotoSetId[] {
  return PHOTO_SETS.filter(({ id }) =>
    PHOTO_ASSIGNMENTS.every(
      (entry) => entry.set !== id || photos.includes(entry.id),
    ),
  ).map(({ id }) => id);
}

/** A set contributes to Fame once, when its last assignment arrives. */
export function photoFameGain(
  before: readonly PhotoAssignmentId[],
  after: readonly PhotoAssignmentId[],
): number {
  return (
    Math.max(
      0,
      photoSetsCompleted(after).length - photoSetsCompleted(before).length,
    ) * PHOTO_SET_XP
  );
}

/** Guests earn local Fame, while signed-in journals retain collectible progress. */
export function withPhotoAssignments<
  T extends {
    photoAssignments?: PhotoAssignmentId[];
    progression: Progression;
    coins: number;
  },
>(save: T, photoAssignments: PhotoAssignmentId[], guest: boolean): T {
  if (
    save.photoAssignments === photoAssignments ||
    (!save.photoAssignments && photoAssignments.length === 0)
  )
    return save;
  const next = { ...save, photoAssignments };
  if (!guest) return next;
  const reward = addXp(
    save.progression,
    "fame",
    photoFameGain(save.photoAssignments ?? [], photoAssignments),
  );
  return {
    ...next,
    progression: reward.progression,
    coins: earn(save.coins, reward.coins),
  };
}
