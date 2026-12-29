// Driving your own car on the city's streets. The car keeps to the asphalt:
// a step that would cross a curb slides along it, or stops. Legacy route
// vehicles and events still act as solid obstacles. Pure and deterministic.
// Also holds the saved parked-car record (with validation) and the garage's
// paint and custom-shop options. World coordinates are meters, x east and z
// south. Your car's yaw (CarState, ParkedCar) uses the walker convention: 0
// faces +z and the heading is (sin yaw, cos yaw); the scenery's parked cars
// (PARKED_CARS) use the traffic convention, 0 facing +x.
import {
  stepCar,
  type CarImpact,
  type CarInput,
  type CarSpec,
  type CarState,
} from "../../driving/car.ts";
import { pointInPolygon, type Vec2 } from "../../core/walk.ts";
import { ROAD_EDGES, roadRect, rect } from "../layout.ts";
import { GAS_STATIONS, islandsOf, apronOf, SIDEWALK } from "./gasStations.ts";
import { PARKED_CARS, HOME_PARKING } from "../street/dressing.ts";
import { BODY_LENGTH } from "../../driving/bodies.ts";
import { BODY_WHEELS } from "../../driving/wheels.ts";
import {
  overlapDepth,
  sweepBoxHits,
  type CarFootprint,
} from "../../driving/crash.ts";

export { HOME_PARKING };

/** The scenery's parked cars as oriented footprints (yaw turned a quarter
 * circle from the traffic convention to the box convention; the half width
 * is the wheel half-track plus a 0.17 m fender pad). */
const PARKED_BODIES: readonly CarFootprint[] = PARKED_CARS.map((car) => ({
  x: car.x,
  z: car.z,
  yaw: car.yaw + Math.PI / 2,
  halfWidth:
    Math.max(BODY_WHEELS[car.body].frontX, BODY_WHEELS[car.body].rearX) + 0.17,
  halfLength: BODY_LENGTH[car.body] / 2,
}));

// These probes are used synchronously by the fixed-tick collision check.
const previousFootprint: CarFootprint = {
  x: 0,
  z: 0,
  yaw: 0,
  halfWidth: 0,
  halfLength: 0,
};
const nextFootprint: CarFootprint = { ...previousFootprint };

/** Whether the move from `from` to `to` clears every parked car: false if it
 * would hit one (and then `normal`, when given, holds the contact normal of
 * the hit). Parked cars are solid, including their bumpers. A legacy save
 * already intersecting scenery may still move out of it. */
export function parkedMoveFits(
  spec: Pick<CarSpec, "width" | "length">,
  from: CarState,
  to: CarState,
  normal?: { x: number; z: number },
): boolean {
  const [x, z] = from.position;
  const dx = to.position[0] - x;
  const dz = to.position[1] - z;
  const yawDelta = Math.atan2(
    Math.sin(to.yaw - from.yaw),
    Math.cos(to.yaw - from.yaw),
  );
  if (dx === 0 && dz === 0 && yawDelta === 0) return true;

  const halfWidth = spec.width / 2;
  const halfLength = spec.length / 2;
  const radius = Math.hypot(halfWidth, halfLength);
  // Bound each substep by the travel of the farthest corner, so a long
  // traffic displacement cannot skip through an entire parked body.
  const steps = Math.max(
    1,
    Math.ceil(
      (Math.hypot(dx, dz) + radius * Math.abs(yawDelta)) / (halfWidth / 2),
    ),
  );
  const previous = previousFootprint;
  previous.x = x;
  previous.z = z;
  previous.yaw = from.yaw;
  previous.halfWidth = halfWidth;
  previous.halfLength = halfLength;
  const next = nextFootprint;
  next.halfWidth = halfWidth;
  next.halfLength = halfLength;
  const minX = Math.min(x, to.position[0]);
  const maxX = Math.max(x, to.position[0]);
  const minZ = Math.min(z, to.position[1]);
  const maxZ = Math.max(z, to.position[1]);

  for (const parked of PARKED_BODIES) {
    // Cheap rejection against the entire path before checking oriented boxes.
    const reach = radius + parked.halfWidth + parked.halfLength;
    if (
      parked.x < minX - reach ||
      parked.x > maxX + reach ||
      parked.z < minZ - reach ||
      parked.z > maxZ + reach
    )
      continue;
    let depth = overlapDepth(previous, parked);
    if (depth === 0) {
      // Continuous conservative advancement detects glancing corner clips
      // across both translation and yaw with zero missed substeps.
      if (sweepBoxHits(previous, dx, dz, yawDelta, parked, normal))
        return false;
      continue;
    }
    // Legacy saved overlap: keep bounded substep checks so an already-stuck
    // car can back out cleanly without traversing through the parked body.
    let distanceSquared = (x - parked.x) ** 2 + (z - parked.z) ** 2;
    for (let i = 1; i <= steps; i++) {
      const fraction = i / steps;
      next.x = x + dx * fraction;
      next.z = z + dz * fraction;
      next.yaw = from.yaw + yawDelta * fraction;
      const overlap = overlapDepth(next, parked, normal);
      if (overlap > depth + 1e-9) return false;
      const nextDistanceSquared =
        (next.x - parked.x) ** 2 + (next.z - parked.z) ** 2;
      // A side overlap can have constant penetration even while the player
      // drives lengthwise into the parked car. Only permit that plateau if
      // the centers are moving apart, so an old save can escape its overlap.
      if (
        overlap > 1e-9 &&
        overlap >= depth - 1e-9 &&
        nextDistanceSquared <= distanceSquared
      )
        return false;
      depth = overlap;
      distanceSquared = nextDistanceSquared;
    }
  }
  return true;
}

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

