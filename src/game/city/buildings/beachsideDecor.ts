// Beachside's Meshy decor: conch showers at the beach accesses and shell
// seats beside the deck benches (public/models/meshy/beachside/, drawn by
// MeshyStreet.tsx). Each piece's spots and its solid footprint are derived
// here from the boardwalk's own anchors (boardwalk.ts), so a model and its
// blocker cannot drift apart, and layout.ts folds the blockers into the walk
// rules. Pure data; the rows are picked by index (the test checks each one
// is clear of the other beach furniture and the sand's fixtures).
import { BODY_RADIUS } from "../../core/areaTypes.ts";
import { FISHING_SPOTS } from "../../minigames/fishing.ts";
import type { Vec2 } from "../../core/walk.ts";
import {
  BEACH_ACCESS_XS,
  BENCH_ROW_XS,
  benchX,
  DECK,
  SEA_BENCH_Z,
} from "./boardwalk.ts";

/** One piece standing on the deck or sand: its middle and its turn (three.js `rotation.y`, front toward +z). */
export type BeachSpot = { x: number; z: number; yaw: number };

/** The shipped models' sizes in meters (`qa_glb.mjs`): the fitted height and the base's half extents along x and z. */
/** Conch shower: height and base half extents. */
export const SHOWER_MODEL = { height: 2.5, halfX: 0.43, halfZ: 0.42 } as const;
/** Shell seat: height and base half extents. */
export const SEAT_MODEL = { height: 1.298, halfX: 1.25, halfZ: 0.29 } as const;

/** The rows whose bench has a cart beside it (boardwalk.ts puts a stall on the deck's sea side every 56 m). */
const CART_ROWS: readonly number[] = [6, 13, 20, 27];

/**
 * The seats stand 3 m west of a deck bench (the bench is 1.8 m wide, the seat
 * 2.5 m, which leaves a body's width between them), facing the sea as it does.
 * Every third row has one, except beside a cart and except where the seat
 * would stand across a beach access's 9 m opening or in the lane south of the
 * pier's fishing spot (the walk back to the car leaves the spot along its x).
 */
export const SEATS: readonly BeachSpot[] = BENCH_ROW_XS.flatMap(
  (row, i): BeachSpot[] => {
    const x = benchX(row) - 3;
    const inAccess = BEACH_ACCESS_XS.some(
      (gap) => Math.abs(x - gap) < 4.5 + SEAT_MODEL.halfX,
    );
    const inFishingLane =
      Math.abs(x - FISHING_SPOTS.boardwalk.position[0]) <
      SEAT_MODEL.halfX + BODY_RADIUS;
    return i % 3 === 0 && !CART_ROWS.includes(i) && !inAccess && !inFishingLane
      ? [{ x, z: SEA_BENCH_Z, yaw: 0 }]
      : [];
  },
);

/** The stretches of the deck's sea side along x taken by the benches (1.8 m), the trash can 6 m past each (0.8 m) and the seats. */
const TAKEN: readonly (readonly [x0: number, x1: number])[] = [
  ...BENCH_ROW_XS.flatMap((row): [number, number][] => [
    [benchX(row) - 0.9, benchX(row) + 0.9],
    [benchX(row) + 5.6, benchX(row) + 6.4],
  ]),
  ...SEATS.map((s): [number, number] => [
    s.x - SEAT_MODEL.halfX,
    s.x + SEAT_MODEL.halfX,
  ]),
];

/** The accesses that get no shower: 3, where a lamp post stands (layout.ts puts one every 31 m along the deck's edge). */
const NO_SHOWER: readonly number[] = [3];

/**
 * The showers stand on the deck 3.2 m west of a beach access's middle (1.3 m
 * inside its west edge, a step up from the sand, 1.6 m in from the deck's sea
 * edge), turned to the sea (yaw 0 faces +z, south), at every
 * access where a body fits either side of one between the benches, trash cans
 * and seats.
 */
export const SHOWERS: readonly BeachSpot[] = BEACH_ACCESS_XS.flatMap(
  (gap, i): BeachSpot[] => {
    if (NO_SHOWER.includes(i)) return [];
    const x = gap - 3.2;
    const free = TAKEN.every(
      ([x0, x1]) =>
        x + SHOWER_MODEL.halfX + 2 * BODY_RADIUS < x0 ||
        x - SHOWER_MODEL.halfX - 2 * BODY_RADIUS > x1,
    );
    return free ? [{ x, z: DECK.z1 - 1.6, yaw: 0 }] : [];
  },
);

/** The footprint of a piece at `spot`: a box `halfX` by `halfZ` about it, turned `yaw` (a quarter turn swaps them). */
function footprint(
  spot: BeachSpot,
  halfX: number,
  halfZ: number,
): readonly Vec2[] {
  const turned = Math.abs(Math.sin(spot.yaw)) > 0.7;
  const [hx, hz] = turned ? [halfZ, halfX] : [halfX, halfZ];
  return [
    [spot.x - hx, spot.z - hz],
    [spot.x + hx, spot.z - hz],
    [spot.x + hx, spot.z + hz],
    [spot.x - hx, spot.z + hz],
  ];
}

/** The showers' solid footprints, in the same order as SHOWERS. */
export const SHOWER_BLOCKERS: readonly (readonly Vec2[])[] = SHOWERS.map((s) =>
  footprint(s, SHOWER_MODEL.halfX, SHOWER_MODEL.halfZ),
);
/** The seats' solid footprints, in the same order as SEATS. */
export const SEAT_BLOCKERS: readonly (readonly Vec2[])[] = SEATS.map((s) =>
  footprint(s, SEAT_MODEL.halfX, SEAT_MODEL.halfZ),
);

/** Everything solid among the pieces, for layout.ts's walk rules. */
export const BEACHSIDE_DECOR_BLOCKERS: readonly (readonly Vec2[])[] = [
  ...SHOWER_BLOCKERS,
  ...SEAT_BLOCKERS,
];
