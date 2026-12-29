// The room-local shells of the walk-in venues (docs/specs/2026-12-04-walk-in-
// interiors-design.md): each venue's floor, walls, front openings and ceiling
// in its own room coordinates, where +z points out through the front door to
// the street and x runs across the frontage. One local meter is one city
// meter. These are the existing rooms' plans (food/interiors.ts and
// kamayanHall.ts), so the city shell and the standalone room agree.
// Pure data with no city imports: food/storefronts.ts sizes its bays from
// these, and city/walkIns.ts places them.
import * as BOXING from "../../fight/boxingGym.ts";
import { INTERIOR_FLOOR } from "../../food/interiors.ts";
import * as KAMAYAN from "../../venues/outdoors/kamayanHall.ts";
import * as UBE_BAKERY from "../../venues/dining/ubeBakery.ts";
import * as BOWLING from "../../venues/outdoors/bowlingAlley.ts";
import * as KARAOKE from "../../karaoke/karaoke.ts";
import * as LA_NOCHE from "../../venues/nightlife/laNoche.ts";
import * as WAREHOUSE from "../../venues/nightlife/warehouse.ts";
import * as BOOKS from "../../venues/dining/bookshop.ts";
import * as MOTORS from "../../venues/dining/dealership.ts";
import * as GALLERY from "../../venues/outdoors/gallery.ts";
import * as MUSEUM from "../../venues/outdoors/museum.ts";
import { SALON_BLOCKERS, SALON_FLOOR } from "../../venues/dining/salon.ts";
import {
  AQUARIUM_FLOOR,
  POTTERY_BLOCKERS,
  POTTERY_FLOOR,
  PULSE_FLOOR,
  VELVET_ROOM_FLOOR,
} from "../../venues/nightlife/clubFloors.ts";
import { POOL_BLOCKER } from "../../events/sealShow.ts";
import type { RoomId } from "../../core/roomTypes.ts";
import type { Vec2 } from "../../core/walk.ts";

/** A glazed span of the front wall, local x0..x1, sill to top in meters. */
export type ShellWindow = {
  x0: number;
  x1: number;
  sill: number;
  top: number;
};

/** One venue's shell, in room-local meters. */
export type ShellSpec = {
  /** The whole shell including walls: x across the frontage, z0 the back
   * wall's outer face, z1 the street facade's plane. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
  /** Side and back wall thickness. */
  wall: number;
  /** Front wall thickness: the facade plane to the inner face. */
  front: number;
  /** Floor to ceiling, inside. */
  height: number;
  /** The middle of the doorway at the front wall's inner face. */
  entrance: Vec2;
  /** The door's clear opening. */
  door: { width: number; height: number };
  /** The storefront glass on the front wall. */
  windows: readonly ShellWindow[];
  /** The walkable floor. */
  walk: readonly Vec2[];
  /** Furniture the walker goes around. */
  blockers: readonly (readonly Vec2[])[];
  /** How far the threshold strip reaches in past the front wall's inner
   * face, to meet a walk floor that stops short of it (default 0.2 m). */
  thresholdIn?: number;
  /** Furnished proxy boxes, local [x0, z0, x1, z1, height], so the room
   * reads as a shop from the sidewalk before its contents stream in. */
  props: readonly (readonly [number, number, number, number, number])[];
};

/** The food shops' glass: sill and top heights (m), and the shared door's clear size. */
const SILL = 0.55;
const GLASS_TOP = 3.15;
const DOOR = { width: 1.8, height: 2.7 } as const;

/** The shared food room plan (real/RealFoodRoom.tsx): an 8 x 6 m floor in
 * front of the counter, inner walls at x = +-4.1 and z = -2.1, under a
 * ceiling of `height` (each rebuilt room sets its own). The glass and the
 * door stop short of the ceiling. */
function standard(
  height: number,
  blockers: ShellSpec["blockers"] = [],
): ShellSpec {
  return {
    bounds: { x0: -4.3, x1: 4.3, z0: -2.3, z1: 5.7 },
    wall: 0.2,
    front: 0.3,
    height,
    entrance: [0, 5.4],
    door: { width: DOOR.width, height: Math.min(DOOR.height, height - 0.35) },
    windows: [-1, 1].map((side) => ({
      x0: side < 0 ? -3.9 : 1.3,
      x1: side < 0 ? -1.3 : 3.9,
      sill: SILL,
      top: Math.min(GLASS_TOP, height - 0.2),
    })),
    walk: INTERIOR_FLOOR,
    // the walk floor's back edge is the counter's front, so it needs no
    // blocker of its own; a venue's own solids (the bakery's window display) come in
    blockers,
    props: [[-3, -1.15, 3, -0.55, 1.1]],
  };
}

/** Kamayan Hall's room-local floor bounds (x0/z0/x1/z1, m). */
const K = KAMAYAN.FLOOR_BOUNDS;
/** Lechon and Kamayan Hall: 14 x 11.6 m, walls 0.2 m outside its floor. The
 * videoke screen hangs on the front wall east of the door, so the east
 * window stops short of it. */
