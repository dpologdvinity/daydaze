// The Skylark: a rooftop bar 30 m above Nightlife Row, up the elevator in the
// tower at the east end of the Back Room's block. One layout, shared by the
// room's floor and blockers (rooms.ts), its seats and the client's scene.
import type { Vec2 } from "../../core/walk.ts";
import { byTier, type ContentTier } from "../../core/age.ts";

/** The walkable deck: from the bar's front to the south rail. */
export const DECK = { x0: -7.6, x1: 7.6, z0: -4, z1: 6.9 } as const;

/** The bar counter along the back, its front at z = `front`. */
export const BAR = { x0: -4.8, x1: 1.6, front: -4.4, back: -5.2 } as const;

/** Stools along the bar's front, at these x positions. */
export const STOOL_XS: readonly number[] = [-4.1, -3.1, -2.1, -1.1, -0.1, 0.9];
/** Stools sit at z = STOOL_Z. */
export const STOOL_Z = -3.85;

/** The lounge: a long sofa against the west rail, facing across the deck
 * (+x), with a fire pit at its north end. Nothing stands in front of it, so
 * a straight walk from the elevator reaches every cushion. */
export const SOFA: { at: Vec2; cushions: readonly Vec2[] } = {
  at: [-7.0, 1.5],
  cushions: [
    [-6.85, 0.5],
    [-6.85, 1.5],
    [-6.85, 2.5],
  ],
};
/** The fire pit's center (a 1 m square blocker). */
export const FIRE: Vec2 = [-6.6, -1.2];

/** Two cream loveseats round the fire pit, turned (yaw about y, front +z) to face
 * it; each is a 0.9 m square standing clear of the pit and the sofa. */
export const LOUNGE_CHAIRS: readonly { at: Vec2; yaw: number }[] = [
  { at: [-5.35, -1.2], yaw: -Math.PI / 2 },
  { at: [-6.6, -2.75], yaw: 0 },
];

/** Standing tables on the east side, where regulars lean. */
export const HIGH_TABLES: readonly Vec2[] = [
  [4.6, 2.8],
  [6.4, 0.6],
];

/** The DJ booth in the north-east corner, facing the deck. */
export const DJ_BOOTH = { x0: 4.3, x1: 6.5, z0: -4, z1: -2.7 } as const;

/** The elevator: a kiosk in the deck's south-west corner (x from KIOSK.x0 to
 * KIOSK.x1), its doors facing north, and where you step out of them. */
export const KIOSK = { x0: -8.2, x1: -4.8, front: 5.9 } as const;
export const LIFT: { door: Vec2; spawn: Vec2 } = {
  door: [-6.5, 5.5],
  spawn: [-5.6, 4.6],
};

/** Where the tower's street door stands on Nightlife Row, and its exit lands. */
export const SKYLARK_DOOR = {
  position: [172, -12.5] as const,
  landing: [172, -9] as const,
};

// Meshy decor and where it stands. Each model is fitted by `Prop` to its
// `width` (meters) and the footprints below are the model's own outline scaled
// by the same factor, so the blockers cannot drift from the model.

/** The feather bar: a D-shaped counter faced in copper feathers, flat side to
 * the north rail and its curve bulging out onto the deck, east of the wooden
 * bar. `at` is the center of its 4.5 x 2.66 m footprint (model meters). */
export const FEATHER_BAR: {
  at: Vec2;
  width: number;
  depth: number;
  height: number;
} = {
  at: [3.7, -4.86],
  width: 3,
  depth: 1.775,
  height: 1,
};
/** Scale from model meters to the fitted size (the model is 4.5 m wide). */
const FEATHER_SCALE = FEATHER_BAR.width / 4.5;
/** The model's footprint hull in model meters (x right, z toward the deck). */
const FEATHER_HULL: readonly Vec2[] = [
  [-2.01, -1.3],
  [2.01, -1.3],
  [2.13, -1.14],
  [2.24, -0.5],
  [2.1, 0.03],
  [1.79, 0.54],
  [1.23, 1.0],
  [0.55, 1.27],
  [0, 1.33],
  [-0.54, 1.27],
  [-1.15, 1.05],
  [-1.78, 0.55],
  [-2.1, 0.04],
  [-2.24, -0.49],
  [-2.13, -1.15],
];
/** The feather bar's footprint in room-local meters: the hull scaled and
 * moved to `FEATHER_BAR.at`; it is a blocker. */
