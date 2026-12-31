// La Noche: a Latin night club on Nightlife Row's west street, beside the
// Velvet Room. A band stage at the back, a tiled dance floor, the bar on
// the right and tables on the left. One layout, shared by the room's floor
// and blockers (rooms.ts), its seats and the client's scene.
import type { Vec2 } from "../../core/walk.ts";
import { byTier, type ContentTier } from "../../core/age.ts";

/** The walkable floor: the stage's front at the back, the door at the front. */
export const FLOOR_BOUNDS = { x0: -6, x1: 6, z0: -3.6, z1: 5.8 } as const;

/** The band's stage, raised across the back. */
export const STAGE = { x0: -4, x1: 4, z0: -6, z1: -3.8, height: 0.45 } as const;

/** The dance floor's center (room-local meters). */
export const DANCE: Vec2 = [-0.4, 0.4];

/** The bar along the right wall; its front at x = BAR.front. */
export const BAR = { front: 5.2, back: 5.75, z0: -2.6, z1: 2.6 } as const;
/** Yara stands between the counter and the back-bar cabinet (x 5.92..6.28). */
export const BARTENDER_X = 5.84;
/** Stools sit at x = STOOL_X, one per z in STOOL_ZS. */
export const STOOL_X = 4.75;
export const STOOL_ZS: readonly number[] = [-1.8, -0.6, 0.6, 1.8];

/** Round tables down the left wall, two chairs at each, facing the floor. */
export const TABLES: readonly Vec2[] = [
  [-5, -1.4],
  [-5, 1.6],
];
/** Two chairs per table, on its east side (toward the dance floor). */
export const TABLE_SEATS: readonly Vec2[] = TABLES.flatMap(([x, z]) =>
  [-0.75, 0.75].map((dz): Vec2 => [x + 0.75, z + dz]),
);

/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.4];
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.3];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const LA_NOCHE_DOOR = {
  position: [72.2, -40] as const,
  landing: [70, -40] as const,
};
/** The club's lot on the street in city coordinates (meters): its west face
 * is the front. */
export const LA_NOCHE_LOT = { x0: 74, x1: 98, z0: -64, z1: -18 } as const;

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

/**
 * The Meshy proscenium (Jade Marigold) standing on the stage's front edge:
 * its pivot is the middle of its base, on the stage deck. The model is 6 m
 * wide, 5.45 m tall and 1.3 m deep; scaled to sit well under the 4.4 m ceiling and below the neon sign.
 */
export const PROSCENIUM: { at: Vec2; scale: number } = {
  at: [0, -4.4],
  scale: 0.64,
};

/**
 * One plinth of the proscenium: an ellipse 1.88 m wide and 1.3 m deep in the
 * model, its middle 2.05 m out from the pivot. A 12-sided hull, mirrored for
 * the other side.
 */
function plinth(side: 1 | -1): Vec2[] {
  const { at, scale } = PROSCENIUM;
  return Array.from({ length: 12 }, (_, i): Vec2 => {
    const a = (i / 12) * 2 * Math.PI;
    return [
      at[0] + side * (2.05 + Math.cos(a) * 0.94) * scale,
      at[1] + Math.sin(a) * 0.65 * scale,
    ];
  });
}

/** The proscenium's two plinths, on the stage and out of the walkable floor. */
export const PLINTHS: readonly (readonly Vec2[])[] = [plinth(1), plinth(-1)];

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(BAR.front, BAR.z0, BAR.back, BAR.z1),
  ...PLINTHS,
  ...TABLES.map(([x, z]) => box(x - 0.4, z - 0.4, x + 0.4, z + 0.4)),
];

/**
 * The drink-specials board on the east wall: cocktails and beer at the adult
 * tier, sparkling and agua fresca drinks at 13+ (alcohol menus exist only at
 * the adult tier, core/age.ts).
 */
export function specialsBoard(tier: ContentTier): {
  title: string;
  lines: readonly string[];
} {
  return byTier(
    {
      title: "especiales",
      lines: [
        "Mojito ......... 12",
        "Passion Daiq. .. 13",
        "Paloma .......... 12",
        "Cuba Libre ..... 11",
        "Cerveza ........ 7",
      ],
    },
    {
      title: "especiales",
      lines: [
        "Mint Limeade ... 7",
        "Passion Fruit Pop 7",
        "Grapefruit Soda . 6",
        "Limonada ....... 5",
        "Horchata ....... 5",
      ],
    },
    tier,
  );
}