const KAMAYAN_SHELL: ShellSpec = {
  bounds: { x0: K.x0 - 0.2, x1: K.x1 + 0.2, z0: K.z0 - 0.2, z1: K.z1 + 0.3 },
  wall: 0.2,
  front: 0.3,
  height: 3.6,
  entrance: [0, K.z1],
  door: DOOR,
  windows: [
    { x0: -6.4, x1: -1.3, sill: SILL, top: GLASS_TOP },
    { x0: 1.3, x1: 3.9, sill: SILL, top: GLASS_TOP },
  ],
  walk: KAMAYAN.FLOOR,
  blockers: KAMAYAN.BLOCKERS,
  props: [
    [
      KAMAYAN.TABLE.x0,
      KAMAYAN.TABLE.z - KAMAYAN.TABLE.half,
      KAMAYAN.TABLE.x1,
      KAMAYAN.TABLE.z + KAMAYAN.TABLE.half,
      0.72,
    ],
    [
      KAMAYAN.CARVING.x0,
      KAMAYAN.CARVING.z0,
      KAMAYAN.CARVING.x1,
      KAMAYAN.CARVING.z1,
      1.0,
    ],
  ],
};

/**
 * A club, karaoke bar, alley or shop (#670, #671): its room's walls stand
 * `outer` from the middle on either side and `back` behind, its open front
 * (where the standalone camera looks in) at `front`. In the city that front becomes a
 * 0.3 m wall with a 2 m door at `door` and no glass: a club shows a lit
 * doorway, not a window. The walk floor and furniture are the room's own.
 */
function club(o: {
  outer: number;
  back: number;
  front: number;
  height: number;
  /** Side and back wall thickness (default 0.2 m). */
  wall?: number;
  door?: number;
  walk: readonly Vec2[];
  blockers?: readonly (readonly Vec2[])[];
}): ShellSpec {
  const zs = o.walk.map(([, z]) => z);
  const walkFront = Math.max(...zs);
  return {
    bounds: { x0: -o.outer, x1: o.outer, z0: o.back, z1: o.front + 0.3 },
    wall: o.wall ?? 0.2,
    front: 0.3,
    height: o.height,
    entrance: [o.door ?? 0, o.front],
    door: { width: 2, height: Math.min(2.8, o.height - 0.4) },
    windows: [],
    walk: o.walk,
    blockers: o.blockers ?? [],
    thresholdIn: o.front - walkFront + 0.2,
    props: [],
  };
}

/** The venues inside bigger buildings, as their rooms are built (their
 * walls, `HEIGHT` and floors in src/client/rooms/ and src/game/). The
 * Violet Hour waits: its 12 m room does not fit its 8 m lot (the spec's
 * reauthored interior, #670). */
