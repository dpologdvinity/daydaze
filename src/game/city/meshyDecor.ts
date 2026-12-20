// Meshy decor placed in the city streets (the East District streets group,
// issues #901, #908 and #910): a patchwork canopy and a pointed awning on
// Little Manila's food street, then the night market's moon gate and a lantern
// finial on a Chinatown roof. Each piece is a registered Meshy model (see
// meshyModels.ts), fitted by one uniform scale from its native size, standing
// at a pose in city meters. A piece that walkers can touch lists its solid
// footprint beside it, so the model and its blockers cannot drift apart;
// layout.ts folds them into the walk rules. Pure data and math (no React or
// three.js); src/client/city/MeshyDecor.tsx draws the pieces near the player.
import type { MeshyProp } from "../meshyModels.ts";
import type { Vec2 } from "../walk.ts";

/** The models drawn here, and each one's native bounding box in meters
 * (width, height, depth: `qa_glb.mjs` on the shipped file). Its front is +z. */
const NATIVE = {
  "little-manila-tagpi-market-canopy": [3, 1.219, 0.542],
  "little-manila-sari-sari-corner-awning": [3.4, 1.312, 1.669],
  "east-district-jade-tile-moon-gate": [4.48, 3.19, 0.638],
  "east-district-celestial-lantern-finial": [1.12, 4, 1.116],
  "copper-leaf-canopy": [5, 1.587, 1.84],
  "catalpa-roof-planter": [2.444, 3, 1.308],
  "starwell-grille": [2, 1.108, 0.165],
  "meteor-roof-pavilion": [5, 4.388, 4.985],
  "celestial-roof-stone-blockout": [1.687, 3, 0.567],
} as const satisfies Partial<
  Record<MeshyProp, readonly [number, number, number]>
>;
export type DecorModel = keyof typeof NATIVE;

/** One model standing in the city. */
export type DecorPiece = {
  id: string;
  model: DecorModel;
  /** Uniform scale from the native size. */
  scale: number;
  /** The middle of the piece's foot (its lowest point), city meters. */
  position: readonly [number, number, number];
  /** Turn about the vertical axis, radians: three.js `rotation.y` on the +z front. */
  yaw: number;
  /** Solid footprints in city meters; empty for a piece hung overhead. */
  blockers: readonly (readonly Vec2[])[];
  /** Self-light strength (0 to 1), for a piece the night street leaves dull. */
  glow?: number;
  /** Drawn only within this many meters of the player, per quality tier. */
  reach: { low: number; high: number };
};

/** The fitted box of `piece`: width along its front, height, depth out from the back. */
export function sizeOf(piece: DecorPiece): readonly [number, number, number] {
  const [w, h, d] = NATIVE[piece.model];
  return [w * piece.scale, h * piece.scale, d * piece.scale];
}

/** A gap between a facade and a piece's back so they never share a plane. */
const GAP = 0.01;

/**
 * The pose of a piece hung on a wall: its back `GAP` out from `wall` (a point
 * on the facade plane) along the outward unit `normal`, its foot `bottom`
 * meters up, its front turned to face along the normal.
 */
export function onWall(
  wall: Vec2,
  normal: Vec2,
  depth: number,
  bottom: number,
): Pick<DecorPiece, "position" | "yaw"> {
  const out = depth / 2 + GAP;
  return {
    position: [wall[0] + normal[0] * out, bottom, wall[1] + normal[1] * out],
    yaw: Math.atan2(normal[0], normal[1]),
  };
}

// Little Manila's food street (x -320) has its shops on the east side, fronts
// on the plane x = -310 facing -x (food/storefronts.ts). Hung from the
// carinderia and the Turo-Turo, the pieces stay above a walker's head over the
// 4 m sidewalk and clear of the shop names' boards (3.1 to 3.85 m up).
const FOOD_FRONT_X = -310;
const FOOD_FRONT_NORMAL: Vec2 = [-1, 0];

/** The canopy keeps its native 3 m, half the carinderia's 6 m bay. */
const CANOPY_SCALE = 1;
/** The awning's fitted size: 3 m wide over the Turo-Turo's south window (2.6 m, z 51.6 to 54.2). */
const AWNING_SCALE = 3 / 3.4;

const CANOPY: DecorPiece = (() => {
  const base = {
    id: "carinderia-tagpi-canopy",
    model: "little-manila-tagpi-market-canopy",
    scale: CANOPY_SCALE,
    blockers: [],
    reach: { low: 60, high: 140 },
  } as const;
  const [, , depth] = sizeOf({ ...base, position: [0, 0, 0], yaw: 0 });
  // over the carinderia's sign board, centered on its bay (z 55.1 to 61.1),
  // the foot on the cornice line above the board
  return {
    ...base,
    ...onWall([FOOD_FRONT_X, 58.1], FOOD_FRONT_NORMAL, depth, 4.15),
  };
})();

