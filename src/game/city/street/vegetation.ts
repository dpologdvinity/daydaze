// Street vegetation: the greenery that softens the avenues and facades. Door
// pots and flanking hedges at each shop front, planter strips, hedge runs,
// flower beds and climbing ivy along the building bases, window boxes and
// trailing ivy under ground- and first-floor windows, and grass, ferns and
// flowers pushing up along the curbs and through the sidewalk's cracks. Pure
// and deterministic, like the rest of the dressing. The sturdy pieces
// (planters, hedges, flower boxes, herbs, ivy) are furniture models, drawn by
// CityFurniture.tsx with the tier ranges in furniture.ts; the rest are the
// undergrowth kinds the park already uses (park.ts: grass, ferns, flowers),
// drawn by CityPark.tsx within their own ranges and caps. Each look is a data
// row in DOOR_FAMILIES, BASE_FAMILIES, CURB_FAMILIES or WINDOW_FAMILIES, so a
// new look is a row, not code.
//
// Rules the placement keeps (vegetation.test.ts checks them): a door's way to
// the street stays open, nothing stands on a crossing or on the furniture,
// clutter and trees already there, and the solid pieces hug a wall or the curb
// so the middle of the sidewalk stays a lane to walk. World coordinates are
// meters, x east and z south; a model's yaw 0 faces +z.
import { hash } from "../hash.ts";
import { BUILDINGS, PROPS, type Building } from "../layout.ts";
import { FURNITURE, facingOf, nearCross } from "./dressing.ts";
import { CLUTTER, SIDES, lampsOf } from "../buildings/clutter.ts";
import { FACADE_WINDOWS } from "../buildings/facade.ts";
import type { FurnitureKind, FurnitureSpot } from "./furniture.ts";
import type { Growth, GrowthKind } from "../park/park.ts";

/** Sidewalk tops stand this high (plan.ts); CityPark sets growth there too. */
const SIDEWALK_TOP = 0.14;
/** The avenue sidewalks are 4 m wide and centered `half` meters off the
 * avenue's center line (clutter.ts SIDES), so the curb is this much (m) closer in. */
const CURB_FROM_CENTER = 2;

/** What a piece is: a furniture model or an undergrowth kind. */
export type PlantKind =
  | Extract<
      FurnitureKind,
      "planter" | "hedge" | "flower-box" | "herb-3" | "ivy" | "ivy-2" | "ivy-3"
    >
  | GrowthKind;

/** The pieces big enough to need room: they hug a wall or the curb. */
export const SOLID_KINDS: ReadonlySet<PlantKind> = new Set<PlantKind>([
  "planter",
  "hedge",
  "flower-box",
  "herb-3",
  "ivy",
  "ivy-2",
  "ivy-3",
  // the photoreal shrubs (park.ts GROWTH_MODELS) are as big as a planter
  "bush",
  "privet",
  "laurel",
  "juniper",
  "flowering",
  "rose",
]);

/**
 * One piece of a family: `along` meters from the anchor (a door's middle, a
 * window's middle, or the run's start) in the direction the wall or curb runs,
 * `gap` meters out from the wall or curb it grows against, and optional `up`
 * meters from the anchor height (for window boxes and wall ivy).
 */
export type Piece = {
  kind: PlantKind;
  along: number;
  gap: number;
  up?: number;
  /** Anchor against the wall face rather than the projecting window sill. */
  mount?: "wall";
  scale?: number;
};

/** A look, picked by weight (a higher weight is picked more often). */
export type Family = { name: string; weight: number; pieces: readonly Piece[] };

/** A mirrored pair either side of a door: `reach` meters off its middle, `gap`
 * meters out from the wall, optionally scaled. */
const flank = (
  kind: PlantKind,
  reach: number,
  gap: number,
  scale?: number,
): Piece[] =>
  [-reach, reach].map((along) =>
    scale === undefined ? { kind, along, gap } : { kind, along, gap, scale },
  );