/** Drivable rectangles per car half width, built on first use. */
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

/** Whether an off-axis collision move fits within the same road and pump
 * walls: `p` is the car's new center and `radius` how far it reaches. */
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

/** Reusable output for a parked-car hit: the contact normal (x, z) and the
 * speed in m/s the car was carrying into it (0 when there was no hit). */
export type ParkedImpact = { x: number; z: number; speed: number };

/**
 * One fixed tick on the city streets. `traffic` contains route-vehicle and event-car obstacle points.
 * Off the asphalt, the move slides along the curb (keeping 70% of its speed)
 * or stops dead. A traffic point within a car's half width plus 2.2 m shoves
 * the car back out and rebounds it at a quarter of its speed. A parked car in
 * the way cancels the move: the car stays put at speed 0, and `impact` (when
 * given) reports the speed it hit at. `roadImpact` accumulates the speed lost
 * (deltaV, m/s).
 */
export function stepCityCar(
  spec: CarSpec,
  state: CarState,
  input: CarInput,
  traffic: readonly Vec2[] = [],
  impact?: ParkedImpact,
  roadImpact?: CarImpact,
): CarState {
  if (impact) impact.speed = 0;
  const half = spec.width / 2;
  const next = stepCar(spec, state, input, ISLANDS, roadImpact);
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
  if (roadImpact) roadImpact.deltaV += Math.abs(next.speed - out.speed);
  const reach = half + TRAFFIC_RADIUS;
  for (const [tx, tz] of traffic) {
    const dx = out.position[0] - tx;
    const dz = out.position[1] - tz;
    const d = Math.hypot(dx, dz);
    if (d >= reach || d < 1e-6) continue;
    if (roadImpact) roadImpact.deltaV += Math.abs(out.speed * 1.25);
    // pushed back out to touching, and the hit soaks up most of the speed
    out = {
      ...out,
      position: [tx + (dx / d) * reach, tz + (dz / d) * reach],
      speed: -out.speed * 0.25,
    };
  }
  if (!parkedMoveFits(spec, state, out, impact)) {
    if (impact)
      impact.speed = Math.max(
        0,
        out.speed *
          (Math.sin(out.yaw) * impact.x + Math.cos(out.yaw) * impact.z),
      );
    return { ...state, speed: 0 };
  }
  return out;
}

/** Where you step out: 2.2 m off the car's left side. */
export function exitPoint(state: CarState): Vec2 {
  const [x, z] = state.position;
  // left of heading (sin yaw, cos yaw) is (cos yaw, -sin yaw)
  return [x + Math.cos(state.yaw) * 2.2, z - Math.sin(state.yaw) * 2.2];
}

/** Your car as saved: which model, its paint (CSS hex), where it stands
 * ([x, z] meters) and its yaw (walker convention, radians). */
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

/** Type guard: a finite number. */
const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

/** A saved parked car, or null to park at home. Saves are untrusted: the id
 * must pass `known`, the color must be "#rrggbb", the position finite and
 * on the asphalt, fuel is clamped to 0..1 (missing means full) and damage to
 * 0..1; an unknown custom-shop part is dropped. */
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

/** Restore damage (0..1, keyed by car id) only for cars in the validated
 * `garage`; zero, non-numeric or unknown entries are dropped. */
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

/** Paint colors on offer for your car (`id` is the CSS hex color). */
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

/** Window tint, as how dark the glass is (`shade` 0 clear to 1 black); the first is stock. */
export const TINTS = [
  { id: "clear", label: "Clear windows", shade: 0 },
  { id: "smoke", label: "Smoked windows", shade: 0.55 },
  { id: "limo", label: "Limo tint", shade: 0.9 },
] as const;
