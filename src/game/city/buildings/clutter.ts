// Street clutter: the small mess that makes a street look lived in. Bags and
// bins, parked bicycles and newspaper boxes in clusters along the avenue
// sidewalks, utility poles with their power and phone lines, and what hangs
// on the buildings' street faces: window air conditioners and fire escapes.
// Pure and deterministic, like the rest of the dressing. The pieces are the
// furniture models (CityFurniture.tsx); only the wires are plain instances
// (the thin dark `ledge` boxes the string lights' cords use). Each cluster
// family is a data row in CLUSTERS, so a new look is a row, not code.
import { hash, pick } from "../hash.ts";
import { dreamKindOf, type DreamKind } from "./dream.ts";
import { BUILDINGS, GALLERY_Z, PROPS, type Building } from "../layout.ts";
import { FURNITURE, facingOf, nearCross } from "../street/dressing.ts";
import type { Placed } from "../street/dressingTypes.ts";
import type { FurnitureKind, FurnitureSpot } from "../street/furniture.ts";

/** Sidewalk tops stand this high (plan.ts), so clutter rests on them. */
const SIDEWALK_TOP = 0.14;
/** The avenues' center lines (z) and, as `half`, how far from each the sidewalk's
 * lamp line runs (m): the main avenue (z = 0, lamps at +-9) and Gallery Row. */
const AVENUES: readonly { center: number; half: number }[] = [
  { center: 0, half: 9 },
  { center: GALLERY_Z, half: 8 },
];

/** One piece of a cluster: `along` the sidewalk from the cluster's anchor,
 * `across` as the distance from the avenue's center line on the 9 m avenue
 * (the same slots dressing.ts uses), `turn` added to the facing the street. */
type Piece = {
  kind: FurnitureKind;
  along: number;
  across: number;
  /** Radians; "free" turns the piece by a random amount (a dropped bag). */
  turn: number | "free";
  scale?: number;
};

/** A family of clutter, picked by weight. */
export type Cluster = {
  name: string;
  weight: number;
  pieces: readonly Piece[];
};

/** A bicycle's length runs along +x (the model's own axis), so it lies
 * parallel to the curb as it is; a quarter turn points its nose at the curb. */
const ALONG = 0;
const NOSE_IN = Math.PI / 2;

export const CLUSTERS: readonly Cluster[] = [
  {
    name: "bin-and-bags",
    weight: 3,
    pieces: [
      { kind: "trashcan", along: 0, across: 9.8, turn: 0 },
      { kind: "bag", along: 0.8, across: 9.9, turn: "free" },
      { kind: "bag", along: -0.7, across: 9.7, turn: "free" },
    ],
  },
  {
    name: "bag-heap",
    weight: 3,
    pieces: [
      { kind: "trashbags", along: 0, across: 10.2, turn: "free" },
      { kind: "bag", along: 0.9, across: 10, turn: "free" },
    ],
  },
  {
    name: "bag-line",
    weight: 2,
    pieces: [
      { kind: "bag", along: -1.2, across: 10.3, turn: "free" },
      { kind: "bag", along: -0.4, across: 10.1, turn: "free" },
      { kind: "trashbags", along: 0.6, across: 10.3, turn: "free" },
      { kind: "bag", along: 1.5, across: 10.2, turn: "free" },
    ],
  },
  {
    name: "bike-pair",
    weight: 2,
    pieces: [
      { kind: "bicycle", along: 0, across: 9.3, turn: ALONG },
      { kind: "bicycle", along: 1.2, across: 9.5, turn: Math.PI },
    ],
  },
  {
    name: "bike-lone",
    weight: 3,
    pieces: [{ kind: "bicycle", along: 0, across: 10.2, turn: NOSE_IN }],
  },
  {
    name: "news-row",
    weight: 2,
    pieces: [
      { kind: "newsbox", along: 0, across: 9.9, turn: 0 },
      { kind: "newsbox", along: 0.65, across: 9.9, turn: 0 },
      { kind: "newsbox", along: 1.3, across: 9.9, turn: 0 },
    ],
  },
  {
    name: "news-and-bin",
    weight: 2,
    pieces: [
      { kind: "newsbox", along: -0.5, across: 9.9, turn: 0 },
      { kind: "trashcan", along: 0.5, across: 9.7, turn: 0 },
    ],
  },
  {
    name: "bike-and-bags",
    weight: 2,
    pieces: [
      { kind: "bicycle", along: -0.6, across: 9.4, turn: ALONG },
      { kind: "trashbags", along: 1, across: 10.2, turn: "free" },
    ],
  },
];