/** Beside a shop door: pots, boxes, hedges or ferns, one on each side. */
export const DOOR_FAMILIES: readonly Family[] = [
  { name: "door-planters", weight: 4, pieces: flank("planter", 1.8, 0.6) },
  {
    name: "door-small-hedges",
    weight: 3,
    pieces: [...flank("hedge", 1.9, 0.6, 0.7), ...flank("fern", 2.8, 0.4, 1.1)],
  },
  {
    name: "door-flower-boxes",
    weight: 3,
    pieces: flank("flower-box", 2, 0.5),
  },
  {
    name: "door-hedges",
    weight: 2,
    pieces: [...flank("hedge", 2.2, 0.6), ...flank("flowers3", 3.4, 0.5)],
  },
  {
    // clipped boxwood balls either side of the door, a rose behind each
    name: "door-boxwoods",
    weight: 3,
    pieces: [...flank("bush", 1.7, 0.65), ...flank("rose", 2.9, 0.5)],
  },
  {
    name: "door-privet",
    weight: 2,
    pieces: [...flank("privet", 1.8, 0.6), ...flank("flowers3", 3.0, 0.5)],
  },
  {
    name: "door-planters-and-ferns",
    weight: 3,
    pieces: [...flank("planter", 1.9, 0.6), ...flank("fern", 2.9, 0.4, 1.2)],
  },
  {
    name: "door-ferns",
    weight: 2,
    pieces: [...flank("fern", 1.6, 0.45, 1.3), ...flank("flowers3", 2.3, 0.4)],
  },
  {
    name: "door-one-planter",
    weight: 2,
    pieces: [
      { kind: "planter", along: -1.8, gap: 0.6 },
      { kind: "fern", along: 1.7, gap: 0.45, scale: 1.2 },
      { kind: "wispy", along: 2.4, gap: 0.3 },
    ],
  },
  {
    name: "door-wispy-and-flowers",
    weight: 2,
    pieces: [...flank("wispy", 1.6, 0.35, 1.2), ...flank("flowers3", 2.2, 0.4)],
  },
];

/** A run of base greenery: pieces from `along` 0 on, each by its own wall gap. */
export const BASE_FAMILIES: readonly Family[] = [
  {
    name: "hedge-run",
    weight: 3,
    pieces: [0, 1.7, 3.4].map((along) => ({ kind: "hedge", along, gap: 0.6 })),
  },
  {
    name: "hedge-and-flowers",
    weight: 2,
    pieces: [
      { kind: "hedge", along: 0, gap: 0.6 },
      { kind: "hedge", along: 1.7, gap: 0.6 },
      { kind: "flowers3", along: 3.2, gap: 0.5 },
    ],
  },
  {
    name: "shrub-border",
    weight: 3,
    pieces: [
      { kind: "bush", along: 0, gap: 0.7 },
      { kind: "privet", along: 1.5, gap: 0.65 },
      { kind: "laurel", along: 3.0, gap: 0.65 },
    ],
  },
  {
    name: "flowering-border",
    weight: 2,
    pieces: [
      { kind: "flowering", along: 0, gap: 0.8 },
      { kind: "juniper", along: 1.7, gap: 0.5 },
      { kind: "rose", along: 2.8, gap: 0.55 },
    ],
  },
  {
    name: "planter-strip",
    weight: 3,
    pieces: [0, 1.7, 3.4].map((along) => ({
      kind: "flower-box",
      along,
      gap: 0.5,
    })),
  },
  {
    name: "planter-and-ferns",
    weight: 2,
    pieces: [
      { kind: "planter", along: 0, gap: 0.6 },
      { kind: "fern", along: 1.3, gap: 0.4, scale: 1.1 },
      { kind: "fern", along: -1.2, gap: 0.45, scale: 1.2 },
    ],
  },
  {
    // real climbing ivy wall strips from the Medieval Village MegaKit
    name: "wall-creeper",
    weight: 3,
    pieces: [
      { kind: "ivy", along: 0, gap: 0.14, scale: 1.05 },
      { kind: "ivy-2", along: 1.2, gap: 0.14, scale: 1.0 },
      { kind: "ivy-3", along: 2.2, gap: 0.12, scale: 1.1 },
    ],
  },
  {
    name: "wall-grass",
    weight: 3,
    pieces: [0, 0.6, 1.3, 1.9, 2.6].map((along, i) => ({
      kind: i % 2 ? "wispy" : "grass",
      along,
      gap: 0.1 + (i % 3) * 0.08,
    })),
  },
  {
    name: "flower-bed",
    weight: 2,
    pieces: [
      { kind: "flowers3", along: 0, gap: 0.4 },
      { kind: "wispy", along: 0.6, gap: 0.3 },
      { kind: "flowers3", along: 1.2, gap: 0.45 },
      { kind: "wispy", along: 1.8, gap: 0.3 },
      { kind: "flowers3", along: 2.4, gap: 0.4 },
    ],
  },
  {
    name: "hedge-and-planter",
    weight: 2,
    pieces: [
      { kind: "hedge", along: 0, gap: 0.6 },
      { kind: "planter", along: 2, gap: 0.6 },
    ],
  },
];

