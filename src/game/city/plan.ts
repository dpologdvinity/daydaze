// What the renderer draws for the cells in view. Every kind becomes one
// InstancedMesh, so a plan is a handful of draw calls however many cells
// are loaded. Pure: the client writes these instances into its meshes.
import type { Vec2 } from "../core/walk.ts";
import { YARD_GROUND, YARD_TREES } from "./buildings/yards.ts";
import { VIEW_RADIUS } from "./tuning.ts";
import { cellAt, type Cell } from "./cells.ts";
import {
  BUILDINGS,
  CITY_SURFACES,
  PROPS,
  type Building,
  type PropKind,
  type Surface,
} from "./layout.ts";
import { facingOf, FURNITURE, STREET_DRESS } from "./street/dressing.ts";
import { CLUTTER, wiresWithin } from "./buildings/clutter.ts";
import { STREET_FURNITURE } from "./street/vegetation.ts";
import { dreamBuilding, type DreamSpot } from "./buildings/dream.ts";
import { dreamTriangles, dreamDrawCalls } from "./buildings/dreamCosts.ts";
import { surfaceHeightAt } from "./buildings/ground.ts";
import { LAMP_RANGE, type FurnitureSpot } from "./street/furniture.ts";
import {
  STREET_DRAW_CALLS,
  STREET_TRIANGLES,
  WIDE_ROAD,
  sidewalkPieces,
  streetPieces,
  type StreetPiece,
} from "./street/streetPieces.ts";
import {
  KINDS,
  type Kind,
  type Instance,
  type Light,
  type TreeSpot,
} from "./instanceTypes.ts";
export {
  KINDS,
  type Kind,
  FACADE_KINDS,
  type FacadeKind,
  type Instance,
  type Light,
  type TreeSpot,
} from "./instanceTypes.ts";

/** How many tree models there are (public/models/nature/real-tree-*). */
export const TREE_VARIANTS = 8;
/** The first of the garden trees (a maple, a ginkgo and a beech): the lawns of the
 * Uptown park and Suburbia wear them among the street trees. */
export const GARDEN_FIRST = 5;
/** Share of a lawn's trees that are garden trees. */
const GARDEN_SHARE = 0.6;

/** Whether (x, z) is on a lawn that gets garden trees: Suburbia (anything west
 * of x = -192, as cells.ts cuts it; Little Manila has no lawns) or the Uptown park (park.ts PARK, with a margin
 * for the trees flanking its gate). */
export function isGardenAt(x: number, z: number): boolean {
  return x < -192 || (x > 198 && x < 306 && z > -322 && z < -260);
}

/** What the renderer draws for a set of cells: instance buckets per kind,
 * plus trees, furniture and street pieces that the client draws as models. */
export type CityPlan = {
  /** All active architecture, including its distant sculpted silhouettes. */
  dream: DreamSpot[];
  /** Instanced geometry per kind, one InstancedMesh each. */
  instances: Record<Kind, Instance[]>;
  /** The neon signs nearest the player, for the real point lights. */
  lights: Light[];
  /** Street and garden trees, drawn as models. */
  trees: TreeSpot[];
  /** Street furniture models (lamps, hydrants, benches, ...), drawn by CityFurniture. */
  furniture: FurnitureSpot[];
  /** Crosswalks, corner blocks, center lines and street props (StreetPieces.tsx). */
  street: StreetPiece[];
};

/** How far off (m) the infill buildings draw, by tier: they fill the blocks, so the
 * low tier (with the budget) draws them nearer in. */
export const INFILL_RANGE = { low: 60, high: 160 } as const;
/** The same pulled out to the overview, where the bays are gone. */
export const OVERVIEW_INFILL_RANGE = { low: 100, high: 160 } as const;
/** The yards' ground slabs, pulled out to the overview (meters, per tier). */
export const OVERVIEW_GROUND_RANGE = { low: 110, high: 160 } as const;
/** The yards' ground slabs, a touch farther: they are cheap and fill the view. */
export const GROUND_RANGE = { low: 80, high: 160 } as const;

/** Triangles per instance of each kind's unit geometry, upper bounds. */
export const TRIANGLES: Record<Kind, number> = {
  road: 12,
  sidewalk: 12,
  ground: 12,
  lawn: 12,
  planks: 12,
  lane: 2,
  brick: 10,
  stucco: 10,
  concrete: 10,
  siding: 10,
  curtain: 10,
  band: 10,
  roof: 10,
  roofGravel: 10,
  roofSkin: 10,
  ledge: 10,
  glow: 10,
  awning: 12,
  sign: 10,
  tube: 10,
  pole: 32,
  lamp: 160,
  palmTrunk: 32,
  palmFrond: 2,
  treeTrunk: 32,
  treeCanopy: 96,
  window: 2,
  label: 2,
  panel: 10,
  arch: 12,
  bulb: 20,
  furniture: 12,
  glass: 12,
  puddle: 2,
  steam: 48,
};