/** Meters between cluster anchors along a sidewalk (each jittered). */
const STRIDE = 6;
/** Anchors are at least this far apart, so two clusters never overlap. */
const MIN_GAP = 4;
/** Share of anchors that get a cluster; the rest stay clear. */
const CLUSTER_ODDS = 0.55;
/** A piece keeps this far from furniture, lamps and trees already there. */
const CLEARANCE = 1.2;
/** The crossings' margin: clear of the signals, stop signs and corner blocks. */
const CROSSING_MARGIN = 9;

/** One sidewalk of an avenue: `side` 1 is its south (+z) pavement, -1 its north. */
export type Side = { center: number; half: number; side: 1 | -1 };
/** Both sidewalks of both avenues. */
export const SIDES: readonly Side[] = AVENUES.flatMap(({ center, half }) => [
  { center, half, side: 1 as const },
  { center, half, side: -1 as const },
]);

/** The lamp posts' x along one side of an avenue, west to east. */
export function lampsOf({ center, half, side }: Side): number[] {
  return PROPS.filter(
    (p) =>
      p.kind === "lamp" &&
      Math.abs(p.position[1] - (center + side * half)) < 0.01,
  )
    .map((p) => p.position[0])
    .sort((a, b) => a - b);
}

/** World z of a slot written for the 9 m avenue. */
const slotZ = ({ center, half, side }: Side, across: number): number =>
  center + side * (half + across - 9);

/** What a cluster must keep clear of: furniture, lamps and trees. */
const OBSTACLES: readonly (readonly [number, number])[] = [
  ...FURNITURE.map((f): [number, number] => [f.x, f.z]),
  ...PROPS.filter((p) => p.kind !== "palm").map((p): [number, number] => [
    p.position[0],
    p.position[1],
  ]),
];

/** Whether (x, z) is at least CLEARANCE from every obstacle. */
const clear = (x: number, z: number): boolean =>
  OBSTACLES.every(([ox, oz]) => Math.hypot(ox - x, oz - z) >= CLEARANCE);

/** Whether a point is clear of the utility poles (placed before the clusters). */
const clearOfPoles = (x: number, z: number): boolean =>
  SIDE_POLES.every((poles) =>
    poles.every((p) => Math.hypot(p.x - x, p.z - z) >= CLEARANCE),
  );

/** Bags, bicycles and newspaper boxes in clusters along the avenue sidewalks. */
function sidewalkClusters(): FurnitureSpot[] {
  const out: FurnitureSpot[] = [];
  const total = CLUSTERS.reduce((n, c) => n + c.weight, 0);
  for (const s of SIDES) {
    const lamps = lampsOf(s);
    if (lamps.length === 0) continue;
    const seed = s.center + s.side * 7;
    let last = -Infinity;
    for (let x = lamps[0]; x < lamps[lamps.length - 1]; x += STRIDE) {
      const ax = x + (hash(x, seed, 1) - 0.5) * 3;
      if (
        hash(x, seed, 2) >= CLUSTER_ODDS ||
        nearCross(ax, CROSSING_MARGIN) ||
        ax - last < MIN_GAP
      )
        continue;
      last = ax;
      let roll = hash(x, seed, 3) * total;
      const cluster =
        CLUSTERS.find((c) => (roll -= c.weight) < 0) ?? CLUSTERS[0];
      for (const p of cluster.pieces) {
        const px = ax + p.along;
        const pz = slotZ(s, p.across);
        // a piece that would stand on something already there (or on a pole) is left out
        if (!clear(px, pz) || !clearOfPoles(px, pz)) continue;
        const facing = s.side > 0 ? Math.PI : 0;
        out.push({
          kind: p.kind,
          x: px,
          z: pz,
          y: SIDEWALK_TOP,
          yaw:
            facing +
            (p.turn === "free" ? hash(px, pz, 4) * Math.PI * 2 : p.turn),
          scale: p.scale ?? 0.9 + hash(px, pz, 5) * 0.2,
        });
      }
    }
  }
  return out;
}

// ---- utility poles and their lines ------------------------------------------

/** A pole stands every two lamps (62 m), against the building side of the pavement. */
const POLE_ACROSS = 10.5;
/** Where the lines leave the crossarm: height (m above the sidewalk), and the z
 * offsets (m) of the arm's two ends and middle. */
const WIRE_HEIGHT = 8.3;
const WIRE_OFFSETS = [-0.85, 0, 0.85] as const;
/** The lines hang this far lower mid-span. */
const SAG = 0.6;
/** Segments per span: each is a thin box (12 triangles). */
const WIRE_SEGMENTS = 8;
/** Side (m) of each segment's square cross section. */
const WIRE_THICKNESS = 0.04;
/** Near-black, so the lines read against the sky. */
const WIRE_COLOR = "#1d1a24";

/** A utility pole's position (m) on the sidewalk. */
type Pole = { x: number; z: number };