/** Along the curb and the sidewalk's cracks: tufts, ferns and low color. */
export const CURB_FAMILIES: readonly Family[] = [
  {
    name: "curb-tufts",
    weight: 3,
    pieces: [0, 0.7, 1.5, 2.1].map((along, i) => ({
      kind: "grass",
      along,
      gap: 0.2 + (i % 2) * 0.1,
    })),
  },
  {
    name: "curb-wispy",
    weight: 2,
    pieces: [
      { kind: "wispy", along: 0, gap: 0.3 },
      { kind: "grass", along: 0.8, gap: 0.2 },
      { kind: "wispy", along: 1.7, gap: 0.35 },
    ],
  },
  {
    name: "curb-flowers",
    weight: 2,
    pieces: [
      { kind: "flowers3", along: 0, gap: 0.5 },
      { kind: "wispy", along: 0.8, gap: 0.3 },
      { kind: "flowers3", along: 1.6, gap: 0.45 },
    ],
  },
  {
    name: "curb-flower-drift",
    weight: 1,
    pieces: [0, 0.7, 1.4, 2.1].map((along, i) => ({
      kind: i % 2 ? "flowers3" : "wispy",
      along,
      gap: 0.4 + (i % 2) * 0.15,
    })),
  },
  {
    name: "curb-ferns",
    weight: 2,
    pieces: [
      { kind: "fern", along: 0, gap: 0.5, scale: 1.2 },
      { kind: "fern", along: 0.9, gap: 0.4 },
      { kind: "fern", along: -0.8, gap: 0.45 },
    ],
  },
  {
    name: "verge-grass",
    weight: 3,
    pieces: [0, 0.6, 1.2, 1.8, 2.4, 3, 3.6].map((along, i) => ({
      kind: i % 3 === 1 ? "wispy" : "grass",
      along,
      gap: 0.15 + (i % 2) * 0.1,
    })),
  },
  {
    name: "curb-flowers-and-grass",
    weight: 2,
    pieces: [
      { kind: "flowers3", along: 0, gap: 0.5 },
      { kind: "grass", along: 0.7, gap: 0.25 },
      { kind: "grass", along: -0.6, gap: 0.3 },
    ],
  },
  {
    name: "crack-sparse",
    weight: 3,
    pieces: [
      { kind: "grass", along: 0, gap: 0.15 },
      { kind: "wispy", along: 1.4, gap: 0.25 },
    ],
  },
];

