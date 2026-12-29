// The Back Room, Nightlife Row's speakeasy: behind an unmarked door, a
// low-lit cocktail bar of leather booths, a long bar with a mirrored back
// wall, a piano in the corner and a bartender who knows her bitters. One
// layout, shared by the room's floor and blockers (rooms.ts), its seats and
// the client's scene.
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
export const BACK_ROOM_DOOR = {
  position: [151, -12.5] as const,
  landing: [151, -9] as const,
};

/** The bar along the back wall, and its stools' line. */
export const BAR = { x0: -5, x1: 3, z0: -5.2, z1: -4.4 } as const;
/** Stools sit at z = STOOL_Z, one per x in STOOL_XS. */
export const STOOL_Z = -3.7;
export const STOOL_XS: readonly number[] = [-4.2, -2.8, -1.4, 0, 1.4, 2.6];
/** Where the bartender stands behind the bar (room-local meters). */
export const BARTENDER: Vec2 = [-1, -5.6];
/** Two leather booths down the east wall, each round a table (center in
 * room-local meters; the booth blocker spans x -0.6 to +1.6 from it). */
export const BOOTHS: readonly { table: Vec2 }[] = [
  { table: [6.4, -2.4] },
  { table: [6.4, 1.6] },
];
/** The piano in the west corner. */
export const PIANO = { x0: -7.8, x1: -6.2, z0: -1, z1: 1.2 } as const;

/** The sunburst fireplace (Meshy "Cinder Rose") against the south wall in the
 * west lounge, its front toward the room. The surround is 2.4 m wide and
 * `depth` deep at the floor, 1.87 m tall, and stands clear of the bookcase
 * door to its east and the armchair, which turns to face the hearth. */
export const FIREPLACE = {
  x: -6.3,
  width: 2.4,
  depth: 0.611,
  height: 1.868,
} as const;
/** The lounge armchair and the way it faces (the hearth, south-south-west). */
/** `yaw` is radians about the vertical axis. */
export const ARMCHAIR: { at: Vec2; yaw: number } = {
  at: [-5.6, 3.6],
  yaw: -0.3,
};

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
  box(PIANO.x0, PIANO.z0, PIANO.x1, PIANO.z1),
  box(
    FIREPLACE.x - FIREPLACE.width / 2,
    BOUNDS.z1 - FIREPLACE.depth,
    FIREPLACE.x + FIREPLACE.width / 2,
    BOUNDS.z1,
  ),
  ...BOOTHS.map(({ table: [x, z] }) => box(x - 0.6, z - 0.5, x + 1.6, z + 0.5)),
];

/**
 * The framed list on the west wall: cocktails at the adult tier, mocktails
 * at 13+ (alcohol menus exist only at the adult tier, core/age.ts).
 */
export function menuBoard(tier: ContentTier): {
  title: string;
  lines: readonly string[];
} {
  return byTier(
    {
      title: "the list",
      lines: [
        "Old Cartographer 15",
        "Smoke & Honey 16",
        "Rye Sour 14",
        "Bitter Orange 15",
        "House Martini 16",
      ],
    },
    {
      title: "the list",
      lines: [
        "Cartographer Fizz 9",
        "Smoke & Honey Tea 9",
        "Lemon Sour 8",
        "Bitter Orange Soda 8",
        "House Spritz 9",
      ],
    },
    tier,
  );
}