export const FEATHER_FOOTPRINT: readonly Vec2[] = FEATHER_HULL.map(([x, z]) => [
  FEATHER_BAR.at[0] + x * FEATHER_SCALE,
  FEATHER_BAR.at[1] + z * FEATHER_SCALE,
]);

/** The star pergola over the terrace seating: three columns under a copper
 * canopy, at natural size (2.57 x 2.11 x 3 m) around the picnic table. */
export const PERGOLA: { at: Vec2; height: number } = {
  at: [2.6, 4.3],
  height: 3,
};
/** Its column centers, relative to `PERGOLA.at`, from the model's base. */
const PERGOLA_COLUMNS: readonly Vec2[] = [
  [-1.2, 0.5],
  [1.2, 0.5],
  [0, -0.93],
];
/** The columns in room-local meters; each blocks a 0.3 m square. */
export const PERGOLA_COLUMN_AT: readonly Vec2[] = PERGOLA_COLUMNS.map(
  ([x, z]) => [PERGOLA.at[0] + x, PERGOLA.at[1] + z],
);
/** The picnic table under the canopy, between the columns. */
export const PICNIC_AT: Vec2 = [PERGOLA.at[0], PERGOLA.at[1] + 0.15];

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
export const FLOOR: readonly Vec2[] = box(DECK.x0, DECK.z0, DECK.x1, DECK.z1);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  // the sofa (its seat front left clear by a body's width, so the cushions
  // can be walked up to) and its fire pit
  box(-7.6, -0.1, -6.75, 3.1),
  box(FIRE[0] - 0.5, FIRE[1] - 0.5, FIRE[0] + 0.5, FIRE[1] + 0.5),
  ...LOUNGE_CHAIRS.map(({ at: [x, z] }) =>
    box(x - 0.45, z - 0.45, x + 0.45, z + 0.45),
  ),
  ...HIGH_TABLES.map(([x, z]) => box(x - 0.35, z - 0.35, x + 0.35, z + 0.35)),
  box(DJ_BOOTH.x0, DJ_BOOTH.z0, DJ_BOOTH.x1, DJ_BOOTH.z1),
  // the elevator kiosk, reaching 0.3 m past the south rail
  box(KIOSK.x0, KIOSK.front, KIOSK.x1, DECK.z1 + 0.3),
  FEATHER_FOOTPRINT,
  ...PERGOLA_COLUMN_AT.map(([x, z]) =>
    box(x - 0.15, z - 0.15, x + 0.15, z + 0.15),
  ),
];

/**
 * The chalk menu on the A-frame: cocktails and draft beer at the adult tier, mocktails and sodas at 13+ (alcohol menus exist only at the adult tier, core/age.ts).
 */
export function menuBoard(tier: ContentTier): {
  title: string;
  lines: readonly string[];
} {
  return byTier(
    {
      title: "tonight",
      lines: [
        "Skyline Spritz ... 15",
        "Rooftop Old Fashioned 17",
        "Frozen Ros\u00e9 ...... 14",
        "Mezcal Mule ...... 16",
        "Draft beer ........ 8",
      ],
    },
    {
      title: "tonight",
      lines: [
        "Sunset Soda ...... 9",
        "Rooftop Cooler .... 9",
        "Frozen Berry ...... 8",
        "Ginger Lime Fizz . 8",
        "Cola ............. 4",
      ],
    },
    tier,
  );
}