/** Under ground- and first-floor windows: flower boxes, herb boxes and trailing ivy. */
export const WINDOW_FAMILIES: readonly Family[] = [
  {
    name: "window-flower-box",
    weight: 4,
    pieces: [{ kind: "flower-box", along: 0, gap: 0, up: -0.42, scale: 1 }],
  },
  {
    name: "window-double-boxes",
    weight: 3,
    pieces: [
      { kind: "flower-box", along: -0.52, gap: 0, up: -0.42, scale: 0.95 },
      { kind: "flower-box", along: 0.52, gap: 0, up: -0.42, scale: 0.95 },
    ],
  },
  {
    name: "window-herb-box",
    weight: 3,
    pieces: [
      { kind: "flower-box", along: 0, gap: 0, up: -0.42, scale: 1 },
      { kind: "herb-3", along: -0.24, gap: 0, up: -0.14, scale: 0.55 },
      { kind: "herb-3", along: 0.24, gap: 0, up: -0.14, scale: 0.55 },
    ],
  },
  {
    name: "window-fern-box",
    weight: 2,
    pieces: [
      { kind: "flower-box", along: 0, gap: 0, up: -0.42, scale: 1 },
      { kind: "fern", along: -0.18, gap: 0, up: -0.1, scale: 0.42 },
      { kind: "wispy", along: 0.22, gap: 0, up: -0.1, scale: 0.48 },
    ],
  },
  {
    name: "window-bloom-box",
    weight: 2,
    pieces: [
      { kind: "flower-box", along: 0, gap: 0, up: -0.42, scale: 1 },
      { kind: "flowers3", along: -0.2, gap: 0, up: -0.1, scale: 0.42 },
      { kind: "flowers3", along: 0.2, gap: 0, up: -0.1, scale: 0.42 },
    ],
  },
  {
    name: "window-trailing-ivy",
    weight: 3,
    pieces: [
      { kind: "flower-box", along: 0, gap: 0, up: -0.42, scale: 1 },
      {
        kind: "ivy-3",
        along: 0.08,
        gap: 0.04,
        up: -1.45,
        mount: "wall",
        scale: 0.8,
      },
    ],
  },
  {
    name: "window-side-ivy",
    weight: 2,
    pieces: [
      { kind: "flower-box", along: 0, gap: 0, up: -0.42, scale: 1 },
      {
        kind: "ivy-3",
        along: 1.55,
        gap: 0,
        up: -0.25,
        mount: "wall",
        scale: 0.7,
      },
    ],
  },
  {
    name: "window-herb-pair",
    weight: 2,
    pieces: [
      { kind: "flower-box", along: -0.52, gap: 0, up: -0.42, scale: 0.95 },
      { kind: "flower-box", along: 0.52, gap: 0, up: -0.42, scale: 0.95 },
      { kind: "herb-3", along: -0.52, gap: 0, up: -0.14, scale: 0.5 },
      { kind: "herb-3", along: 0.52, gap: 0, up: -0.14, scale: 0.5 },
    ],
  },
];

/**
 * What the low tier keeps: grass tufts (drawn within 10 m only). The rest
 * (planters, hedges, ferns, flower boxes, flowers) is high-tier detail, so
 * the dearest low-tier views (the park's gate) stay inside the triangle
 * budget (budget.test.ts).
 */
const LOW_TIER_KINDS: ReadonlySet<PlantKind> = new Set<PlantKind>(["grass"]);

/** A solid piece at the curb stays within this far (m) of it (the lane is the rest). */
export const CURB_BAND = 1.2;
/** A solid piece at a wall stays within this far of it. */
export const BASE_BAND = 1.2;

/** Where a base run may start along a wall: this far in from each corner. */
const CORNER_MARGIN = 1.2;
/** A door's way to the street: nothing within DOOR_LANE meters either side
 * of its middle (along x) and DOOR_REACH meters out from it (along z), below 2.8 m high. */
