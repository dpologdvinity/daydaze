// Meshy decor placed in the city streets (the East District streets group,
// issues #901, #908 and #910: a patchwork canopy and a pointed awning on
// Little Manila's food street, the night market's moon gate and a lantern
// finial on a Chinatown roof; and the skyline A group, issues #920 to #923:
// crowns, finials, a facade bay and a frieze on the Arcade Square, the Glass
// Tower, the Museo and the Exchange Block; and the skyline B group, issues
// #924 and #927: a canopy, roof planters and a roof pavilion on the Vesper
// Hotel and the Skydeck). Each piece is a registered Meshy model (see
// meshyModels.ts), fitted by one uniform scale from its native size, standing
// at a pose in city meters. A piece that walkers can touch lists its solid
// footprint beside it, so the model and its blockers cannot drift apart;
// layout.ts folds them into the walk rules. Pure data and math (no React or
// three.js); src/client/city/street/MeshyDecor.tsx draws the pieces near the player.
import type { MeshyProp } from "./meshyModels.ts";
import type { Vec2 } from "../../core/walk.ts";
import { PLAZA_Y } from "../events/littleManilaPlaza.ts";

/** The models drawn here, and each one's native bounding box in meters
 * (width, height, depth: `qa_glb.mjs` on the shipped file). Its front is +z. */
