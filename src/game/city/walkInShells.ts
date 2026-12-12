// The room-local shells of the walk-in venues (docs/specs/2026-12-04-walk-in-
// interiors-design.md): each venue's floor, walls, front openings and ceiling
// in its own room coordinates, where +z points out through the front door to
// the street and x runs across the frontage. One local meter is one city
// meter. These are the existing rooms' plans (food/interiors.ts and
// kamayanHall.ts), so the city shell and the standalone room agree.
// Pure data with no city imports: food/storefronts.ts sizes its bays from
// these, and city/walkIns.ts places them.
import { INTERIOR_FLOOR } from "../food/interiors.ts";
import * as KAMAYAN from "../kamayanHall.ts";
import type { RoomId } from "../roomTypes.ts";
import type { Vec2 } from "../walk.ts";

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
  /** Furnished proxy boxes, local [x0, z0, x1, z1, height], so the room
   * reads as a shop from the sidewalk before its contents stream in. */
  props: readonly (readonly [number, number, number, number, number])[];
};

const SILL = 0.55;
const GLASS_TOP = 3.15;
const DOOR = { width: 1.8, height: 2.7 } as const;

/** The shared food room (FoodRoom.tsx): an 8 x 6 m floor in front of the
 * counter, walls at x = +-4.2 and z = -2.2, 4 m high. */
const STANDARD: ShellSpec = {
  bounds: { x0: -4.3, x1: 4.3, z0: -2.3, z1: 5.7 },
  wall: 0.2,
  front: 0.3,
  height: 3.6,
  entrance: [0, 5.4],
  door: DOOR,
  windows: [
    { x0: -3.9, x1: -1.3, sill: SILL, top: GLASS_TOP },
    { x0: 1.3, x1: 3.9, sill: SILL, top: GLASS_TOP },
  ],
  walk: INTERIOR_FLOOR,
  // the walk floor's back edge is the counter's front, so it needs no blocker
  blockers: [],
  props: [[-3, -1.15, 3, -0.55, 1.1]],
};

const K = KAMAYAN.FLOOR_BOUNDS;
/** Lechon and Kamayan Hall: 14 x 11.6 m, walls 0.2 m outside its floor. The
 * videoke screen hangs on the front wall east of the door, so the east
 * window stops short of it. */
const KAMAYAN_SHELL: ShellSpec = {
  bounds: { x0: K.x0 - 0.2, x1: K.x1 + 0.2, z0: K.z0 - 0.2, z1: K.z1 + 0.3 },
  wall: 0.2,
  front: 0.3,
  height: 3.8,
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

/** The pilot venues (the seven FOOD_ROOM_EXITS destinations of #665) and
 * their shells. Rooms not listed keep their teleport door. */
export const WALK_IN_SHELLS: Partial<Record<RoomId, ShellSpec>> = {
  "filipino-joint": STANDARD,
  "boba-matcha": STANDARD,
  "ube-bakery": STANDARD,
  "kamayan-hall": KAMAYAN_SHELL,
  "halo-halo-cafe": STANDARD,
  "ramen-shop": STANDARD,
  "sushi-bar": STANDARD,
};

/** A shell's frontage along the street and its depth into the block. */
export function shellSize(s: ShellSpec): { width: number; depth: number } {
  return {
    width: s.bounds.x1 - s.bounds.x0,
    depth: s.bounds.z1 - s.bounds.z0,
  };
}