const DOOR_LANE = 1.4;
const DOOR_REACH = 4;
/** Meters between anchors along a wall and a curb (each jittered). */
const BASE_STRIDE = 7;
const CURB_STRIDE = 5;
/** Anchors are at least this far (m) apart. */
const BASE_GAP = 5;
const CURB_ANCHOR_GAP = 3;
/** The chance an anchor along a wall or a curb gets a family. */
const BASE_ODDS = 0.75;
const CURB_ODDS = 0.8;
/** Share of shop doors with greenery. */
const DOOR_ODDS = 0.8;
/** Share of buildings with window boxes, and share of their windows dressed. */
const WINDOW_BUILDING_ODDS = 0.65;
const WINDOW_ODDS = 0.45;
/** Minimum window opening width and sill height (m) for a box to hang cleanly. */
const MIN_WINDOW_WIDTH = 1.1;
const MIN_WINDOW_Y = SIDEWALK_TOP + 0.85;
/** The crossings' margin (m): pieces keep clear of it (dressing's own is 7). */
const CROSSING_MARGIN = 7.5;
/** Grass in a crack is a small tuft, not the park's knee-high blades. */
const TUFT_KINDS: ReadonlySet<PlantKind> = new Set<PlantKind>([
  "grass",
  "wispy",
]);
const TUFT_SCALE = 0.6;
/** Solid pieces keep this far (m) from existing furniture; tufts may crowd closer. */
const SOLID_CLEARANCE = 0.9;
const TUFT_CLEARANCE = 0.35;
/** Solid pieces of different families stand at least this far (m) apart. */
const SOLID_SPACING = 1.4;
/** The faces of buildings on an avenue: how far past the avenue's half width
 * (m) a face's wall may stand, nearest and farthest. */
const FACE_REACH: readonly [near: number, far: number] = [1.5, 8];

/** One placed piece, with the family that put it there: world position (`y`
 * is set for window plantings), yaw and scale. */
export type Planting = {
  family: string;
  kind: PlantKind;
  x: number;
  y?: number;
  z: number;
  yaw: number;
  scale: number;
};

/** Something to keep clear of: its ground position, its base height and how
 * far up it reaches (`span`; a piece at a height `span` or more away is clear). */
type Obstacle = readonly [x: number, z: number, y: number, span: number];

/** What a piece must keep clear of: furniture, clutter, lamps and trees. */
const OBSTACLES: readonly Obstacle[] = [
  ...FURNITURE.map((f): Obstacle => [f.x, f.z, f.y ?? SIDEWALK_TOP, 1.0]),
  ...CLUTTER.map((f): Obstacle => [
    f.x,
    f.z,
    f.kind === "fireescape" || f.kind === "fireescape-r"
      ? (f.y ?? SIDEWALK_TOP) + 1.5
      : (f.y ?? SIDEWALK_TOP),
    f.kind === "fireescape" || f.kind === "fireescape-r" ? 2.2 : 1.0,
  ]),
  ...PROPS.filter((p) => p.kind !== "palm").map((p): Obstacle => [
    p.position[0],
    p.position[1],
    SIDEWALK_TOP,
    1.0,
  ]),
];

/** The obstacles bucketed by 6 m columns, so a check reads three, not thousands. */
const BUCKET = 6;
const COLUMNS = new Map<number, Obstacle[]>();
for (const o of OBSTACLES) {
  const key = Math.floor(o[0] / BUCKET);
  const column = COLUMNS.get(key) ?? [];
  column.push(o);
  COLUMNS.set(key, column);
}

/** Whether a piece of `kind` at (x, z, y) is clear of every obstacle by its
 * kind's clearance. */
const clearOf = (x: number, z: number, y: number, kind: PlantKind): boolean => {
  const reach = SOLID_KINDS.has(kind) ? SOLID_CLEARANCE : TUFT_CLEARANCE;
  const column = Math.floor(x / BUCKET);
  return [column - 1, column, column + 1].every((c) =>
    (COLUMNS.get(c) ?? []).every(
      ([ox, oz, oy, span]) =>
        Math.abs(oy - y) >= span || Math.hypot(ox - x, oz - z) >= reach,
    ),
  );
};