// street paint as it is by day (faded yellow and white); lane paint is flat-lit,
// so laneTint (daylight.ts) tints it down to a violet dusk at night
const DASH_COLOR = "#e6bf4a";
/** Instance tint per surface kind (see the notes on each). */
const SURFACE_COLOR = {
  // real asphalt and concrete: the night's color comes from the lights
  road: "#58585b",
  // the concrete texture and its lift carry the tone (sidewalkLook.ts), so
  // the instance color only tints a little: the plaza a shade warmer
  sidewalk: "#ffffff",
  square: "#f5eee2",
  // Beachside at night: weathered planks, moonlit sand
  boardwalk: "#d6cbbb",
  sand: "#e6d3ab",
  // the grass photo carries the green; this only warms or cools it a little
  lawn: "#9cc070",
};

/** An axis-aligned box in meters; (x0, z0) is its north-west corner (min x, z). */
type Box = { x0: number; z0: number; x1: number; z1: number };

/** The box around a polygon. */
function boundsOf(poly: readonly Vec2[]): Box {
  const xs = poly.map(([x]) => x);
  const zs = poly.map(([, z]) => z);
  return {
    x0: Math.min(...xs),
    z0: Math.min(...zs),
    x1: Math.max(...xs),
    z1: Math.max(...zs),
  };
}

/** How far a point is from a box (0 inside it). */
function distanceToBox(p: Vec2, b: Box): number {
  return Math.hypot(
    Math.max(b.x0 - p[0], 0, p[0] - b.x1),
    Math.max(b.z0 - p[1], 0, p[1] - b.z1),
  );
}

/** The intersection of two boxes, or null when they only touch or miss. */
function overlap(a: Box, b: Box): Box | null {
  const box = {
    x0: Math.max(a.x0, b.x0),
    z0: Math.max(a.z0, b.z0),
    x1: Math.min(a.x1, b.x1),
    z1: Math.min(a.z1, b.z1),
  };
  return box.x1 - box.x0 > 1e-6 && box.z1 - box.z0 > 1e-6 ? box : null;
}

/** A fresh, empty bucket per instance kind (new arrays each call). */
export function emptyInstances(): Record<Kind, Instance[]> {
  return {
    road: [],
    sidewalk: [],
    ground: [],
    lawn: [],
    planks: [],
    lane: [],
    brick: [],
    stucco: [],
    concrete: [],
    siding: [],
    curtain: [],
    band: [],
    roof: [],
    roofGravel: [],
    roofSkin: [],
    ledge: [],
    glow: [],
    awning: [],
    sign: [],
    tube: [],
    pole: [],
    lamp: [],
    palmTrunk: [],
    palmFrond: [],
    treeTrunk: [],
    treeCanopy: [],
    window: [],
    label: [],
    panel: [],
    arch: [],
    bulb: [],
    furniture: [],
    glass: [],
    puddle: [],
    steam: [],
  };
}

/** Asphalt lies flat and low; sidewalks and the square stand a little proud. */
function surfaceStyle(surface: Surface): {
  kind: Kind;
  y: number;
  h: number;
  color: string;
} {
  if (surface.kind === "road") {
    return { kind: "road", y: 0.02, h: 0.04, color: SURFACE_COLOR.road };
  }
  // sand, lawns and boardwalk planks each have their own texture; the rest
  // is concrete paving
  const kind =
    surface.kind === "sand"
      ? "ground"
      : surface.kind === "lawn"
        ? "lawn"
        : surface.kind === "boardwalk"
          ? "planks"
          : "sidewalk";
  return { kind, y: 0.07, h: 0.14, color: SURFACE_COLOR[surface.kind] };
}

/** The bounds of every road rectangle, for lane dashes and crossing tests. */
const ROAD_SURFACES = CITY_SURFACES.filter((s) => s.kind === "road").map((s) =>
  boundsOf(s.polygon),
);

/** Dashes stop this far from a crossing road's edge, clear of its crosswalk. */
const CROSSING_GAP = 6.5;

