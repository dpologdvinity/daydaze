// Player 2: an arcade bar in the Arts District, in the warehouse on Gallery
// Row's south side. Cabinets down the back wall (five of them play the
// minigames), pinball along the left, the bar on the right and an air
// hockey table on the floor. One layout, shared by the room's floor and
// blockers (rooms.ts), its seats, hotspots and the client's scene.
import { ROOM_MACHINES, machineBox } from "../../economy/vending.ts";
import type { Vec2 } from "../../core/walk.ts";
import { byTier, type ContentTier } from "../../core/age.ts";

/** The walkable floor: the cabinets' fronts at the back, the door at the front. */
export const FLOOR_BOUNDS = { x0: -6, x1: 5.6, z0: -4.4, z1: 5.6 } as const;

/** Cabinets along the back wall, their screens facing the room: all at
 * z = CABINET_Z, eight of them 1.4 m apart starting at x = -4.9. */
export const CABINET_Z = -5.2;
export const CABINET_XS: readonly number[] = Array.from(
  { length: 8 },
  (_, i) => -4.9 + i * 1.4,
);
/** The cabinets that play a minigame, by index into CABINET_XS. */
export const PLAYABLE = {
  gemGlam: 1,
  bassline: 3,
  midway: 5,
  trivia: 6,
  starSiege: 7,
} as const;
/** Where you stand to play cabinet `i` (an index into CABINET_XS). */
export const playSpot = (i: number): Vec2 => [CABINET_XS[i], -3.8];

/** The bar along the right wall; its front at x = BAR.front. */
export const BAR = { front: 5.2, back: 5.65, z0: -2, z1: 4 } as const;
/** Kit stands in the aisle between the counter and the east wall (inner face x 6.1). */
export const BARTENDER_X = 5.875;
/** Bar stools: all at x = STOOL_X, one per z in STOOL_ZS. */
export const STOOL_X = 4.75;
export const STOOL_ZS: readonly number[] = [-1, 0.4, 1.8, 3.2];
/** Past the bar's end, where Last Call is played. */
export const LAST_CALL_SPOT: Vec2 = [4.3, -2.7];

/** Pinball machines down the left wall. */
export const PINBALL = { x0: -6, x1: -5, z0: -2.2, z1: 3.2 } as const;
/** The air hockey table, on the floor left of center. */
/** The air hockey table's center (its blocker is 1 m by 2 m). */
export const HOCKEY: Vec2 = [-2.6, 1.4];

/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.2];
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.2];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const ARCADE_DOOR = {
  position: [-132, -245.5] as const,
  landing: [-132, -249.5] as const,
};

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  FLOOR_BOUNDS.x0,
  FLOOR_BOUNDS.z0,
  FLOOR_BOUNDS.x1,
  FLOOR_BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(BAR.front, BAR.z0, BAR.back, BAR.z1),
  box(PINBALL.x0, PINBALL.z0, PINBALL.x1, PINBALL.z1),
  box(HOCKEY[0] - 0.5, HOCKEY[1] - 1, HOCKEY[0] + 0.5, HOCKEY[1] + 1),
  ...ROOM_MACHINES["arcade-bar"].map(machineBox),
];

/**
 * The chalkboard over the bar: beer on tap at the adult tier, fountain soda
 * at 13+ (alcohol menus exist only at the adult tier, core/age.ts).
 */
export function tapBoard(tier: ContentTier): {
  title: string;
  lines: readonly string[];
} {
  return byTier(
    {
      title: "on tap",
      lines: [
        "Pale Ale ...... 7",
        "Hazy IPA ...... 8",
        "Lager ......... 6",
        "Cider ......... 7",
        "Stout ......... 8",
      ],
    },
    {
      title: "on tap",
      lines: [
        "Root Beer ..... 4",
        "Ginger Soda ... 4",
        "Cola .......... 3",
        "Limeade ....... 4",
        "Cold Brew ..... 5",
      ],
    },
    tier,
  );
}