/** Every door's middle, so the ways to the street stay open. */
const DOORS: readonly (readonly [number, number])[] = BUILDINGS.flatMap((b) =>
  b.door ? [b.door.position] : [],
);

/** Whether a piece at (x, z) and height `y` would stand in a door's way. */
const blocksDoor = (x: number, z: number, y: number): boolean =>
  y < 2.8 &&
  DOORS.some(
    ([dx, dz]) =>
      Math.abs(x - dx) < DOOR_LANE && Math.abs(z - dz) <= DOOR_REACH,
  );

/**
 * Whether a solid piece would stand on a solid one another family placed: a
 * hedge run can reach the pot beside a door. (A family spaces its own pieces.)
 */
const overlapsSolid = (
  x: number,
  z: number,
  y: number,
  kind: PlantKind,
  family: string,
  placed: readonly Planting[],
): boolean =>
  SOLID_KINDS.has(kind) &&
  placed.some(
    (q) =>
      q.family !== family &&
      SOLID_KINDS.has(q.kind) &&
      Math.abs((q.y ?? SIDEWALK_TOP) - y) < 1.0 &&
      Math.hypot(q.x - x, q.z - z) < SOLID_SPACING,
  );

/** The family a 0..1 `roll` picks, in proportion to the weights. */
const byWeight = (families: readonly Family[], roll: number): Family => {
  let r = roll * families.reduce((n, f) => n + f.weight, 0);
  return families.find((f) => (r -= f.weight) < 0) ?? families[0];
};

/** The piece's yaw: models face +z, so a solid piece turns to face the street. */
const yawOf = (
  kind: PlantKind,
  out: number | { yaw: number },
  x: number,
  z: number,
): number =>
  SOLID_KINDS.has(kind)
    ? typeof out === "number"
      ? out < 0
        ? Math.PI
        : 0
      : out.yaw
    : hash(x, z, 4) * Math.PI * 2;

/**
 * Lays out one family at an anchor on a line: `at(along, gap)` maps a piece's
 * place on the wall or curb to the world, `out` is the way the street lies
 * (+1 toward +z, -1 toward -z). Pieces that would stand on a crossing, in a
 * door's way or on something already there are left out.
 */
function lay(
  family: Family,
  at: (along: number, gap: number) => readonly [number, number],
  out: number,
  inside: (x: number) => boolean,
  into: Planting[],
): void {
  for (const piece of family.pieces) {
    const [x, z] = at(piece.along, piece.gap);
    if (
      !inside(x) ||
      nearCross(x, CROSSING_MARGIN) ||
      blocksDoor(x, z, SIDEWALK_TOP) ||
      !clearOf(x, z, SIDEWALK_TOP, piece.kind) ||
      overlapsSolid(x, z, SIDEWALK_TOP, piece.kind, family.name, into)
    )
      continue;
    into.push({
      family: family.name,
      kind: piece.kind,
      x,
      z,
      yaw: yawOf(piece.kind, out, x, z),
      scale:
        (piece.scale ?? 1) *
        (TUFT_KINDS.has(piece.kind) ? TUFT_SCALE : 1) *
        (0.85 + hash(x, z, 5) * 0.3),
    });
  }
}

/** A building's street face when it fronts an avenue: its wall z, the way out. */
function avenueFace(b: Building): { z: number; out: number } | undefined {
  if (b.style === "gate") return undefined;
  const { front: f, yaw } = facingOf(b);
  if (yaw !== 0) return undefined;
  for (const { center, half } of SIDES) {
    const d = Math.abs(f.faceZ - center);
    // the face looks toward the avenue it fronts
    if (
      d >= half + FACE_REACH[0] &&
      d <= half + FACE_REACH[1] &&
      f.out1 === Math.sign(center - f.faceZ)
    )
      return { z: f.faceZ, out: f.out1 };
  }
  return undefined;
}