/** Dashes down the middle of each road, skipping the crossings. */
function laneDashes(cells: readonly Cell[], out: Instance[]): void {
  const inCells = (x: number, z: number) =>
    cells.some((c) => cellAt([x, z]).key === c.key);
  for (const road of ROAD_SURFACES) {
    // wide roads wear a double yellow line instead (streetPieces.ts)
    if (Math.min(road.x1 - road.x0, road.z1 - road.z0) >= WIDE_ROAD) continue;
    const horizontal = road.x1 - road.x0 >= road.z1 - road.z0;
    const crossings = ROAD_SURFACES.filter(
      (other) => other.x1 - other.x0 >= other.z1 - other.z0 !== horizontal,
    );
    if (horizontal) {
      const z = (road.z0 + road.z1) / 2;
      for (let x = road.x0 + 3; x < road.x1 - 3; x += 6) {
        const crossing = crossings.some(
          (c) => x > c.x0 - CROSSING_GAP && x < c.x1 + CROSSING_GAP,
        );
        if (!crossing && inCells(x, z)) {
          out.push({
            x,
            y: 0.045,
            z,
            sx: 3,
            sy: 0.02,
            sz: 0.25,
            color: DASH_COLOR,
          });
        }
      }
    } else {
      const x = (road.x0 + road.x1) / 2;
      for (let z = road.z0 + 3; z < road.z1 - 3; z += 6) {
        const crossing = crossings.some(
          (c) => z > c.z0 - CROSSING_GAP && z < c.z1 + CROSSING_GAP,
        );
        if (!crossing && inCells(x, z)) {
          out.push({
            x,
            y: 0.045,
            z,
            sx: 0.25,
            sy: 0.02,
            sz: 3,
            color: DASH_COLOR,
          });
        }
      }
    }
  }
}

// the sidewalks as drawn, cut back from the cross streets (streetPieces.ts)
const CUT_SIDEWALKS: readonly Box[] = sidewalkPieces();
const SIDEWALK_BOXES: readonly Box[] = [
  ...CITY_SURFACES.filter(
    (s) => s.kind !== "road" && s.kind !== "sidewalk",
  ).map((s) => boundsOf(s.polygon)),
  ...CUT_SIDEWALKS,
];
/** Curb tint (a pale concrete). */
const CURB_COLOR = "#c8c3ba";
/** Tolerance (m) when deciding that two sidewalk edges coincide. */
const CURB_EPS = 1e-6;

/** The shared edge of two boxes that touch along a line, or null. */
function touching(
  a: Box,
  b: Box,
): { axis: "x" | "z"; line: number; lo: number; hi: number } | null {
  const shared = (lo: number, hi: number): { lo: number; hi: number } | null =>
    hi - lo > CURB_EPS ? { lo, hi } : null;
  for (const [edge, other] of [
    [a.z1, b.z0],
    [a.z0, b.z1],
  ] as const) {
    if (Math.abs(edge - other) > CURB_EPS) continue;
    const span = shared(Math.max(a.x0, b.x0), Math.min(a.x1, b.x1));
    if (span) return { axis: "z", line: edge, ...span };
  }
  for (const [edge, other] of [
    [a.x1, b.x0],
    [a.x0, b.x1],
  ] as const) {
    if (Math.abs(edge - other) > CURB_EPS) continue;
    const span = shared(Math.max(a.z0, b.z0), Math.min(a.z1, b.z1));
    if (span) return { axis: "x", line: edge, ...span };
  }
  return null;
}

/** Each box as an instance in the cells it overlaps. */
function pieces(
  box: Box,
  cells: readonly Cell[],
  out: Instance[],
  m: Partial<Instance>,
): void {
  for (const cell of cells) {
    const p = overlap(box, cell);
    if (!p) continue;
    out.push({
      x: (p.x0 + p.x1) / 2,
      y: 0,
      z: (p.z0 + p.z1) / 2,
      sx: p.x1 - p.x0,
      sy: 0,
      sz: p.z1 - p.z0,
      ...m,
    });
  }
}

/** A raised lip where each sidewalk meets the road beside it: the static pairs
 * of boxes are found once, not on every plan reload. */
const CURB_LIPS: readonly Box[] = (() => {
  const half = 0.12;
  const lips: Box[] = [];
  for (const side of SIDEWALK_BOXES) {
    for (const road of ROAD_SURFACES) {
      const edge = touching(side, road);
      if (!edge) continue;
      lips.push(
        edge.axis === "z"
          ? {
              x0: edge.lo,
              x1: edge.hi,
              z0: edge.line - half,
              z1: edge.line + half,
            }
          : {
              x0: edge.line - half,
              x1: edge.line + half,
              z0: edge.lo,
              z1: edge.hi,
            },
      );
    }
  }
  return lips;
})();