/** Poles along each sidewalk, each nudged clear of whatever stands there. */
function polesOf(s: Side): Pole[] {
  const lamps = lampsOf(s);
  const poles: Pole[] = [];
  for (let i = 0; i + 1 < lamps.length; i += 2) {
    const mid = (lamps[i] + lamps[i + 1]) / 2;
    const z = slotZ(s, POLE_ACROSS);
    const x = [0, 3, -3, 6, -6]
      .map((d) => mid + d)
      .find((c) => !nearCross(c, 8) && clear(c, z));
    if (x !== undefined) poles.push({ x, z });
  }
  return poles;
}

const SIDE_POLES: readonly Pole[][] = SIDES.map(polesOf);

/** The poles, as furniture. The model's crossarm runs across the street. */
const POLES: readonly FurnitureSpot[] = SIDE_POLES.flat().map((p) => ({
  kind: "utilitypole",
  x: p.x,
  z: p.z,
  y: SIDEWALK_TOP,
  yaw: 0,
  scale: 1,
}));

/** The lines between two neighboring poles, as `ledge` instances. */
export type WireSpan = { a: Pole; b: Pole; wires: Placed[] };

/** The power and phone lines between neighboring poles. */
function wireSpans(): WireSpan[] {
  const spans: WireSpan[] = [];
  for (const poles of SIDE_POLES)
    for (let i = 0; i + 1 < poles.length; i++) {
      const a = poles[i];
      const b = poles[i + 1];
      // a gap (a crossing, a missing pole) breaks the line
      if (Math.hypot(b.x - a.x, b.z - a.z) > 80) continue;
      const out: Placed[] = [];
      for (const off of WIRE_OFFSETS) {
        const point = (k: number): [number, number, number] => {
          const t = k / WIRE_SEGMENTS;
          return [
            a.x + (b.x - a.x) * t,
            SIDEWALK_TOP + WIRE_HEIGHT - SAG * 4 * t * (1 - t),
            a.z + off + (b.z - a.z) * t,
          ];
        };
        for (let k = 0; k < WIRE_SEGMENTS; k++) {
          const [x0, y0, z0] = point(k);
          const [x1, y1, z1] = point(k + 1);
          const run = Math.hypot(x1 - x0, z1 - z0);
          out.push({
            at: [(x0 + x1) / 2, (z0 + z1) / 2],
            kind: "ledge",
            instance: {
              x: (x0 + x1) / 2,
              y: (y0 + y1) / 2,
              z: (z0 + z1) / 2,
              sx: WIRE_THICKNESS,
              sy: WIRE_THICKNESS,
              sz: Math.hypot(run, y1 - y0),
              // yaw about y, then pitch about the line's own x axis
              rot: [-Math.atan2(y1 - y0, run), Math.atan2(x1 - x0, z1 - z0), 0],
              color: WIRE_COLOR,
            },
          });
        }
      }
      spans.push({ a, b, wires: out });
    }
  return spans;
}

/** Every span of wires, built once. */
export const WIRE_SPANS: readonly WireSpan[] = wireSpans();

/** Every line, for the instance buffers' capacity (plan.ts) and the tests. */
export const WIRES: readonly Placed[] = WIRE_SPANS.flatMap((s) => s.wires);

/**
 * The lines to draw from `from`: a span's lines only when both of its poles
 * are within `poleRange` (the range CityFurniture draws the pole model to, in
 * this view), so no line ends in thin air.
 */
export function wiresWithin(
  from: readonly [number, number],
  poleRange: number,
): Placed[] {
  const near = (p: Pole) =>
    Math.hypot(p.x - from[0], p.z - from[1]) <= poleRange;
  return WIRE_SPANS.filter((s) => near(s.a) && near(s.b)).flatMap(
    (s) => s.wires,
  );
}

// ---- what hangs on the buildings --------------------------------------------

/** One story (m), as the facades and dressing count them. */
const STOREY = 3.4;
/** The dream bodies stop growing at this height (dream.ts). */
const BODY_MAX = 40;
/** The bodies with a flat street face out to the footprint's edge, and how
 * tall that face is in the model's own 16 m (art/city/build_dream_city.py:
 * `base`). The round ones (pagoda, shell, ...) pull away from the edge, so a
 * piece hung there would float; they get none. Above the base the body steps
 * back. The scale below is the body's, `sy` in dream.ts, less a margin for
 * the shorter wings. */