/** Door pots and the runs of greenery along every avenue building's base. */
function basePlantings(): Planting[] {
  const out: Planting[] = [];
  let doorCount = 0;
  for (const b of BUILDINGS) {
    const face = avenueFace(b);
    if (!face) continue;
    const { front: f } = facingOf(b);
    const wall = (x: number, gap: number): [number, number] => [
      x,
      face.z + face.out * gap,
    ];
    const inside = (x: number) =>
      x > f.x0 + CORNER_MARGIN && x < f.x1 - CORNER_MARGIN;
    // the door's flanks (a door on this face stands about 1.5 m off the wall)
    let doorX: number | undefined;
    if (b.door && Math.abs(b.door.position[1] - face.z) < 3) {
      const doorAt = b.door.position[0];
      doorX = doorAt;
      if (hash(f.cx, f.cz, 410) < DOOR_ODDS) {
        // a golden-ratio walk spreads the looks over the doors, so none goes unused
        const fam = byWeight(DOOR_FAMILIES, (doorCount++ * 0.618034) % 1);
        // one-sided looks swap sides by building
        const flip = hash(f.cx, f.cz, 412) < 0.5 ? -1 : 1;
        lay(
          fam,
          (along, gap) => wall(doorAt + flip * along, gap),
          face.out,
          inside,
          out,
        );
      }
    }
    // runs along the rest of the face
    let last = -Infinity;
    for (
      let x = f.x0 + CORNER_MARGIN;
      x < f.x1 - CORNER_MARGIN;
      x += BASE_STRIDE
    ) {
      const ax = x + (hash(x, f.cz, 420) - 0.5) * 3;
      if (
        hash(x, f.cz, 421) >= BASE_ODDS ||
        ax - last < BASE_GAP ||
        (doorX !== undefined && Math.abs(ax - doorX) < 3.4)
      )
        continue;
      last = ax;
      lay(
        byWeight(BASE_FAMILIES, hash(x, f.cz, 422)),
        (along, gap) => wall(ax + along, gap),
        face.out,
        inside,
        out,
      );
    }
  }
  return out;
}

/** Tufts, ferns and flowers along the avenues' curbs. */
function curbPlantings(): Planting[] {
  const out: Planting[] = [];
  for (const s of SIDES) {
    const lamps = lampsOf(s);
    if (lamps.length === 0) continue;
    const seed = s.center + s.side * 11;
    const curb = s.center + s.side * (s.half - CURB_FROM_CENTER);
    let last = -Infinity;
    for (let x = lamps[0]; x < lamps[lamps.length - 1]; x += CURB_STRIDE) {
      const ax = x + (hash(x, seed, 1) - 0.5) * 3;
      if (hash(x, seed, 2) >= CURB_ODDS || ax - last < CURB_ANCHOR_GAP)
        continue;
      last = ax;
      lay(
        byWeight(CURB_FAMILIES, hash(x, seed, 3)),
        (along, gap) => [ax + along, curb + s.side * gap],
        -s.side,
        () => true,
        out,
      );
    }
  }
  return out;
}

/** Flower boxes, herb boxes and climbing ivy under ground- and first-floor windows. */
/** Picks and places a family under each eligible window, skipping a window
 * if its flower box (the anchor) would not fit. */