const NATIVE = {
  "city-trust-medallion": [2, 1.108, 0.167],
  "little-manila-tagpi-market-canopy": [3, 1.219, 0.542],
  "little-manila-sari-sari-corner-awning": [3.4, 1.312, 1.669],
  "little-manila-plaza-capiz-luminaire": [1.035, 2.8, 0.882],
  "little-manila-mango-leaf-bandstand": [6, 5.261, 5.996],
  "east-district-jade-tile-moon-gate": [4.48, 3.19, 0.638],
  "east-district-celestial-lantern-finial": [1.12, 4, 1.116],
  "botanical-finial": [2.31, 4, 0.638],
  "celestial-bay": [3.081, 6, 0.93],
  "orrery-crown": [6.714, 7.118, 4.436],
  "comet-spire": [3.208, 12.339, 2.287],
  "moon-glass-cupola": [8, 7.23, 7.505],
  "terrace-sundial": [5, 4.442, 5.004],
  "twilight-ziggurat": [8, 9.238, 6.421],
  "golden-hour-cornice": [3, 1.211, 0.237],
  "copper-leaf-canopy": [5, 1.587, 1.84],
  "catalpa-roof-planter": [2.444, 3, 1.308],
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

/** A gap (meters) between a facade and a piece's back so they never share a plane. */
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

// The skyline A buildings all front onto an east-west avenue from the south
// (their street faces are the z-min walls, facing -z), so every piece turns
// its +z front to -z. The roof slab of a building is 0.14 m under its height.
const SOUTH_YAW = Math.PI;
const SOUTH: Vec2 = [0, -1];
/** The roof slab's drop under a building's height (realFacade.ts). */
const SLAB = 0.14;
/** A piece visible as a skyline accent: from down the avenue on the high tier, a block away on low. */
const SKYLINE_REACH = { low: 140, high: 320 } as const;
/** A facade piece is seen from the sidewalk and the street. */
const FACADE_REACH = { low: 80, high: 160 } as const;

/** A roof piece: no solid footprint (nothing a walker can reach). */
const roofPiece = (
  id: string,
  model: DecorModel,
  scale: number,
  position: readonly [number, number, number],
): DecorPiece => ({
  id,
  model,
  scale,
  position,
  yaw: SOUTH_YAW,
  blockers: [],
  reach: SKYLINE_REACH,
});

// Arcade Square (x -46 to -14, z 48 to 84, 18 m): a botanical finial at each
// front corner of the parapet, and a celestial bay on the street face over
// the ground floor's sign band (its 5 m ground floor, then the second and
// third floors' windows). The roof's air conditioners stand at x -36 to -32
// (z 50 to 53) and its stair bulkhead at x -20 to -16 (z 68 to 71).
const ARCADE = { x0: -46, x1: -14, z0: 48, height: 18 } as const;
const ARCADE_FINIAL_SCALE = 1.5;
const ARCADE_FINIALS = [ARCADE.x0 + 2, ARCADE.x1 - 2].map((x, i) =>
  roofPiece(
    `arcade-square-finial-${i + 1}`,
    "botanical-finial",
    ARCADE_FINIAL_SCALE,
    [x, ARCADE.height - SLAB, ARCADE.z0 + 1.6],
  ),
);
const ARCADE_BAY: DecorPiece = (() => {
  const base = {
    id: "arcade-square-celestial-bay",
    model: "celestial-bay",
    scale: 1.15,
    blockers: [],
    reach: FACADE_REACH,
  } as const;
  const [, , depth] = sizeOf({ ...base, position: [0, 0, 0], yaw: 0 });
  return {
    ...base,
    ...onWall([(ARCADE.x0 + ARCADE.x1) / 2, ARCADE.z0], SOUTH, depth, 5.3),
  };
})();

// Glass Tower (x -184 to -146, z 14 to 52, 64 m): its mechanical crown is a
// box 3.5 m tall over the middle 60% of the roof (realFacade.ts), and the
// orrery crown stands on its top. The comet spire takes the lower tier, the
// roof slab beside the crown at its front corner.
const TOWER = { x0: -184, x1: -146, z0: 14, z1: 52, height: 64 } as const;
const CROWN_BOX_HEIGHT = 3.5;
const TOWER_ORRERY = roofPiece(
  "glass-tower-orrery-crown",
  "orrery-crown",
  1.2,
  [
    (TOWER.x0 + TOWER.x1) / 2,
    TOWER.height + CROWN_BOX_HEIGHT - SLAB,
    (TOWER.z0 + TOWER.z1) / 2,
  ],
);
const TOWER_SPIRE = roofPiece("glass-tower-comet-spire", "comet-spire", 1, [
  TOWER.x0 + 4.5,
  TOWER.height - SLAB,
  TOWER.z0 + 5,
]);

// Exchange Block (x -184 to -120, z 104 to 150, 28 m): a stepped ziggurat on
// the front of the roof, clear of the roof's water tank (x -147, z 114), air
// handler (x -127, z 131) and stair bulkhead (x -160, z 144), and a frieze on
// the street face centered over its cafe sign.
const EXCHANGE = { x0: -184, x1: -120, z0: 104, height: 28 } as const;
const EXCHANGE_ZIGGURAT = roofPiece(
  "exchange-block-twilight-ziggurat",
  "twilight-ziggurat",
  0.8,
  [
    (EXCHANGE.x0 + EXCHANGE.x1) / 2 - 12,
    EXCHANGE.height - SLAB,
    EXCHANGE.z0 + 6,
  ],
);
const EXCHANGE_FRIEZE: DecorPiece = (() => {
  const base = {
    id: "exchange-block-golden-hour-cornice",
    model: "golden-hour-cornice",
    scale: 3,
    blockers: [],
    reach: FACADE_REACH,
  } as const;
  const [, , depth] = sizeOf({ ...base, position: [0, 0, 0], yaw: 0 });
  return {
    ...base,
    ...onWall(
      [(EXCHANGE.x0 + EXCHANGE.x1) / 2, EXCHANGE.z0],
      SOUTH,
      depth,
      5.3,
    ),
  };
})();

// The Museo ng Little Manila (x -273 to -251, z 14 to 38, 18 m): the moon
// glass cupola on the front half of the roof, clear of its air conditioners
// (z 25 and 28), water tank (x -256, z 30) and stair bulkhead (z 34).
const MUSEO = { x0: -273, x1: -251, z0: 14, height: 18 } as const;
const MUSEO_CUPOLA = roofPiece(
  "museo-moon-glass-cupola",
  "moon-glass-cupola",
  0.9,
  [(MUSEO.x0 + MUSEO.x1) / 2, MUSEO.height - SLAB, MUSEO.z0 + 6.5],
);

// The terrace sundial stands in the 7 m passage between the Museo and the
// Halo-Halo building (x -251 to -243, open from the avenue's sidewalk at z 14
// down to the cross street at z 39), a short way in from the sidewalk so it
// shows from the avenue. Its base is a round dais 5 m across (measured from
// the shipped GLB: every vertex up to 0.89 m lies within 2.5 m of the axis,
// and the dial and gnomon above stay inside it), so the whole dais is solid,
// as a 16-sided polygon, and a body passes either side.
const SUNDIAL_DAIS_RADIUS = 2.5;
const SUNDIAL_SCALE = 0.6;
/** Sides of the polygon that stands for the round dais. */
const DAIS_SIDES = 16;

/** A regular DAIS_SIDES-gon of `radius` (model meters) about `position` (its
 * center, city meters), scaled like a piece; a circle needs no turning. */
function disc(
  position: readonly [number, number, number],
  scale: number,
  radius: number,
): Vec2[] {
  return Array.from({ length: DAIS_SIDES }, (_, i): Vec2 => {
    const a = (i / DAIS_SIDES) * Math.PI * 2;
    return [
      position[0] + Math.cos(a) * radius * scale,
      position[2] + Math.sin(a) * radius * scale,
    ];
  });
}

const MUSEO_SUNDIAL: DecorPiece = (() => {
  const position = [-247, 0, 20] as const;
  return {
    id: "museo-terrace-sundial",
    model: "terrace-sundial",
    scale: SUNDIAL_SCALE,
    position,
    yaw: SOUTH_YAW,
    blockers: [disc(position, SUNDIAL_SCALE, SUNDIAL_DAIS_RADIUS)],
    reach: FACADE_REACH,
  };
})();

// Skyline B (issues #924 and #927): the Vesper Hotel's canopy and roof
// planters and the Skydeck's roof pavilion. Both are tower buildings
// (realFacade.ts): a roof slab 0.14 m under the height, and a mechanical crown
// 3.5 m tall over the middle 60% of the roof. Nothing here is solid: the
// canopy hangs over a walker's head and the rest stand on roofs. Both front
// south like skyline A's buildings.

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
    reach: FACADE_REACH,
  } as const;
  const [, , depth] = sizeOf({ ...base, position: [0, 0, 0], yaw: 0 });
  return {
    ...base,
    ...onWall([(HOTEL.x0 + HOTEL.x1) / 2, HOTEL.z0], SOUTH, depth, 2.8),
  };
})();
const HOTEL_PLANTERS = [HOTEL.x0 + 4, HOTEL.x1 - 4].map((x, i) =>
  roofPiece(
    `vesper-hotel-catalpa-planter-${i + 1}`,
    "catalpa-roof-planter",
    1.5,
    [x, HOTEL.height - SLAB, HOTEL.z0 + 3.2],
  ),
);

