// The food venues as storefronts in the city. Each venue gets one building on
// a sidewalk row beside a north-south street: in its own neighborhood when
// that neighborhood is built, else on Downtown's rows, in data order. A
// venue with an interior room gets a street door on its row's sidewalk.
import type {
  Building,
  Neighborhood,
} from "../city/buildings/buildingTypes.ts";
import type { RoomId } from "../core/roomTypes.ts";
import type { Vec2 } from "../core/walk.ts";
import { INTERIOR_SPAWN } from "./interiors.ts";
import { FOOD_VENUES, type FoodVenue } from "./venues.ts";
import { WALK_IN_SHELLS, shellSize } from "../city/buildings/walkInShells.ts";
import { NEIGHBORHOOD_IDS, type NeighborhoodId } from "../dialogue/types.ts";

function isNeighborhoodId(value: string): value is NeighborhoodId {
  return NEIGHBORHOOD_IDS.some((n) => n === value);
}

/** The city neighborhood a storefront stands in: its own when the city has built
 * it, Downtown otherwise. */
function cityHood(hood: NeighborhoodId): Neighborhood {
  switch (hood) {
    case "little-manila":
    case "chinatown-koreatown":
    case "arts-district":
    case "beachside":
    case "uptown":
    case "suburbia":
    case "fairground":
    case "nightlife-row":
      return hood;
    default:
      return "downtown";
  }
}

/** A strip of storefront lots along a north-south street: x0..x1 is its depth
 * into the block (x, meters), z0 where it starts and `count` the 6.5 m slots
 * running south (+z). `street`: the side the row's street is on ("west" is
 * toward -x), where its doors stand. */
type Row = {
  x0: number;
  x1: number;
  z0: number;
  count: number;
  street: "west" | "east";
};

// Rows sit beside the cross streets. Their sidewalks run 4 m beyond the kerb,
// and every storefront stops short of them.
// STEP is the slot pitch along a row; DEPTH the frontage of a standard shop.
// The 0.5 m difference is the gap between shops.
const STEP = 6.5;
const DEPTH = 6;
// Downtown's rows, for its own venues and those of neighborhoods not yet
// built (they move out as each one lands)
const DOWNTOWN_ROWS: readonly Row[] = [
  // east of b-south
  { x0: 74, x1: 81, z0: 96, count: 13, street: "west" },
  // west of b-south
  { x0: 47, x1: 54, z0: 96, count: 13, street: "east" },
  // west of a-south
  { x0: -81, x1: -74, z0: 100, count: 13, street: "east" },
  // east of a-south
  { x0: -54, x1: -47, z0: 124, count: 9, street: "west" },
  // b-north, both sides
  { x0: 47, x1: 54, z0: -188, count: 13, street: "east" },
  { x0: 74, x1: 81, z0: -188, count: 13, street: "west" },
  // a-north, both sides
  { x0: -81, x1: -74, z0: -188, count: 13, street: "east" },
  { x0: -54, x1: -47, z0: -188, count: 13, street: "west" },
];

// The built neighborhoods' rows, beside their cross streets and clear of the
// buildings on their main streets (see layout.ts)
const HOOD_ROWS: Partial<Record<NeighborhoodId, readonly Row[]>> = {
  // either side of Little Manila's street (x -320), south of the avenue
  "little-manila": [
    { x0: -310, x1: -303, z0: 46, count: 20, street: "west" },
    { x0: -337, x1: -330, z0: 46, count: 20, street: "east" },
  ],
  // either side of the Chinatown and Koreatown street (x 320)
  "chinatown-koreatown": [
    { x0: 330, x1: 337, z0: 46, count: 20, street: "west" },
    // south of the night market's square (city/nightMarket.ts)
    { x0: 303, x1: 310, z0: 66, count: 17, street: "east" },
  ],
  // the cross streets between the avenue's edge and Gallery Row
  "arts-district": [
    { x0: 74, x1: 81, z0: -242, count: 7, street: "west" },
    { x0: -81, x1: -74, z0: -242, count: 7, street: "east" },
  ],
  // either side of Little Manila's street's run north to Maple Drive
  suburbia: [
    { x0: -310, x1: -303, z0: -242, count: 7, street: "west" },
    { x0: -337, x1: -330, z0: -242, count: 7, street: "east" },
  ],
  // either side of the Chinatown street's run north to Park Avenue
  uptown: [
    { x0: 330, x1: 337, z0: -242, count: 7, street: "west" },
    { x0: 303, x1: 310, z0: -242, count: 7, street: "east" },
  ],
  // beside the Chinatown street's run south, behind the Fairground forecourt
  fairground: [
    { x0: 330, x1: 337, z0: 196, count: 6, street: "west" },
    { x0: 303, x1: 310, z0: 196, count: 6, street: "east" },
  ],
  // the cross streets between the old city edge and Shore Boulevard
  beachside: [
    { x0: 74, x1: 81, z0: 196, count: 7, street: "west" },
    { x0: -81, x1: -74, z0: 196, count: 7, street: "east" },
  ],
};

/** Street doors stand on the row's sidewalk, 1.5 m off its front; the doll
 * lands 4 m off it, past the 2 m door trigger, so leaving never re-enters. */
