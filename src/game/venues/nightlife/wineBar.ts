// Cellar 214 on Park Avenue: a wine bar in a vaulted brick cellar. A bar
// along the back with a wall of bottles in diamond racks, barrel tables
// with high stools, candles, and a sommelier who lets you pour a flight
// (winePour.ts). One layout, shared by the room's floor and blockers
// (rooms.ts), its seats and the client's scene.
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
export const BOUNDS = { x0: -8, x1: 8, z0: -6, z1: 6 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const WINE_DOOR = {
  position: [214, -244.6] as const,
  landing: [214, -248.6] as const,
};

/** The bar along the back, its stools and the sommelier behind it. */
export const BAR = { x0: -5, x1: 3.5, z0: -4.6, z1: -3.8 } as const;
/** Stools sit at z = STOOL_Z, one per x in STOOL_XS. */
export const STOOL_Z = -3.1;
export const STOOL_XS: readonly number[] = [-4.2, -2.8, -1.4, 0, 1.4, 2.8];
/** Where the sommelier stands behind the bar. */
export const SOMMELIER: Vec2 = [-0.6, -5.3];
/** Barrel tables on the east side, two high stools each. */
export const BARRELS: readonly Vec2[] = [
  [5.4, -1.4],
  [5.4, 2],
];

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(BAR.x0, BAR.z0, BAR.x1, BAR.z1),
  // the bottle wall behind the sommelier
  box(BAR.x0, -6, BAR.x1, -5.6),
  ...BARRELS.map(([x, z]) => box(x - 0.45, z - 0.45, x + 0.45, z + 0.45)),
];

/**
 * The by-the-glass chalkboard: wines and sherry at the adult tier, juices and
 * sparkling drinks at 13+ (alcohol menus exist only at the adult tier,
 * core/age.ts; the juice flight in cellar/PourPanel.tsx is the same swap).
 */
export function glassBoard(tier: ContentTier): {
  title: string;
  lines: readonly string[];
} {
  return byTier(
    {
      title: "by the glass",
      lines: [
        "Pinot Gris ...... 14",
        "Grenache ........ 15",
        "Cab. Franc ..... 16",
        "Orange wine .... 15",
        "Sparkling ....... 13",
        "Sherry (2oz) .... 9",
      ],
    },
    {
      title: "by the glass",
      lines: [
        "White Grape ..... 7",
        "Red Grape ....... 7",
        "Black Currant ... 8",
        "Blood Orange .... 7",
        "Sparkling Juice . 8",
        "Cold Brew (2oz) . 4",
      ],
    },
    tier,
  );
}
