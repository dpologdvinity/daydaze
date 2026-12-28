// What one online player's hit tells the others on the street: a walker
// knocked down by her car, or a traffic car that stopped after hitting her on
// foot. A street note is one small JSON string (relayed by the room as a
// `street` message, networkProtocol.ts) with the shared-clock time of the hit,
// so every peer plays the same fall and the same halt from that moment, even
// if the note arrives a moment late. Pure: parsed strictly, anything off is
// refused. The hit itself stays the sender's call, as in the rest of #440.
// Kept free of the city layout so the room server can validate with it too;
// streetSync.ts plays a note.

import { MAX_GAME_DATA } from "../../../net/networkProtocol.ts";

/** Walkers and cars are named by their index: far past any fleet or crowd. */
export const STREET_MAX_ID = 4095;
/** The fastest a hit can be, m/s (a car at top speed is far under it). */
const MAX_SPEED = 100;
/** A note is played from up to this long after it was struck, seconds. */
const MAX_AGE = 6;
/** ...and from this far before it (a peer's clock a little behind), seconds. */
const MAX_AHEAD = 2;

/**
 * A hit: `k` says what was hit (`walker`: NPC walker `i` knocked down by a
 * car; `car`: traffic car `i` stopped after hitting a player), `t` is the
 * shared-clock second it happened, `speed` the car's m/s at contact and `dir`
 * the car's heading as a walk.ts yaw (0 faces +z).
 */
export const NPC_FIGHT_REACTIONS = [
  "fight-jab",
  "fight-shove",
  "fight-guard",
  "fight-dodge",
  "fight-hit",
  "trip-fall",
] as const;
export type NpcFightReaction = (typeof NPC_FIGHT_REACTIONS)[number];
export type StreetNote =
  | { k: "walker" | "car"; i: number; t: number; speed: number; dir: number }
  | { k: "fight"; i: number; t: number; reaction: NpcFightReaction };

export function encodeStreet(note: StreetNote): string {
  const t = Math.round(note.t * 1000) / 1000;
  return note.k === "fight"
    ? JSON.stringify({ k: note.k, i: note.i, t, reaction: note.reaction })
    : JSON.stringify({
        k: note.k,
        i: note.i,
        t,
        speed: note.speed,
        dir: Math.round(note.dir * 1000) / 1000,
      });
}

const num = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

/** The note in `data`, or null when it is not exactly one. */
export function parseStreet(data: string): StreetNote | null {
  if (data.length > MAX_GAME_DATA) return null;
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const f = new Map<string, unknown>(Object.entries(value));
  const k = f.get("k");
  const i = f.get("i");
  const t = f.get("t");
  if (k === "fight") {
    const reaction = NPC_FIGHT_REACTIONS.find((id) => id === f.get("reaction"));
    return reaction &&
      num(i, 0, STREET_MAX_ID) &&
      Number.isInteger(i) &&
      num(t, 0, 1e10)
      ? { k, i, t, reaction }
      : null;
  }
  const speed = f.get("speed");
  const dir = f.get("dir");
  if (
    (k !== "walker" && k !== "car") ||
    !num(i, 0, STREET_MAX_ID) ||
    !Number.isInteger(i) ||
    // seconds since the epoch: well before 2200
    !num(t, 0, 1e10) ||
    !num(speed, 0, MAX_SPEED) ||
    !num(dir, -2 * Math.PI, 2 * Math.PI)
  )
    return null;
  return { k, i, t, speed, dir };
}

/** Whether a note struck at `note.t` is worth playing at `now` (shared seconds). */
export const streetFresh = (note: StreetNote, now: number): boolean =>
  now - note.t <= MAX_AGE && note.t - now <= MAX_AHEAD;