function doorOf(row: Row, z: number): { door: Vec2; landing: Vec2 } {
  const front = row.street === "west" ? row.x0 : row.x1;
  const out = row.street === "west" ? -1 : 1;
  return { door: [front + out * 1.5, z], landing: [front + out * 4, z] };
}
// Sign colors, cycled by venue index.
const NEON = ["#ff4fb3", "#4fe3ff", "#ffd84f", "#7dff6b", "#b06bff", "#ff8a3d"];

// A rectangle's four corners as [x, z] pairs, in order around its edge.
function rect(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** A storefront's lot: x0..x1 into the block, z..z1 along the street. */
type Slot = { x0: number; x1: number; z: number; z1: number; row: Row };

/** Each venue's frontage along its row and depth into the block: a walk-in
 * venue's shell (city/walkInShells.ts), else the standard 6 x 7 m shop. */
function lotOf(venue: FoodVenue): { along: number; into?: number } {
  const shell = isDoorRoom(venue) ? WALK_IN_SHELLS[venue.room] : undefined;
  if (!shell) return { along: DEPTH };
  const { width, depth } = shellSize(shell);
  return { along: width, into: depth };
}

/** True for the first venue in data order with an interior room. */
function isDoorRoom(
  venue: FoodVenue,
): venue is FoodVenue & { room: NonNullable<FoodVenue["room"]> } {
  return (
    venue.room !== undefined &&
    FOOD_VENUES.find((v) => v.room === venue.room) === venue
  );
}

/** A pool of rows filled in order: each lot takes its frontage and the
 * 0.5 m gap after it, moving on to the next row when the row is full. A
 * row of standard shops lands on the old 6.5 m slots exactly. */
function rowCursor(rows: readonly Row[]) {
  let at = 0;
  let used = 0;
  return (lot: { along: number; into?: number }): Slot | undefined => {
    while (at < rows.length) {
      const row = rows[at];
      const length = row.count * STEP - (STEP - DEPTH);
      if (used + lot.along <= length + 1e-9) {
        // centimeters, so sums of 8.6 m frontages stay exact
        const z = Math.round((row.z0 + used) * 100) / 100;
        used += lot.along + (STEP - DEPTH);
        // walk-in lots run deeper than the row, back from its street front
        const into = lot.into ?? row.x1 - row.x0;
        const [x0, x1] =
          row.street === "west"
            ? [row.x0, row.x0 + into]
            : [row.x1 - into, row.x1];
        return { x0, x1, z, z1: Math.round((z + lot.along) * 100) / 100, row };
      }
      at++;
      used = 0;
    }
    return undefined;
  };
}

/** Each venue's slot, in data order: its own neighborhood's next free lot, or
 * Downtown's when its neighborhood has no rows or they are full. */
const SLOTS: readonly Slot[] = (() => {
  const pools = new Map<
    NeighborhoodId | "downtown-pool",
    ReturnType<typeof rowCursor>
  >();
  pools.set("downtown-pool", rowCursor(DOWNTOWN_ROWS));
  for (const [hood, rows] of Object.entries(HOOD_ROWS))
    if (isNeighborhoodId(hood) && rows) pools.set(hood, rowCursor(rows));
  return FOOD_VENUES.map((venue) => {
    const lot = lotOf(venue);
    const slot =
      pools.get(venue.neighborhood)?.(lot) ?? pools.get("downtown-pool")?.(lot);
    if (!slot) throw new Error(`no storefront slot for ${venue.id}`);
    return slot;
  });
})();

/** The first venue in data order for each interior room gets its street door. */
function isDoorVenue(index: number): boolean {
  return isDoorRoom(FOOD_VENUES[index]);
}

/** A food interior's street door and where a doll lands on leaving (x, z). */
export type RoomExit = { room: RoomId; door: Vec2; landing: Vec2 };

/** Each interior room's street door, and the spot a doll lands on leaving it. */
export const FOOD_ROOM_EXITS: readonly RoomExit[] = FOOD_VENUES.flatMap(
  (venue, i): RoomExit[] => {
    if (!venue.room || !isDoorVenue(i)) return [];
    const slot = SLOTS[i];
    return [{ room: venue.room, ...doorOf(slot.row, (slot.z + slot.z1) / 2) }];
  },
);

/** One storefront per venue, in data order, each with its lit sign. */
export const FOOD_STOREFRONTS: readonly Building[] = FOOD_VENUES.map(
  (venue, i): Building => {
    const slot = SLOTS[i];
    const exit = FOOD_ROOM_EXITS.find((e) => e.room === venue.room);
    // a walk-in venue is entered through its open door, not a teleport
    const walkIn = venue.room !== undefined && WALK_IN_SHELLS[venue.room];
    return {
      id: `food-${venue.id}`,
      neighborhood: cityHood(venue.neighborhood),
      footprint: rect(slot.x0, slot.z, slot.x1, slot.z1),
      height: 9,
      style: "storefront",
      sign: { text: venue.name.toUpperCase(), color: NEON[i % NEON.length] },
      // a walk-in's front is its row's street, where the doorway opens
      ...(walkIn
        ? { front: slot.row.street === "west" ? "xmin" : "xmax" }
        : {}),
      ...(venue.room && exit && isDoorVenue(i) && !walkIn
        ? {
            door: {
              position: exit.door,
              radius: 2,
              label: `Into ${venue.name}`,
              target: venue.room,
              targetSpawn: INTERIOR_SPAWN,
            },
          }
        : {}),
    };
  },
);