// City Trust's round medallion sits above the door and heist strobe.
const TRUST_MEDALLION: DecorPiece = (() => {
  const base = {
    id: "city-trust-medallion",
    model: "city-trust-medallion",
    scale: 4,
    blockers: [],
    reach: FACADE_REACH,
  } as const;
  const [, , depth] = sizeOf({ ...base, position: [0, 0, 0], yaw: 0 });
  return { ...base, ...onWall([-165, -16], [0, 1], depth, 5.8) };
})();

// Skydeck (x 18 to 46, z 104 to 132, 30 m), front on z 104 facing south. The
// roof's front margin is only 5.6 m, so the pavilion stands on top of the
// mechanical crown (x 23.6 to 40.4, z 109.6 to 126.4) like a roof terrace,
// toward its front edge, with an obsidian bloom at its front-left corner.
const DECK = { x0: 18, x1: 46, z0: 104, height: 30 } as const;
const DECK_TOP = DECK.height + CROWN_BOX_HEIGHT - SLAB;
const DECK_PAVILION = roofPiece(
  "skydeck-meteor-roof-pavilion",
  "meteor-roof-pavilion",
  1.3,
  [(DECK.x0 + DECK.x1) / 2, DECK_TOP, DECK.z0 + 9.9],
);
const DECK_STONE = roofPiece(
  "skydeck-celestial-roof-stone",
  "celestial-roof-stone-blockout",
  1.4,
  [DECK.x0 + 8, DECK_TOP, DECK.z0 + 8.6],
);

