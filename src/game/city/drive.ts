// Driving your own car on the city's streets. The car keeps to the asphalt:
// a step that would cross a curb slides along it, or stops. Legacy route vehicles and events still act as solid obstacles. Pure and deterministic.
import {
  stepCar,
  type CarInput,
  type CarSpec,
  type CarState,
} from "../driving/car.ts";
import { pointInPolygon, type Vec2 } from "../walk.ts";
import {
  circleVsSolidMtv,
  queryNearbySolids,
  type MtvResult,
  type SolidVolume,
} from "../solids.ts";
import { carObb } from "./carSolids.ts";
import { PARKED_CARS } from "./dressing.ts";
import { ROAD_EDGES, roadRect, rect } from "./layout.ts";
import { GAS_STATIONS, islandsOf, apronOf, SIDEWALK } from "./gasStations.ts";

/** The player's car waits here until it's first driven: the avenue's curb by
 * Downtown's square, nose east. */
export const HOME_PARKING: { at: Vec2; yaw: number } = {
  at: [14, 5.4],
  yaw: Math.PI / 2,
};

/** How near (meters) you must stand to get in. */
export const REACH = 4;

/** Each road's asphalt, kept a car's half width inside the curbs (but not
 * shortened at its ends, so junctions stay joined). */
function driveRects(halfWidth: number): Vec2[][] {
  const roads = ROAD_EDGES.map((edge) => {
    const r = roadRect(edge);
    const xs = r.map((p) => p[0]);
    const zs = r.map((p) => p[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const z0 = Math.min(...zs);
    const z1 = Math.max(...zs);
    // a road runs along its longer side
    return x1 - x0 >= z1 - z0
      ? rect(x0, z0 + halfWidth, x1, z1 - halfWidth)
      : rect(x0 + halfWidth, z0, x1 - halfWidth, z1);
  });
  // a gas station's forecourt, from the curb in, a car's half width clear of
  // the mini-mart and the lot's ends
  const stations = GAS_STATIONS.map((s) => {
    const r = apronOf(s);
    const xs = r.map((p) => p[0]);
    const zs = r.map((p) => p[1]);
    const inner = s.side > 0 ? Math.max(...xs) : Math.min(...xs);
    // reaching back into the street, so the driveway joins the lane
    const street = s.street - s.side * SIDEWALK;
    return rect(
      Math.min(street, inner - s.side * halfWidth),
      Math.min(...zs) + halfWidth,
      Math.max(street, inner - s.side * halfWidth),
      Math.max(...zs) - halfWidth,
    );
  });
  return [...roads, ...stations];
}

/** The pump islands a car can't drive through. */
const ISLANDS: readonly Vec2[][] = GAS_STATIONS.flatMap(islandsOf);

const rectsFor = new Map<number, Vec2[][]>();

/** Whether a car `halfWidth` wide centered at `p` is on the road. */
export function onRoad(p: Vec2, halfWidth: number): boolean {
  let rects = rectsFor.get(halfWidth);
  if (!rects) {
    rects = driveRects(halfWidth);
    rectsFor.set(halfWidth, rects);
  }
  for (const r of rects) if (pointInPolygon(r, p)) return true;
  return false;
}

/** Whether an off-axis collision move fits within the same road and pump walls. */
export function collisionMoveFits(p: Vec2, radius: number): boolean {
  if (!onRoad(p, radius)) return false;
  for (const island of ISLANDS) {
    const [a, , b] = island;
    const dx = Math.max(
      Math.min(a[0], b[0]) - p[0],
      p[0] - Math.max(a[0], b[0]),
      0,
    );
    const dz = Math.max(
      Math.min(a[1], b[1]) - p[1],
      p[1] - Math.max(a[1], b[1]),
      0,
    );
    if (dx * dx + dz * dz < radius * radius) return false;
  }
  return true;
}

/** Traffic cars count as circles this wide (meters) around their centers. */
const TRAFFIC_RADIUS = 2.2;

/** Static full-length OBB solid per parked car, built from shared `carObb`. */
const PARKED_CAR_OBB_SOLIDS: readonly SolidVolume[] = PARKED_CARS.map(
  (car, i) => ({
    id: `parked-car-${i}`,
    shape: carObb(car.x, car.z, car.yaw, car.body),
    baseY: 0,
    topY: 2,
    role: "solid",
    climbable: false,
  }),
);
const NO_DYNAMICS: readonly SolidVolume[] = [];
const _nearbyParked: SolidVolume[] = [];
const _mtv: MtvResult = { x: 0, z: 0, depth: 0 };
const _prevMtv: MtvResult = { x: 0, z: 0, depth: 0 };

/**
 * One fixed tick on the city streets. `traffic` contains route-vehicle and event-car obstacle points.
 * Off the asphalt, the move slides along the curb or stops dead.
 */
export function stepCityCar(
  spec: CarSpec,
  state: CarState,
  input: CarInput,
  traffic: readonly Vec2[] = [],
): CarState {
  const half = spec.width / 2;
  const next = stepCar(spec, state, input, ISLANDS);
  let out: CarState;
  if (onRoad(next.position, half)) out = next;
  else {
    const [x0, z0] = state.position;
    const [x1, z1] = next.position;
    const alongX: Vec2 = [x1, z0];
    const alongZ: Vec2 = [x0, z1];
    if (x1 !== x0 && onRoad(alongX, half))
      out = { ...next, position: alongX, speed: next.speed * 0.7 };
    else if (z1 !== z0 && onRoad(alongZ, half))
      out = { ...next, position: alongZ, speed: next.speed * 0.7 };
    else out = { ...next, position: state.position, speed: 0 };
  }
  const reach = half + TRAFFIC_RADIUS;
  for (const [tx, tz] of traffic) {
    const dx = out.position[0] - tx;
    const dz = out.position[1] - tz;
    const d = Math.hypot(dx, dz);
    if (d >= reach || d < 1e-6) continue;
    // pushed back out to touching, and the hit soaks up most of the speed
    out = {
      ...out,
      position: [tx + (dx / d) * reach, tz + (dz / d) * reach],
      speed: -out.speed * 0.25,
    };
  }
  const [px0, pz0] = state.position;
  queryNearbySolids(
    PARKED_CAR_OBB_SOLIDS,
    NO_DYNAMICS,
    out.position[0],
    out.position[1],
    half,
    _nearbyParked,
  );
  for (let i = 0; i < _nearbyParked.length; i++) {
    const parked = _nearbyParked[i];
    if (!circleVsSolidMtv(out.position[0], out.position[1], half, parked, _mtv))
      continue;
    // Skip parked cars already overlapped at tick start (e.g. HOME_PARKING
    // overlapping a curb hatch) so the car can escape instead of getting stuck.
    if (circleVsSolidMtv(px0, pz0, half, parked, _prevMtv)) continue;
    const pushed: Vec2 = [
      out.position[0] + _mtv.x * _mtv.depth,
      out.position[1] + _mtv.z * _mtv.depth,
    ];
    if (onRoad(pushed, half)) {
      out = { ...out, position: pushed, speed: -out.speed * 0.25 };
    } else {
      out = { ...out, position: state.position, speed: 0 };
    }
  }
  return out;
}

/** Where you step out: a couple of meters off the car's left side. */
export function exitPoint(state: CarState): Vec2 {
  const [x, z] = state.position;
  // left of heading (sin yaw, cos yaw) is (cos yaw, -sin yaw)
  return [x + Math.cos(state.yaw) * 2.2, z - Math.sin(state.yaw) * 2.2];
}

export type ParkedCar = {
  id: string;
  color: string;
  at: Vec2;
  yaw: number;
  /** The tank, 0 (empty) to 1 (full). */
  fuel: number;
  /** Cumulative collision damage, 0..1. */
  damage?: number;
  /** Custom-shop touches, as ids from RIMS, UNDERGLOWS, TINTS and WRAPS; a
   * car without them has the stock look (chrome, no glow, clear, plain). */
  rims?: string;
  glow?: string;
  tint?: string;
  wrap?: string;
};

const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

/** A saved parked car, or null to park at home. Saves are untrusted. */
export function cleanParkedCar(
  value: unknown,
  known: (id: string) => boolean,
): ParkedCar | null {
  if (typeof value !== "object" || value === null) return null;
  const f = new Map<string, unknown>(Object.entries(value));
  const id = f.get("id");
  const color = f.get("color");
  const at = f.get("at");
  const yaw = f.get("yaw");
  const fuel = f.get("fuel");
  if (typeof id !== "string" || !known(id)) return null;
  if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) return null;
  if (!Array.isArray(at) || at.length !== 2) return null;
  const x: unknown = at[0];
  const z: unknown = at[1];
  if (!isNum(x) || !isNum(z) || !isNum(yaw)) return null;
  // a car saved off the asphalt (an old layout) goes back home
  if (!onRoad([x, z], 0.5)) return null;
  // saves from before gas stations have a full tank
  const tank = isNum(fuel) ? Math.min(1, Math.max(0, fuel)) : 1;
  const car: ParkedCar = { id, color, at: [x, z], yaw, fuel: tank };
  const damage = f.get("damage");
  if (isNum(damage) && damage > 0) car.damage = Math.min(1, damage);
  // an unknown mod is dropped, so the car keeps its stock part
  for (const [key, list] of [
    ["rims", RIMS],
    ["glow", UNDERGLOWS],
    ["tint", TINTS],
    ["wrap", WRAPS],
  ] as const) {
    const mod = f.get(key);
    if (typeof mod === "string" && list.some((m) => m.id === mod))
      car[key] = mod;
  }
  return car;
}

/** Restore damage only for cars in the validated garage. */
export function cleanGarageDamage(
  value: unknown,
  garage: readonly string[],
): Record<string, number> {
  const damage: Record<string, number> = {};
  if (typeof value !== "object" || value === null) return damage;
  const fields = new Map<string, unknown>(Object.entries(value));
  for (const id of garage) {
    const amount = fields.get(id);
    if (isNum(amount) && amount > 0) damage[id] = Math.min(1, amount);
  }
  return damage;
}

/** Your car as saved, or the starter sedan waiting at the home spot. */
export function parkedOrHome(car: ParkedCar | null): ParkedCar {
  return (
    car ?? {
      id: "quill-lite",
      color: "#ff4fb3",
      at: HOME_PARKING.at,
      yaw: HOME_PARKING.yaw,
      fuel: 1,
    }
  );
}

/** Paint colors on offer for your car. */
export const CAR_PAINTS: readonly { id: string; label: string }[] = [
  { id: "#ff4fb3", label: "Bubblegum pink" },
  { id: "#141018", label: "Midnight black" },
  { id: "#f4f4f8", label: "Pearl white" },
  { id: "#c8102e", label: "Candy red" },
  { id: "#3a6bff", label: "Electric blue" },
  { id: "#9b5cff", label: "Grape" },
  { id: "#3fe0d0", label: "Teal" },
  { id: "#ffd84f", label: "Sunshine yellow" },
  { id: "#c0c0c8", label: "Silver" },
  { id: "#ff8a3d", label: "Tangerine" },
];

/** The custom-shop part of a parked car. */
export type CarMods = Pick<ParkedCar, "rims" | "glow" | "tint" | "wrap">;

/** Just the mods a car has, to carry over when it's re-parked. */
export function modsOf({ rims, glow, tint, wrap }: CarMods): CarMods {
  return {
    ...(rims && { rims }),
    ...(glow && { glow }),
    ...(tint && { tint }),
    ...(wrap && { wrap }),
  };
}

/** Rim finishes; the first is stock. */
export const RIMS = [
  { id: "chrome", label: "Chrome rims", color: "#d4d8e4" },
  { id: "black", label: "Gloss black rims", color: "#18161c" },
  { id: "gold", label: "Gold rims", color: "#d9a93a" },
  { id: "pink", label: "Pink rims", color: "#ff6fc4" },
] as const;

/** Neon under the car; the first is none. */
export const UNDERGLOWS = [
  { id: "none", label: "No underglow", color: null },
  { id: "pink", label: "Pink underglow", color: "#ff3fb0" },
  { id: "cyan", label: "Cyan underglow", color: "#3fe8ff" },
  { id: "purple", label: "Purple underglow", color: "#9b5cff" },
  { id: "green", label: "Green underglow", color: "#4dff8a" },
] as const;

/** Vinyl wraps over the paint, drawn by pattern in CarMesh; the first is
 * plain paint. */
export const WRAPS = [
  { id: "none", label: "No wrap", color: null },
  { id: "stripes", label: "Racing stripes", color: "#f4f4f8" },
  { id: "black-stripes", label: "Black racing stripes", color: "#141018" },
  { id: "checker", label: "Checkered", color: "#141018" },
  { id: "two-tone", label: "Two-tone", color: "#141018" },
] as const;

/** Window tint, as how dark the glass is; the first is stock. */
export const TINTS = [
  { id: "clear", label: "Clear windows", shade: 0 },
  { id: "smoke", label: "Smoked windows", shade: 0.55 },
  { id: "limo", label: "Limo tint", shade: 0.9 },
] as const;
