// The Midnight Horn, Uptown's jazz club on Park Avenue: a low stage for a
// four-piece band under a spotlight, candlelit two-top tables on the floor
// and a bar down the east wall. One layout, shared by the room's floor and
// blockers (rooms.ts), its seats and the client's scene.
import type { Vec2 } from "../../core/walk.ts";
import { byTier, type ContentTier } from "../../core/age.ts";

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The room's walkable extent in room-local meters (x east, z south). */
export const BOUNDS = { x0: -9, x1: 9, z0: -7, z1: 6 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const HORN_DOOR = {
  position: [402, -266.4] as const,
  landing: [402, -263] as const,
};

/** The stage along the back wall, raised `height` meters above the floor. */
export const STAGE = { x0: -5, x1: 5, z0: -7, z1: -4, height: 0.45 } as const;
/** Where the band plays: piano, upright bass, drums and the horn. */
export const BAND: readonly {
  at: Vec2;
  part: "piano" | "bass" | "drums" | "horn";
}[] = [
  { at: [-3.4, -5.6], part: "piano" },
  { at: [-1.2, -5.8], part: "bass" },
  { at: [1.2, -6.1], part: "drums" },
  { at: [3.3, -5.2], part: "horn" },
];

/** The brass wall sculpture (Meshy "Blue Note Brass") hung on the back wall
 * behind the band: 3 x 1.45 m, standing `depth` out from the wall with its
 * lower edge `bottom` above the floor, clear of the neon sign above it. It
 * hangs over the stage, so the stage blocker already keeps the floor clear. */
export const SCULPTURE = {
  x: 0,
  width: 3,
  depth: 0.375,
  height: 1.446,
  bottom: 0.8,
} as const;

/** Round two-top tables on the floor. */
export const TABLES: readonly Vec2[] = [
  [-6, -1.5],
  [-3, -1],
  [0, -1.6],
  [3, -1],
  [-4.6, 1.8],
  [-1.5, 2.2],
  [1.6, 2],
];
/** A table's radius in meters (its blocker is the bounding square). */
export const TABLE_R = 0.45;

/** The bar along the east wall, and its stools' line. */
export const BAR = { x0: 7.6, x1: 8.6, z0: -3.5, z1: 3.5 } as const;
/** Stools sit at x = STOOL_X, one per z in STOOL_ZS. */
export const STOOL_X = 7;
export const STOOL_ZS: readonly number[] = [-2.6, -1.3, 0, 1.3, 2.6];

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(STAGE.x0, STAGE.z0, STAGE.x1, STAGE.z1),
  box(BAR.x0, BAR.z0, BAR.x1, BAR.z1),
  ...TABLES.map(([x, z]) =>
    box(x - TABLE_R, z - TABLE_R, x + TABLE_R, z + TABLE_R),
  ),
];

/**
 * The set-times board on the west wall. Its last line is the drink minimum at
 * the adult tier; at 13+ it points at the tea and soda bar instead (drink
 * minimums imply alcohol, which exists only at the adult tier, core/age.ts).
 */
export function setsBoard(tier: ContentTier): {
  title: string;
  lines: readonly string[];
} {
  return {
    title: "tonight",
    lines: [
      "8:00  trio set",
      "9:30  the Horn quartet",
      "11:00 late jam",
      "cover $10",
      byTier("2 drink min.", "tea & soda bar", tier),
    ],
  };
}