function windowPlantings(existing: readonly Planting[]): Planting[] {
  const out: Planting[] = [];
  const placed = [...existing];
  let windowCount = 0;
  for (const w of FACADE_WINDOWS) {
    if (w.width < MIN_WINDOW_WIDTH || w.y < MIN_WINDOW_Y) continue;
    if (hash(w.building.length, w.x, 430) >= WINDOW_BUILDING_ODDS) continue;
    if (hash(w.x, w.y, w.z) >= WINDOW_ODDS) continue;
    const fit = Math.min(1, w.width / 2.0);
    // keep families whose trailing pieces clear the sidewalk without clamping
    const eligible = WINDOW_FAMILIES.filter((f) =>
      f.pieces.every(
        (piece) =>
          (piece.up ?? 0) >= -0.6 ||
          w.y + (piece.up ?? 0) * fit >= SIDEWALK_TOP + 0.08,
      ),
    );
    // a golden-ratio walk spreads the 8 window looks so none goes unused
    const family = byWeight(eligible, (windowCount++ * 0.618034) % 1);
    const cos = Math.cos(w.yaw);
    const sin = Math.sin(w.yaw);
    const flip = hash(w.x, w.z, 432) < 0.5 ? -1 : 1;
    const candidates: Planting[] = [];
    let anchorOk = true;
    for (const piece of family.pieces) {
      const along = flip * piece.along * fit;
      const reach =
        (piece.mount === "wall" ? w.wallReach : w.sillReach) + piece.gap;
      const x = w.x + along * cos + reach * sin;
      const z = w.z - along * sin + reach * cos;
      const y = Math.max(SIDEWALK_TOP, w.y + (piece.up ?? 0) * fit);
      if (
        blocksDoor(x, z, y) ||
        !clearOf(x, z, y, piece.kind) ||
        overlapsSolid(x, z, y, piece.kind, family.name, placed)
      ) {
        if (piece.kind === "flower-box") anchorOk = false;
        continue;
      }
      candidates.push({
        family: family.name,
        kind: piece.kind,
        x,
        y,
        z,
        yaw: yawOf(piece.kind, { yaw: w.yaw }, x, z),
        scale:
          (piece.scale ?? 1) *
          fit *
          (TUFT_KINDS.has(piece.kind) ? TUFT_SCALE : 1),
      });
    }
    if (!anchorOk) continue;
    out.push(...candidates);
    placed.push(...candidates);
  }
  return out;
}

/** Everything at ground level, placed before the window boxes so those can avoid it. */
const groundPlantings: Planting[] = [...basePlantings(), ...curbPlantings()];

/** Every planting in the city. */
export const PLANTINGS: readonly Planting[] = [
  ...groundPlantings,
  ...windowPlantings(groundPlantings),
];

/** Whether a plant kind is a furniture model (else an undergrowth kind). */
const isFurniture = (
  kind: PlantKind,
): kind is Extract<
  FurnitureKind,
  "planter" | "hedge" | "flower-box" | "herb-3" | "ivy" | "ivy-2" | "ivy-3"
> =>
  kind === "planter" ||
  kind === "hedge" ||
  kind === "flower-box" ||
  kind === "herb-3" ||
  kind === "ivy" ||
  kind === "ivy-2" ||
  kind === "ivy-3";

/** The planters, hedges, flower boxes, herbs and ivy, as furniture for the plan. */
export const STREET_FURNITURE: readonly FurnitureSpot[] = PLANTINGS.flatMap(
  (p) =>
    isFurniture(p.kind)
      ? [
          {
            kind: p.kind,
            x: p.x,
            z: p.z,
            y: p.y ?? SIDEWALK_TOP,
            yaw: p.yaw,
            scale: p.scale,
            ...(LOW_TIER_KINDS.has(p.kind) ? {} : { detail: true as const }),
          },
        ]
      : [],
);

/** The grass, ferns and flowers, for CityPark's undergrowth. */
export const STREET_GROWTH: readonly Growth[] = PLANTINGS.flatMap((p) =>
  isFurniture(p.kind)
    ? []
    : [
        {
          kind: p.kind,
          x: p.x,
          z: p.z,
          ...(p.y !== undefined ? { y: p.y } : {}),
          yaw: p.yaw,
          scale: p.scale,
          ...(LOW_TIER_KINDS.has(p.kind) ? {} : { detail: true as const }),
        },
      ],
);
