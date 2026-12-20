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
// carinderia and the Turo-Turo, the pieces stay off the 4 m sidewalk's head
// height and out of the shop names' boards (realFacade.ts's band, 3.1 to 3.85 m).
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

/** Every piece of decor, drawn by MeshyDecor.tsx. */
export const DECOR: readonly DecorPiece[] = [CANOPY, AWNING];

/** Everything solid among the pieces, for layout.ts's walk rules. */
export const DECOR_BLOCKERS: readonly (readonly Vec2[])[] = DECOR.flatMap(
  (p) => p.blockers,
);