// Little Manila plaza and performance nook (docs/specs/2026-12-27-little-manila-plaza.md,
// issue #1024): the open lot east of HALO-HALO on the south side of the main
// avenue (paving x -216..-193, z 11..38, strictly inside Little Manila
// x < -192). The mango-leaf bandstand canopies the performance nook with its
// wide 3.77 m front bay, and the capiz luminaire stands beside the gathering
// forecourt. Both keep native scale and baked textures. Note the bandstand is
// placed with yaw 0, which turns the model's +z front to face south (+z), away
// from the avenue sidewalk to the north (-z); check that against the plaza's
// stage props (events/littleManilaPlaza.ts) if the bay should face the avenue.
const PLAZA_REACH = { low: 60, high: 140 } as const;
/** Measured from vertices below 0.25 m on little-manila-plaza-capiz-luminaire.glb. */
const LUMINAIRE_BASE_RADIUS = 0.48;
/** Measured post base centers and outer radius (y < 0.25 m) on little-manila-mango-leaf-bandstand.glb. */
const BANDSTAND_POST_RADIUS = 0.34;
const BANDSTAND_POSTS: readonly (readonly [number, number])[] = [
  [-1.874, -1.619],
  [1.885, -1.639],
  [2.27, 0.818],
  [1.112, 2.178],
  [-1.118, 2.194],
  [-2.251, 0.823],
];

const PLAZA_LUMINAIRE: DecorPiece = (() => {
  const position = [-209.5, PLAZA_Y, 20.5] as const;
  return {
    id: "little-manila-plaza-capiz-luminaire",
    model: "little-manila-plaza-capiz-luminaire",
    scale: 1,
    position,
    yaw: SOUTH_YAW,
    blockers: [disc(position, 1, LUMINAIRE_BASE_RADIUS)],
    reach: PLAZA_REACH,
  };
})();

const PLAZA_BANDSTAND: DecorPiece = (() => {
  const position = [-204, PLAZA_Y, 29] as const;
  return {
    id: "little-manila-mango-leaf-bandstand",
    model: "little-manila-mango-leaf-bandstand",
    scale: 1,
    position,
    yaw: 0,
    blockers: BANDSTAND_POSTS.map(([dx, dz]) =>
      disc([position[0] + dx, 0, position[2] + dz], 1, BANDSTAND_POST_RADIUS),
    ),
    reach: PLAZA_REACH,
  };
})();

/** Every piece of decor, drawn by MeshyDecor.tsx. */
export const DECOR: readonly DecorPiece[] = [
  CANOPY,
  AWNING,
  MOON_GATE,
  FINIAL,
  ...ARCADE_FINIALS,
  ARCADE_BAY,
  TOWER_ORRERY,
  TOWER_SPIRE,
  EXCHANGE_ZIGGURAT,
  EXCHANGE_FRIEZE,
  MUSEO_CUPOLA,
  MUSEO_SUNDIAL,
  HOTEL_CANOPY,
  ...HOTEL_PLANTERS,
  TRUST_MEDALLION,
  DECK_PAVILION,
  DECK_STONE,
  PLAZA_LUMINAIRE,
  PLAZA_BANDSTAND,
];

/** Everything solid among the pieces, for layout.ts's walk rules. */
export const DECOR_BLOCKERS: readonly (readonly Vec2[])[] = DECOR.flatMap(
  (p) => p.blockers,
);
