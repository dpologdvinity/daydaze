// The Coconut Grove, Beachside's tiki bar: a bamboo bar under a thatched
// roof, torches, glass-float lamps, surfboards on the walls, rattan
// lounges round a fire bowl and the open back looking out at the sunset
// over the water. One layout, shared by the room's floor and blockers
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
export const BOUNDS = { x0: -9, x1: 9, z0: -7, z1: 7 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 5.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 6.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const TIKI_DOOR = {
  position: [16, 244.5] as const,
  landing: [16, 247.6] as const,
};

/** The bamboo bar under its thatch, and its stools' line. */
export const BAR = { x0: -5, x1: 3, z0: -3.6, z1: -2.8 } as const;
/** Stools sit at z = STOOL_Z, one per x in STOOL_XS. */
export const STOOL_Z = -2.1;
export const STOOL_XS: readonly number[] = [-4.2, -2.8, -1.4, 0, 1.4, 2.4];
/** Where the bartender stands behind the bar. */
export const BARTENDER: Vec2 = [-1, -4.4];
/** The fire bowl's center (a 1.2 m square blocker). */
export const FIRE: Vec2 = [6, 2.2];
/** Rattan lounges facing each other across the fire bowl, east side; `yaw` is
 * radians about the vertical axis (0 faces south, PI faces north). */
export const LOUNGES: readonly { at: Vec2; yaw: number }[] = [
  { at: [6, 0.4], yaw: 0 },
  { at: [6, 4], yaw: Math.PI },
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
  // the bar, and the back counter the bartender works from
  box(BAR.x0, BAR.z0, BAR.x1, BAR.z1),
  box(BAR.x0, -5.4, BAR.x1, -4.9),
  box(FIRE[0] - 0.6, FIRE[1] - 0.6, FIRE[0] + 0.6, FIRE[1] + 0.6),
  // each lounge's seat edge sits just in front of its sitters, so they walk
  // up to it from the fire side
  ...LOUNGES.map(({ at: [x, z], yaw }) =>
    yaw === 0
      ? box(x - 1.1, z - 0.5, x + 1.1, z + 0.12)
      : box(x - 1.1, z - 0.12, x + 1.1, z + 0.5),
  ),
];

/**
 * The grog list on the bamboo frame: rum cocktails at the adult tier, fruit coolers at 13+ (alcohol menus exist only at the adult tier, core/age.ts).
 */
export function menuBoard(tier: ContentTier): {
  title: string;
  lines: readonly string[];
} {
  return byTier(
    {
      title: "the grog list",
      lines: [
        "Mai Tai ........ 14",
        "Zombie ......... 16",
        "Painkiller ..... 14",
        "Navy Grog ...... 15",
        "Jungle Bird ..... 15",
      ],
    },
    {
      title: "the cooler list",
      lines: [
        "Pineapple Cooler 8",
        "Jungle Fruit Fizz 8",
        "Passion Fruit Pop 8",
        "Ginger Lime Soda  8",
        "Coconut Water ... 7",
      ],
    },
    tier,
  );
}
