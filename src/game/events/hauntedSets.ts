// The haunted escape's rooms and scares: each depth of a run is a different
// room set (the client dresses the front hall as it), and each wrong door
// plays one of the house's scares in the room, with its line. Jumps and
// creaks, never gore. Pure and seeded. It also places the Meshy decor of the
// entry hall (the clock and the mirror transom).

import type { Vec2 } from "../core/walk.ts";

/** The house's room sets, in no order. */
export const ROOM_SETS = [
  "parlor",
  "nursery",
  "library",
  "dining",
  "bedroom",
  "attic",
  "chapel",
  "conservatory",
] as const;
/** One of ROOM_SETS. */
export type RoomSet = (typeof ROOM_SETS)[number];

/** What a scare does in the room. */
export type ScareKind =
  | "doll-head"
  | "candles-out"
  | "sheet-slide"
  | "rocking-chair"
  | "portrait-eyes"
  | "music-box";

/** Each scare with the line that names it. */
export const SCARES: readonly { kind: ScareKind; line: string }[] = [
  {
    kind: "doll-head",
    line: "A porcelain doll turns its head to watch you go.",
  },
  { kind: "candles-out", line: "Every candle in the room goes out at once." },
  {
    kind: "sheet-slide",
    line: "A sheet slides off a chair. Nobody's sitting there. Nobody you can see.",
  },
  {
    kind: "rocking-chair",
    line: "A rocking chair keeps rocking long after you look away.",
  },
  {
    kind: "portrait-eyes",
    line: "The portrait's eyes were looking the other way a second ago.",
  },
  {
    kind: "music-box",
    line: "A music box starts playing, then stops mid-note.",
  },
];

// Only reached if SCARES were empty; keeps the return type total.
const FALLBACK = {
  kind: "candles-out",
  line: "Every candle in the room goes out at once.",
} as const;

// Integer hash of two numbers, for the seeded picks.
const hash = (a: number, b: number) =>
  Math.imul((a ^ Math.imul(b + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0;

/** The set room `depth` of a run is dressed as; never the last one again. */
export function roomSet(seed: number, depth: number): RoomSet {
  const pick = (d: number) => hash(seed, d * 31 + 7) % ROOM_SETS.length;
  let i = pick(depth);
  // step past the previous depth's set, so neighbors always differ
  if (depth > 0 && i === indexAt(seed, depth - 1))
    i = (i + 1) % ROOM_SETS.length;
  return ROOM_SETS[i] ?? "parlor";
}

// Position of the set room `depth` uses in ROOM_SETS (recomputes the chain
// back to depth 0, a handful of steps at most).
function indexAt(seed: number, depth: number): number {
  return ROOM_SETS.indexOf(roomSet(seed, depth));
}

/** The scare behind a wrong door at `depth` with `nerve` left. */
export function scareFor(
  seed: number,
  depth: number,
  nerve: number,
): { kind: ScareKind; line: string } {
  return SCARES[hash(seed, depth * 5 + nerve) % SCARES.length] ?? FALLBACK;
}

// --- The entry hall's Meshy decor -------------------------------------------
// The hall is the front of the house, south of the plywood wall that runs
// across it (z 0.6 to 1.2, x -3.5 to the east wall at 7). The escape's three
// doors, curtains, furniture slots (x up to 5.25) and rug (to x 5) all stand
// west of x 5.3 along that wall, so the clock takes its far east end.

// Where the clock's base sits: against the wall's south face (z 1.2), set off
// by half the clock's depth (0.21) plus a 0.02 gap.
const CLOCK_AT: Vec2 = [6.25, 1.2 + 0.21 + 0.02];
// The clock's footprint, so nobody walks through it (see HALL_CLOCK.blocker).
const CLOCK_BLOCKER: readonly Vec2[] = [
  [5.9, 1.2],
  [6.6, 1.2],
  [6.6, 1.7],
  [5.9, 1.7],
];

/** The Hour of Ivy astronomer's clock: 0.6 x 0.42 m and 2.3 m tall as made,
 * standing against the wall's south face (z 1.2), facing the hall. */
export const HALL_CLOCK = {
  model: "haunted-astronomers-clock",
  at: CLOCK_AT,
  size: { width: 0.6, depth: 0.42, height: 2.3 },
  /** Its body is a blocker: x 5.9 to 6.6, from the wall out to z 1.7. */
  blocker: CLOCK_BLOCKER,
} as const;

/** The doorless gap west of the cross wall (x -7 to -3.5), the route's way
 * through to the back rooms. A dark lintel closes it from 2.2 m to the wall's
 * 2.8 m top, so the transom has something to hang on; people walk under it. */
export const HALL_GAP = {
  x0: -7,
  x1: -3.5,
  z0: 0.6,
  z1: 1.2,
  under: 2.2,
} as const;

/** The Burnished Pair mirror transom: 0.66 x 1.7 m (0.13 m deep) as made, laid
 * on its side (rolled a quarter turn) and shown at 0.8x, so it reads 1.36 m
 * wide and 0.53 m tall on the lintel's south face, centered in the gap. */
export const MIRROR_TRANSOM = {
  model: "haunted-mirror-transom",
  scale: 0.8,
  /** After the roll: the long side runs along x. */
  size: { width: 0.66, depth: 0.13, height: 1.7 },
  /** Meters along x of the gap's middle. */
  centerX: (HALL_GAP.x0 + HALL_GAP.x1) / 2,
  /** Height of its middle above the floor, meters (on the lintel). */
  centerY: 2.5,
} as const;