const AWNING: DecorPiece = (() => {
  const base = {
    id: "turo-turo-mango-awning",
    model: "little-manila-sari-sari-corner-awning",
    scale: AWNING_SCALE,
    blockers: [],
    reach: { low: 60, high: 140 },
  } as const;
  const [, height, depth] = sizeOf({ ...base, position: [0, 0, 0], yaw: 0 });
  // its wall edge meets the board's foot (3.1 m), so its front edge hangs at 3.1 - height
  return {
    ...base,
    ...onWall([FOOD_FRONT_X, 52.9], FOOD_FRONT_NORMAL, depth, 3.16 - height),
  };
})();

// The night market (nightMarket.ts) is a paved square off the west sidewalk of
// the Chinatown and Koreatown cross street (x 320). Its lane runs west between
// the two stall rows (open from z 47.6 to 58.4, middle z 53), and the lantern
// poles stand at its mouth (x 310.6, z 50 and 56).
const GATE_X = 308.8;
const LANE_MIDDLE_Z = 53;
/** The gate at 1.12 times its native size: 5 m across, 3.6 m tall, between the poles' strings. */
const GATE_SCALE = 1.12;
/** The front of the gate faces east, to the street; the opening runs along x. */
const GATE_YAW = Math.PI / 2;
/**
 * A pillar's footprint in the model's own meters, measured from slices of the
 * shipped GLB: the inner edge is the opening at its narrowest (0.70 m each
 * side of the axis, at the foot), the depth is the pedestal's (0.319 m each
 * side), and the outer edge sits a hand inside the 2.24 m reach of the
 * shoulders, so a body is stopped before it meets the tile.
 */
const PILLAR = { inner: 0.7, outer: 1.95, half: 0.319 } as const;

/** The footprint of a model-local rectangle (x across the front, z out of it) for a piece at `position` turned `yaw`. */
function footprint(
  position: readonly [number, number, number],
  yaw: number,
  scale: number,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
): Vec2[] {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  // three.js turns local (x, z) to (x cos + z sin, -x sin + z cos)
  return (
    [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ] as const
  ).map(([x, z]): Vec2 => [
    position[0] + (x * cos + z * sin) * scale,
    position[2] + (-x * sin + z * cos) * scale,
  ]);
}

const MOON_GATE: DecorPiece = (() => {
  const position = [GATE_X, 0, LANE_MIDDLE_Z] as const;
  return {
    id: "night-market-moon-gate",
    model: "east-district-jade-tile-moon-gate",
    scale: GATE_SCALE,
    position,
    yaw: GATE_YAW,
    // one pillar each side of the opening, kept with the model so they cannot drift apart
    blockers: [1, -1].map((side) =>
      footprint(position, GATE_YAW, GATE_SCALE, [
        Math.min(side * PILLAR.inner, side * PILLAR.outer),
        -PILLAR.half,
        Math.max(side * PILLAR.inner, side * PILLAR.outer),
        PILLAR.half,
      ]),
    ),
    // the tiles read at dusk by their own light, as the market's lanterns do
    glow: 0.2,
    reach: { low: 80, high: 160 },
  };
})();

// Chinatown's avenue, north side: the Jade Tea House (x 202 to 226, z -38 to
// -14, 22 m tall) is the first tower a walker meets from Nightlife Row. Its
// roof slab is 0.14 m under its height (realFacade.ts), and its air
// conditioner, dish and water tank stand 4 m or more from this spot.
const TEA_HOUSE = { x: 208.5, z: -16.2, height: 22 } as const;
/** The finial at 1.8 times its native size: 7.2 m tall, 2 m across, a landmark from down the avenue. */
const FINIAL_SCALE = 1.8;

const FINIAL: DecorPiece = {
  id: "jade-tea-house-finial",
  model: "east-district-celestial-lantern-finial",
  scale: FINIAL_SCALE,
  position: [TEA_HOUSE.x, TEA_HOUSE.height - 0.14, TEA_HOUSE.z],
  // its four faces match: any yaw reads the same from the avenue
  yaw: 0,
  blockers: [],
  // lit by its own baked lantern windows, and tall enough to show from far off
  reach: { low: 140, high: 320 },
};

// Skyline B (issues #924, #925 and #927): the Vesper Hotel's canopy and roof
// planters, City Trust's grille and the Skydeck's roof pavilion. All three are
// tower buildings (realFacade.ts): a 5.5 m ground floor, a roof slab 0.14 m
// under the height, and a mechanical crown 3.5 m tall over the middle 60% of
// the roof. Nothing here is solid: the canopy and grille hang over a walker's
// head and the rest stand on roofs.
const TOWER_SLAB = 0.14;
const TOWER_GROUND = 5.5;
const TOWER_CROWN = 3.5;
/** A facade piece is seen from the sidewalk and the street; a roof piece from down the avenue. */
const TOWER_FACADE_REACH = { low: 80, high: 160 } as const;
const TOWER_ROOF_REACH = { low: 140, high: 320 } as const;
/** The south and north faces' outward normals, and the yaw that turns a front to each. */
const FACES_SOUTH: Vec2 = [0, -1];
const FACES_NORTH: Vec2 = [0, 1];
const YAW_SOUTH = Math.PI;