const CLUB_SHELLS: Partial<Record<RoomId, ShellSpec>> = {
  "boxing-gym": {
    bounds: { x0: -7, x1: 7, z0: -6, z1: 6 },
    wall: 0.3,
    front: 0.3,
    height: 4.6,
    entrance: [0, 5.7],
    door: { width: 2, height: 2.8 },
    windows: [
      { x0: -5.5, x1: -1.5, sill: 0.65, top: 3.4 },
      { x0: 1.5, x1: 5.5, sill: 0.65, top: 3.4 },
    ],
    walk: BOXING.BOXING_FLOOR,
    blockers: BOXING.BOXING_BLOCKERS,
    props: [
      [-3.4, -3.4, 3.4, 3.4, 0.12],
      [-6.3, -4.7, -4.8, 3.4, 1.4],
      [4.8, -4.7, 6.3, 3.4, 1.4],
    ],
  },
  // velvet/layout.ts: walls at x = +-6 and z = -6, 0.2 thick; front z = 6
  "velvet-room": club({
    outer: 6.2,
    back: -6.2,
    front: 6,
    height: 3.5,
    walk: VELVET_ROOM_FLOOR,
  }),
  // pulse/layout.ts: slabs centered on x = +-6.6 and z = -7; 14.2 m sides
  pulse: club({
    outer: 6.7,
    back: -7.1,
    front: 7.1,
    height: 5,
    walk: PULSE_FLOOR,
  }),
  // lanoche/build.ts: inner faces x = +-6.3, z = -6.2; 13 m sides
  "la-noche": club({
    outer: 6.5,
    back: -6.4,
    front: 6.5,
    height: 4.4,
    walk: LA_NOCHE.FLOOR,
    blockers: LA_NOCHE.BLOCKERS,
  }),
  // karaoke/build.ts: inner faces x = +-5.8, z = -6; ceiling to z = 5.85
  karaoke: club({
    outer: 6,
    back: -6.2,
    front: 5.85,
    height: 4.4,
    walk: KARAOKE.FLOOR,
    blockers: KARAOKE.BLOCKERS,
  }),
  // bowling/build.ts: walls at x = +-6, from the pits (z = -18.6) to the
  // front at z = 10.4; its door is off center, by the shoe counter
  bowling: club({
    outer: 6.3,
    back: -18.8,
    front: 10.4,
    height: 4.2,
    door: BOWLING.EXIT[0],
    walk: BOWLING.FLOOR,
    blockers: BOWLING.BLOCKERS,
  }),
  // Warehouse.tsx: 0.3 m walls centered on x = +-7.6 and z = -7.2;
  // ceiling to z = 6.75
  warehouse: club({
    outer: 7.75,
    back: -7.35,
    front: 6.75,
    height: 6,
    walk: WAREHOUSE.FLOOR,
    blockers: WAREHOUSE.BLOCKERS,
  }),
  // The Arts District and street-front shops (#671), as their rooms build
  // them; their doors are at x = 0. salon/build.ts: 0.3 m walls, H 3
  salon: club({
    outer: 6.3,
    back: -5.3,
    front: 5,
    height: 3,
    wall: 0.3,
    walk: SALON_FLOOR,
    blockers: SALON_BLOCKERS,
  }),
  // pottery/shop.ts: 0.15 m walls centered on x = +-6 and z = -5, H 3.4
  pottery: club({
    outer: 6.075,
    back: -5.15,
    front: 5,
    height: 3.4,
    wall: 0.15,
    walk: POTTERY_FLOOR,
    blockers: POTTERY_BLOCKERS,
  }),
  // Gallery.tsx: 0.3 m walls, H 5
  gallery: club({
    outer: 9.3,
    back: -7.3,
    front: 6,
    height: 5,
    wall: 0.3,
    walk: GALLERY.FLOOR,
    blockers: GALLERY.BLOCKERS,
  }),
  // bookshop/build.ts: 0.3 m walls, H 3.4
  bookshop: club({
    outer: 8.3,
    back: -7.3,
    front: 6,
    height: 3.4,
    wall: 0.3,
    walk: BOOKS.FLOOR,
    blockers: BOOKS.BLOCKERS,
  }),
  // dealership/build.ts: 0.3 m walls, H 5; its lot is widened to 26 m
  dealership: club({
    outer: 12.3,
    back: -9.3,
    front: 8,
    height: 5,
    wall: 0.3,
    walk: MOTORS.FLOOR,
    blockers: MOTORS.BLOCKERS,
  }),
  // The hall has no walls of its own (the tanks line the sides): these are
  // 0.2 m walls just outside its floor, under the 6 m tank lids
  aquarium: club({
    outer: 8.2,
    back: -7.2,
    front: 7,
    height: 6,
    walk: AQUARIUM_FLOOR,
    blockers: [POOL_BLOCKER],
  }),
  // museum/shop.ts: 0.2 m walls, ceiling 4.2
  museum: club({
    outer: 8.2,
    back: -6.2,
    front: 6,
    height: 4.2,
    walk: MUSEUM.FLOOR,
    blockers: MUSEUM.BLOCKERS,
  }),
};

/** The walk-in venues and their shells: the seven FOOD_ROOM_EXITS pilots
 * of #665, the clubs of #670 and the shops of #671. Rooms not listed keep their teleport door. */
export const WALK_IN_SHELLS: Partial<Record<RoomId, ShellSpec>> = {
  // ceilings as the rebuilt rooms set them (their `H`); Kamayan Hall's is
  // its own 3.8 m hall
  "filipino-joint": standard(2.7),
  "boba-matcha": standard(2.8),
  "ube-bakery": standard(2.7, UBE_BAKERY.BLOCKERS),
  "kamayan-hall": KAMAYAN_SHELL,
  "halo-halo-cafe": standard(2.8),
  "ramen-shop": standard(2.7),
  "sushi-bar": standard(3.0),
  ...CLUB_SHELLS,
};

/** A shell's frontage along the street and its depth into the block. */
export function shellSize(s: ShellSpec): { width: number; depth: number } {
  return {
    width: s.bounds.x1 - s.bounds.x0,
    depth: s.bounds.z1 - s.bounds.z0,
  };
}

/** Index slice belonging to one venue inside the merged furnishing-proxy mesh. */
export type ProxyIndexRange = {
  venue: RoomId;
  start: number;
  count: number;
};

/** Writes the indices of every venue not in `mounted` into `out` and returns
 * the active index count. Reuses `out` with no allocations. */
export function compactProxyIndices(
  out: Uint16Array | Uint32Array,
  full: ArrayLike<number>,
  ranges: readonly ProxyIndexRange[],
  mounted: readonly RoomId[],
): number {
  if (mounted.length === 0) {
    for (let i = 0; i < full.length; i++) out[i] = full[i] ?? 0;
    return full.length;
  }
  let cursor = 0;
  for (const r of ranges) {
    if (mounted.includes(r.venue)) continue;
    for (let i = 0; i < r.count; i++) {
      out[cursor++] = full[r.start + i] ?? 0;
    }
  }
  return cursor;
}
