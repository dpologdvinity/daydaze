// Local progression: gentle levels, three permanent ladders, rank coins and
// earned titles. Stored XP is validated independently of the outer save. Pure;
// activities.ts and prizeRewards.ts pay XP through addXp, and the save
// (src/game/save.ts) stores a Progression.

import {
  CITY_ATTENDANCE_KINDS,
  type CityAttendanceKind,
} from "../city/events/cityEventKinds.ts";
import { CLUB_NIGHTS, type ClubNight } from "../events/events.ts";
import { cleanHobbyClaims } from "./hobbyMilestones.ts";

/** The three permanent XP ladders: Street (crime, sport, the city), Fame
 * (shows, crowds, clubs) and Hustle (jobs, crafts, food). */
export const LADDERS = ["street", "fame", "hustle"] as const;
export type Ladder = (typeof LADDERS)[number];
/** Rank names per ladder, lowest first; index = rankOf(xp). */
export const RANKS = {
  street: [
    "Nobody",
    "Corner kid",
    "Hustler",
    "Runner",
    "Crew",
    "Shot caller",
    "Boss",
    "Kingpin",
    "Legend",
    "Myth",
  ],
  fame: [
    "Unknown",
    "Local",
    "Regular",
    "It girl",
    "Influencer",
    "Headliner",
    "Icon",
    "Star",
    "Superstar",
    "Legend",
  ],
  hustle: [
    "Broke",
    "Getting by",
    "Steady",
    "Comfortable",
    "Rich",
    "Mogul",
    "Tycoon",
    "Magnate",
    "Empire",
    "Dynasty",
  ],
} as const;
/** XP at which each rank begins (index = rank), per ladder. */
export const RANK_XP = [
  0, 250, 800, 1800, 3500, 6000, 10000, 16000, 25000, 40000,
] as const;

/** The saved progression. `xp` is per ladder (each capped at MAX_XP) and
 * `title` is a "ladder:rank" id of a rank the player has reached, or null. */
export type Progression = {
  version: 1;
  xp: Record<Ladder, number>;
  title: string | null;
  /** Most recent paid occurrence's end time, one bounded entry per night. */
  events: Partial<Record<ClubNight["id"], number>>;
  /** The last city event of each kind joined (its slot), so a reload or a
   * second tap cannot be paid twice. */
  city: Partial<Record<CityAttendanceKind, number>>;
  /** Permanent hobby milestones already paid. */
  hobbies: string[];
};

/** A new player's progression: no XP, no title, no claims. */
export function freshProgression(): Progression {
  return {
    version: 1,
    xp: { street: 0, fame: 0, hustle: 0 },
    title: null,
    events: {},
    city: {},
    hobbies: [],
  };
}

/** The XP at which `level` begins (level 1 is 0), clamped to levels 1-100. The
 * gap between levels grows by 50 XP each level. */
export function levelStart(level: number): number {
  const n = Math.min(100, Math.max(1, Math.floor(level))) - 1;
  return 100 * n + 25 * n * (n - 1);
}
/** XP at level 100: the cap on a ladder and on the total. */
export const MAX_XP = levelStart(100);

/** XP across all three ladders, capped at MAX_XP. */
export function totalXp(p: Progression): number {
  return Math.min(MAX_XP, p.xp.street + p.xp.fame + p.xp.hustle);
}

/** The level (1-100) that `xp` has reached. */
export function levelOf(xp: number): number {
  let level = 1;
  while (level < 100 && xp >= levelStart(level + 1)) level++;
  return level;
}

/** Zero-based rank index; the initial rank is always available. */
export function rankOf(xp: number): number {
  let rank = 0;
  while (rank < RANK_XP.length - 1 && xp >= RANK_XP[rank + 1]) rank++;
  return rank;
}

/** The rank name of the chosen title, or null when none is chosen or its rank
 * is not reached yet. */
export function titleLabel(p: Progression): string | null {
  for (const ladder of LADDERS)
    for (let rank = 0; rank <= rankOf(p.xp[ladder]); rank++)
      if (p.title === `${ladder}:${rank}`) return RANKS[ladder][rank];
  return null;
}

/** Chooses a title ("ladder:rank"); null clears it. A title the player has
 * not reached is ignored (the same progression comes back). */
export function selectTitle(p: Progression, title: string | null): Progression {
  if (title === null) return { ...p, title: null };
  const next = { ...p, title };
  return titleLabel(next) === null ? p : next;
}

/** Invalid grants are inert (not a positive whole number, or already at the
 * cap). Rank coins (100 times the rank number, for each rank passed) are
 * returned with the new XP so a caller can commit both together, with no
 * claim button to replay. */
export function addXp(
  p: Progression,
  ladder: Ladder,
  xp: number,
): { progression: Progression; coins: number } {
  if (!Number.isSafeInteger(xp) || xp <= 0) return { progression: p, coins: 0 };
  const before = rankOf(p.xp[ladder]);
  const nextXp = Math.min(MAX_XP, p.xp[ladder] + xp);
  if (nextXp === p.xp[ladder]) return { progression: p, coins: 0 };
  let coins = 0;
  for (let rank = before + 1; rank <= rankOf(nextXp); rank++)
    coins += rank * 100;
  return { progression: { ...p, xp: { ...p.xp, [ladder]: nextXp } }, coins };
}

// A value's own entries as a Map, or an empty Map for a non-object.
function fields(value: unknown): Map<string, unknown> {
  return new Map(
    typeof value === "object" && value !== null ? Object.entries(value) : [],
  );
}

/** The city-event claims a value holds, keeping only whole slots of known kinds. */
export function cleanCityClaims(value: unknown): Progression["city"] {
  const city = fields(value);
  const claims: Progression["city"] = {};
  for (const kind of CITY_ATTENDANCE_KINDS) {
    const slot = city.get(kind);
    if (typeof slot === "number" && Number.isSafeInteger(slot) && slot >= 0)
      claims[kind] = slot;
  }
  return claims;
}

/** The club-night claims a value holds: the end (ms) of the last night of
 * each known id that was attended. */
export function cleanEventClaims(value: unknown): Progression["events"] {
  const events = fields(value);
  const claims: Progression["events"] = {};
  for (const night of CLUB_NIGHTS) {
    const end = events.get(night.id);
    if (typeof end === "number" && Number.isSafeInteger(end) && end > 0)
      claims[night.id] = end;
  }
  return claims;
}

/** A progression read from storage: bad parts reset, XP clamped, unreached
 * titles dropped. An unknown version gives a fresh one. */
export function cleanProgression(value: unknown): Progression {
  const data = fields(value);
  const p = freshProgression();
  if (data.get("version") !== 1) return p;
  const xp = fields(data.get("xp"));
  for (const ladder of LADDERS) {
    const n = xp.get(ladder);
    if (typeof n === "number" && Number.isSafeInteger(n) && n >= 0)
      p.xp[ladder] = Math.min(MAX_XP, n);
  }
  const title = data.get("title");
  p.events = cleanEventClaims(data.get("events"));
  p.city = cleanCityClaims(data.get("city"));
  p.hobbies = cleanHobbyClaims(data.get("hobbies"));
  return typeof title === "string" ? selectTitle(p, title) : p;
}