export const FLAT_FACE: Partial<Record<DreamKind, number>> = {
  palazzo: 12,
  theater: 10.3,
  heritage: 12,
  storybook: 10.5,
  terrace: 7.2,
};
/** A wing's body is 0.86 as tall as the main hall's (dream.ts). */
const WING_MARGIN = 0.86;
/** A fire escape is this wide; it keeps this far from a corner and a door. */
const ESCAPE_WIDTH = 3.4;
/** Meters of face an air conditioner keeps from a ground-floor door. */
const DOOR_CLEAR = 3;
/** Fire escapes go on low and mid-rise buildings only: the building height range (m). */
const ESCAPE_HEIGHTS = [9, 30] as const;
/** Share of eligible buildings with a fire escape. */
const ESCAPE_ODDS = 0.3;
/** The most flights (one per story) of an escape. */
const MOUNT_FLOORS = 5;

/**
 * A spot on a building's street face: `offset` meters along it from its
 * middle, `y` up, `out` meters off the wall. Mirrors how dream.ts sets each
 * body on its footprint (the same turn, the same face), so a piece sits
 * where the facade is.
 */
export function facadeSpot(
  b: Building,
  offset: number,
  y: number,
  out: number,
  kind: FurnitureKind,
): FurnitureSpot {
  const { front: f, yaw: facingYaw } = facingOf(b);
  const yaw = facingYaw + (f.out1 < 0 ? Math.PI : 0);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const reach = (f.z1 - f.z0) / 2 + out;
  return {
    kind,
    x: f.cx + offset * cos + reach * sin,
    z: f.cz - offset * sin + reach * cos,
    y,
    yaw,
    scale: 1,
  };
}

/** Where a building's door sits along its face, in meters from the face's
 * middle (positive toward the facade-local +x), or undefined without a door. */
function entryOf(b: Building): number | undefined {
  if (!b.door) return undefined;
  const { front: f, yaw: facingYaw } = facingOf(b);
  const yaw = facingYaw + (f.out1 < 0 ? Math.PI : 0);
  const [dx, dz] = b.door.position;
  return (dx - f.cx) * Math.cos(yaw) - (dz - f.cz) * Math.sin(yaw);
}

/** Window air conditioners and fire escapes on one building's street face. */
export function facadeClutter(b: Building): FurnitureSpot[] {
  const flat = FLAT_FACE[dreamKindOf(b)];
  if (b.style === "gate" || b.height < ESCAPE_HEIGHTS[0] || flat === undefined)
    return [];
  const { front: f } = facingOf(b);
  const entry = entryOf(b);
  // the flat face reaches this high
  const top = Math.min(
    Math.min(b.height, BODY_MAX),
    flat * (Math.min(b.height, BODY_MAX) / 16) * WING_MARGIN,
  );
  const out: FurnitureSpot[] = [];
  // the escape: a zigzag of one-story flights up a side of the face
  let escapeAt: number | undefined;
  if (
    b.height <= ESCAPE_HEIGHTS[1] &&
    f.w >= ESCAPE_WIDTH + 4 &&
    hash(f.cx, f.cz, 301) < ESCAPE_ODDS
  ) {
    const room = f.w / 2 - ESCAPE_WIDTH / 2 - 0.8;
    // the side away from the door, so it never hangs over the entry
    const side = entry !== undefined && entry > 0 ? -1 : 1;
    escapeAt = side * room * (0.55 + 0.45 * hash(f.cx, f.cz, 302));
    const flights = Math.min(MOUNT_FLOORS, Math.floor((top - 3.2) / STOREY));
    for (let k = 0; k < flights; k++)
      out.push(
        facadeSpot(
          b,
          escapeAt,
          3.2 + k * STOREY,
          0.05,
          k % 2 === 0 ? "fireescape" : "fireescape-r",
        ),
      );
  }
  // air conditioners under the windows, a few to a building
  const floors = Math.floor(top / STOREY) - 1;
  const count = Math.min(
    6,
    Math.floor(hash(f.cx, f.cz, 303) * 5) + (floors > 2 ? 1 : 0),
  );
  for (let i = 0; i < count; i++) {
    const offset = (hash(f.cx, f.cz, 310 + i) - 0.5) * (f.w - 2.4);
    const floor =
      1 + Math.floor(hash(f.cx, f.cz, 320 + i) * Math.max(1, floors));
    if (
      escapeAt !== undefined &&
      Math.abs(offset - escapeAt) < ESCAPE_WIDTH / 2 + 0.8
    )
      continue;
    if (
      entry !== undefined &&
      Math.abs(offset - entry) < DOOR_CLEAR &&
      floor < 2
    )
      continue;
    out.push(
      facadeSpot(
        b,
        offset,
        floor * STOREY + 0.9,
        0.05,
        pick(["acunit", "acunit-2"] as const, hash(f.cx, f.cz, 330 + i)),
      ),
    );
  }
  return out;
}

/** Everything the clutter adds as furniture: bags, bikes, boxes, poles and the facades' kit. */
export const CLUTTER: readonly FurnitureSpot[] = [
  ...sidewalkClusters(),
  ...POLES,
  ...BUILDINGS.flatMap(facadeClutter),
];