/**
 * Curbs: the raised lip that makes a street read as a street rather than a
 * flat stripe of color. (Crosswalks, manholes and the rest are the kit's
 * models: streetPieces.ts.)
 */
function streetMarks(
  cells: readonly Cell[],
  out: Record<Kind, Instance[]>,
): void {
  for (const lip of CURB_LIPS)
    pieces(lip, cells, out.ledge, { y: 0.11, sy: 0.22, color: CURB_COLOR });
}

/** A venue's sign glow over its door. Sculpted bodies and roofs come
 * entirely from dream models. */
function dreamSign(b: Building, lights: Light[]): void {
  if (!b.sign) return;
  const { front: f, yaw: facingYaw } = facingOf(b);
  const yaw = facingYaw + (f.out1 < 0 ? Math.PI : 0);
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  const x = b.door?.position[0] ?? f.cx + (sin * (f.z1 - f.z0)) / 2;
  const z = b.door?.position[1] ?? f.cz + (cos * (f.z1 - f.z0)) / 2;
  // the venue's name is painted on its facade's sign band (the real city's
  // realFacade.ts); only the glow over its door stays here
  lights.push({
    x: x + sin * 1.2,
    y: 4.8,
    z: z + cos * 1.2,
    color: b.sign.color,
  });
}

/** Turns one lamp or palm prop into its furniture model spot; a lamp also gets
 * its glowing bulb instance, but only within LAMP_RANGE of `from`. */
function propInstances(
  x: number,
  z: number,
  propKind: PropKind,
  out: Record<Kind, Instance[]>,
  spots: FurnitureSpot[],
  from: Vec2,
): void {
  if (propKind === "lamp") {
    spots.push({ kind: "lamp", x, z, yaw: 0, scale: 1 });
    // the post is a model (CityFurniture); this is the bulb glowing in its
    // glass, and it goes with the model (a bulb alone reads as a floating dot)
    if (Math.hypot(x - from[0], z - from[1]) > LAMP_RANGE) return;
    out.lamp.push({
      x,
      // the post stands on the surface (furnitureBaseY), so its bulb rides up with it
      y: 5.05 + surfaceHeightAt(x, z),
      z,
      sx: 0.28,
      sy: 0.34,
      sz: 0.28,
      color: "#ffd08a",
    });
  } else if (propKind === "palm") {
    // the palm is a model (CityFurniture)
    spots.push({
      // two palm models, so a row of palms isn't one palm cloned
      kind: fract(x * 0.73 + z * 0.19) < 0.5 ? "palm" : "palm-2",
      x,
      z,
      yaw: yawAt(x, z),
      scale: 0.9 + 0.2 * fract(x * 0.37 + z * 0.61),
    });
  }
}

const fract = (v: number) => v - Math.floor(v);
/** A fixed turn for the prop at (x, z), so the same palm faces the same way every visit. */
const yawAt = (x: number, z: number) =>
  fract(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) * Math.PI * 2;

/** A street tree at (x, z): a model, size and turn picked from its spot. */
function treeAt(x: number, z: number): TreeSpot {
  const h = (k: number) => {
    const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453;
    return v - Math.floor(v);
  };
  return {
    x,
    z,
    variant:
      isGardenAt(x, z) && h(4) < GARDEN_SHARE
        ? GARDEN_FIRST + Math.floor(h(1) * (TREE_VARIANTS - GARDEN_FIRST))
        : Math.floor(h(1) * GARDEN_FIRST),
    scale: 0.8 + h(2) * 0.4,
    yaw: h(3) * Math.PI * 2,
  };
}

/**
 * The instances for the given cells. A surface or building is drawn only
 * in the cells it overlaps, and a building counts if any of its cells is
 * loaded. Lights are the nearest `lightCount` neon signs to `from`.
 * `bayRange` (m) is how far from `from` a building keeps its detailed
 * sculpted facade (0 means the default 50 m); `groundRange` (m) how far the
 * yards' ground slabs draw; `poleRange` (m) how far utility poles draw.
 */