// Vesper Hotel (x 18 to 46, z 48 to 96, 52 m), front on z 48 facing south.
// The copper-leaf canopy hangs over the middle of the street face, its glass
// drops 2.8 m up, clear of a walker's head, over the ground floor's glass.
// A planter stands at each front corner of the roof, in the 9.6 m of roof
// between the parapet and the mechanical crown.
const HOTEL = { x0: 18, x1: 46, z0: 48, height: 52 } as const;
const HOTEL_CANOPY: DecorPiece = (() => {
  const base = {
    id: "vesper-hotel-copper-leaf-canopy",
    model: "copper-leaf-canopy",
    scale: 1.1,
    blockers: [],
    reach: TOWER_FACADE_REACH,
  } as const;
  const [, , depth] = sizeOf({ ...base, position: [0, 0, 0], yaw: 0 });
  return {
    ...base,
    ...onWall([(HOTEL.x0 + HOTEL.x1) / 2, HOTEL.z0], FACES_SOUTH, depth, 2.8),
  };
})();
const HOTEL_PLANTERS: readonly DecorPiece[] = [HOTEL.x0 + 4, HOTEL.x1 - 4].map(
  (x, i) => ({
    id: `vesper-hotel-catalpa-planter-${i + 1}`,
    model: "catalpa-roof-planter",
    scale: 1.5,
    position: [x, HOTEL.height - TOWER_SLAB, HOTEL.z0 + 3.2],
    yaw: YAW_SOUTH,
    blockers: [],
    reach: TOWER_ROOF_REACH,
  }),
);

// City Trust (x -184 to -146, z -60 to -16, 58 m), front on z -16 facing north
// over Main Avenue, its door at x -165 (heist.ts). The starwell grille is
// fitted 8 m across over the door, on the first floor above the 5.5 m ground
// floor, clear of the heist's strobe at 4.2 m.
const TRUST = { x0: -184, x1: -146, z1: -16 } as const;
const TRUST_GRILLE: DecorPiece = (() => {
  const base = {
    id: "city-trust-starwell-grille",
    model: "starwell-grille",
    scale: 4,
    blockers: [],
    reach: TOWER_FACADE_REACH,
  } as const;
  const [, , depth] = sizeOf({ ...base, position: [0, 0, 0], yaw: 0 });
  return {
    ...base,
    ...onWall(
      [(TRUST.x0 + TRUST.x1) / 2, TRUST.z1],
      FACES_NORTH,
      depth,
      TOWER_GROUND + 0.3,
    ),
  };
})();

// Skydeck (x 18 to 46, z 104 to 132, 30 m), front on z 104 facing south. The
// roof's front margin is only 5.6 m, so the pavilion stands on top of the
// mechanical crown (x 23.6 to 40.4, z 109.6 to 126.4) like a roof terrace,
// toward its front edge, with an obsidian bloom at its front-left corner.
const DECK = { x0: 18, x1: 46, z0: 104, height: 30 } as const;
const DECK_TOP = DECK.height + TOWER_CROWN - TOWER_SLAB;
const DECK_PAVILION: DecorPiece = {
  id: "skydeck-meteor-roof-pavilion",
  model: "meteor-roof-pavilion",
  scale: 1.3,
  position: [(DECK.x0 + DECK.x1) / 2, DECK_TOP, DECK.z0 + 9.9],
  yaw: YAW_SOUTH,
  blockers: [],
  reach: TOWER_ROOF_REACH,
};
const DECK_STONE: DecorPiece = {
  id: "skydeck-celestial-roof-stone",
  model: "celestial-roof-stone-blockout",
  scale: 1.4,
  position: [DECK.x0 + 8, DECK_TOP, DECK.z0 + 8.6],
  yaw: YAW_SOUTH,
  blockers: [],
  reach: TOWER_ROOF_REACH,
};

/** Every piece of decor, drawn by MeshyDecor.tsx. */
export const DECOR: readonly DecorPiece[] = [
  CANOPY,
  AWNING,
  MOON_GATE,
  FINIAL,
  HOTEL_CANOPY,
  ...HOTEL_PLANTERS,
  TRUST_GRILLE,
  DECK_PAVILION,
  DECK_STONE,
];

/** Everything solid among the pieces, for layout.ts's walk rules. */
export const DECOR_BLOCKERS: readonly (readonly Vec2[])[] = DECOR.flatMap(
  (p) => p.blockers,
);