export function planCity(
  cells: readonly Cell[],
  lightCount: number,
  from: Vec2,
  bayRange = 0,
  /** Legacy infill range; dream buildings use their own skyline distance. */
  _infillRange = Infinity,
  /** Unused since dream buildings replaced infill (kept for callers). */
  groundRange = Infinity,
  /** How far the utility poles are drawn in this view (their lines follow). */
  poleRange = Infinity,
): CityPlan {
  const instances = emptyInstances();
  const lights: Light[] = [];
  const inView = (box: Box) => cells.some((c) => overlap(box, c));

  const surface = (box: Box, style: ReturnType<typeof surfaceStyle>) => {
    for (const cell of cells) {
      const piece = overlap(box, cell);
      if (!piece) continue;
      instances[style.kind].push({
        x: (piece.x0 + piece.x1) / 2,
        y: style.y,
        z: (piece.z0 + piece.z1) / 2,
        sx: piece.x1 - piece.x0,
        sy: style.h,
        sz: piece.z1 - piece.z0,
        color: style.color,
      });
    }
  };
  const SIDEWALK_STYLE = surfaceStyle({ kind: "sidewalk", polygon: [] });
  for (const s of CITY_SURFACES)
    if (s.kind !== "sidewalk") surface(boundsOf(s.polygon), surfaceStyle(s));
  for (const box of CUT_SIDEWALKS) surface(box, SIDEWALK_STYLE);

  laneDashes(cells, instances.lane);
  streetMarks(cells, instances);

  const dream: DreamSpot[] = [];
  for (const b of BUILDINGS) {
    const box = boundsOf(b.footprint);
    const away = distanceToBox(from, box);
    // Small garden cottages fade first; tall landmarks carry the skyline.
    // Scenery past the streamed ground still uses the same sculpted family.
    const horizon = Math.min(280, Math.max(120, b.height * 7));
    if (away > horizon) continue;
    const detailed = inView(box) && away <= VIEW_RADIUS;
    // Overview still needs recognizable street facades at the arrival plaza.
    // Camera zoom no longer strips all architecture to its skyline twin.
    const detailRange = detailed ? (bayRange > 0 ? bayRange : 50) : 0;
    dream.push(...dreamBuilding(b, from, detailRange));
    if (detailed && away < 85) dreamSign(b, lights);
  }

  const loaded = new Set(cells.map((c) => c.key));
  for (const p of STREET_DRESS) {
    if (loaded.has(cellAt(p.at).key)) instances[p.kind].push(p.instance);
  }
  // the yards' slabs, stripes and lanes, out to `groundRange`
  for (const p of YARD_GROUND)
    if (
      Math.hypot(p.at[0] - from[0], p.at[1] - from[1]) <= groundRange &&
      loaded.has(cellAt(p.at).key)
    )
      instances[p.kind].push(p.instance);

  // the poles' lines, where both of a span's poles are drawn (furniture.ts)
  for (const p of wiresWithin(from, poleRange))
    if (loaded.has(cellAt(p.at).key)) instances[p.kind].push(p.instance);

  const trees: TreeSpot[] = [];
  const furniture: FurnitureSpot[] = [];
  for (const f of [...FURNITURE, ...CLUTTER, ...STREET_FURNITURE])
    if (loaded.has(cellAt([f.x, f.z]).key)) furniture.push(f);
  for (const [x, z] of YARD_TREES)
    if (loaded.has(cellAt([x, z]).key)) trees.push(treeAt(x, z));
  for (const prop of PROPS) {
    const [x, z] = prop.position;
    if (cells.some((c) => cellAt([x, z]).key === c.key)) {
      if (prop.kind === "tree") trees.push(treeAt(x, z));
      else propInstances(x, z, prop.kind, instances, furniture, from);
    }
  }

  lights.sort(
    (a, b) =>
      (a.x - from[0]) ** 2 +
      (a.z - from[1]) ** 2 -
      ((b.x - from[0]) ** 2 + (b.z - from[1]) ** 2),
  );
  return {
    dream,
    instances,
    lights: lights.slice(0, Math.max(0, lightCount)),
    trees,
    furniture,
    street: streetPieces(cells),
  };
}

/** Upper bound on triangles the plan draws. */
export function trianglesOf(plan: CityPlan): number {
  return (
    KINDS.reduce(
      (sum, kind) => sum + plan.instances[kind].length * TRIANGLES[kind],
      0,
    ) +
    plan.street.reduce((sum, p) => sum + STREET_TRIANGLES[p.kind], 0) +
    plan.dream.reduce((sum, spot) => sum + dreamTriangles(spot), 0)
  );
}

/** One draw call per kind that has instances, plus the street pieces' two. */
export function drawCallsOf(plan: CityPlan): number {
  return (
    KINDS.filter((kind) => plan.instances[kind].length > 0).length +
    (plan.street.length > 0 ? STREET_DRAW_CALLS : 0) +
    dreamDrawCalls(plan.dream)
  );
}
