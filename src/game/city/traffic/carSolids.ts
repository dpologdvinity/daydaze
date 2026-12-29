// Vehicle solid volumes: OBB yaw normalization (traffic yaw 0 = +x to OBB
// yaw 0 = +z), tiered hood/cabin/trunk colliders for climbing, and static
// parked car solids for the city. Pure; no React or three.js. Coordinates are
// world meters, x east and z south. Two yaw conventions meet here: traffic and
// parked cars use 0 = facing +x (heading (cos yaw, -sin yaw)), while an OBB
// (oriented box) and walkers use 0 = facing +z (heading (sin yaw, cos yaw)),
// so every car's yaw is turned by a quarter circle before it becomes a box.

import { BODY_LENGTH, type BodyKey } from "../../driving/bodies.ts";
import { BODY_WHEELS } from "../../driving/wheels.ts";
import {
  CLIMB_MAX_HEIGHT,
  type SolidShape,
  type SolidVolume,
} from "../../core/solids.ts";
import { PARKED_CARS } from "../street/dressing.ts";
import { ROAD_HEIGHT } from "../buildings/ground.ts";
import { CAR_HEIGHTS } from "../solidDimensions.ts";

/** Procedural jeepney length in meters, matching `VEHICLE_LENGTH.jeepney`. */
const JEEPNEY_LENGTH = 5.6;
/** Procedural jeepney half-width in meters, matching `traffic.ts`. */
const JEEPNEY_HALF_WIDTH = 1.05;
/** Tire-and-fender overhang added to wheel half-track, matching `traffic.ts`. */
const WHEEL_TO_BODY_PAD = 0.17;
/** Minimum longitudinal tier thickness in meters before emitting a trunk OBB. */
const MIN_TIER_LENGTH = 0.05;
/** Traffic/parked yaw 0 faces +x; OBB yaw 0 faces +z (matching `trafficBodies.ts` NOSE). */
const NOSE_OFFSET = Math.PI / 2;

/** An oriented box on the ground plane: center (cx, cz), half-extents hx
 * (across the body) and hz (along it), and the OBB yaw; mutable so pooled
 * slots can be rewritten each frame. */
type MutableObb = {
  readonly kind: "obb";
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  yaw: number;
};

/** A solid volume whose fields can be rewritten in place (the pooled form of
 * a SolidVolume with an OBB shape); `baseY` and `topY` are world heights in meters. */
type MutableCarSolid = {
  id: string;
  readonly shape: MutableObb;
  baseY: number;
  topY: number;
  readonly role: "solid";
  climbable: boolean;
};

/** Reusable slot objects per output buffer: the pool's index i backs
 * `out[i]`, so a caller that clears `out.length = 0` each frame reuses them. */
const slotPools = new WeakMap<SolidVolume[], MutableCarSolid[]>();

/** Half the body's length in meters (along its heading). */
function carHalfLength(body: BodyKey | "jeepney"): number {
  return (body === "jeepney" ? JEEPNEY_LENGTH : BODY_LENGTH[body]) / 2;
}

/** Half the body's width in meters: the wider wheel half-track plus a fender pad. */
function carHalfWidth(body: BodyKey | "jeepney"): number {
  if (body === "jeepney") return JEEPNEY_HALF_WIDTH;
  const wheels = BODY_WHEELS[body];
  return Math.max(wheels.frontX, wheels.rearX) + WHEEL_TO_BODY_PAD;
}

/** Writes one box into pool slot `idx` (creating it on first use) and appends
 * it to `out`. `idx` must equal the box's position in `out`. */
function writeObbSlot(
  out: SolidVolume[],
  pool: MutableCarSolid[],
  idx: number,
  id: string,
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  yaw: number,
  baseY: number,
  topY: number,
  climbable: boolean,
): void {
  let slot = pool[idx];
  if (slot) {
    slot.id = id;
    slot.shape.cx = cx;
    slot.shape.cz = cz;
    slot.shape.hx = hx;
    slot.shape.hz = hz;
    slot.shape.yaw = yaw;
    slot.baseY = baseY;
    slot.topY = topY;
    slot.climbable = climbable;
  } else {
    slot = {
      id,
      shape: { kind: "obb", cx, cz, hx, hz, yaw },
      baseY,
      topY,
      role: "solid",
      climbable,
    };
    pool[idx] = slot;
  }
  out.push(slot);
}

/**
 * Single full-length OBB for a vehicle at `(x, z)` with traffic/parked `yaw`
 * (`0` faces `+x`, matching `traffic.ts` forward `(cos(yaw), -sin(yaw))`),
 * normalized to walk/OBB yaw (`0` faces `+z`).
 */
export function carObb(
  x: number,
  z: number,
  yaw: number,
  body: BodyKey | "jeepney",
): SolidShape {
  return {
    kind: "obb",
    cx: x,
    cz: z,
    hx: carHalfWidth(body),
    hz: carHalfLength(body),
    yaw: yaw + NOSE_OFFSET,
  };
}

/**
 * Appends tiered solid volumes (hood, cabin, and trunk when non-zero; or one
 * tall box for `ambulance`, `schoolbus`, and `jeepney`) to `out` and returns
 * the number of volumes written. Reuses per-buffer slot objects when callers
 * clear `out.length = 0` between frames (zero allocations after warmup).
 * `yaw` is the traffic yaw, `baseY` the surface the car stands on (meters)
 * and the tier heights come from CAR_HEIGHTS. The hood and trunk are
 * climbable only when low enough to step onto (CLIMB_MAX_HEIGHT); the cabin
 * is always climbable, since a walker gets onto it from the hood or trunk.
 */
export function carTierSolids(
  id: string,
  x: number,
  z: number,
  yaw: number,
  body: BodyKey | "jeepney",
  baseY: number,
  out: SolidVolume[],
): number {
  let pool = slotPools.get(out);
  if (!pool) {
    pool = [];
    slotPools.set(out, pool);
  }
  const start = out.length;
  const profile = CAR_HEIGHTS[body];
  const obbYaw = yaw + NOSE_OFFSET;
  const hx = carHalfWidth(body);
  const halfLen = carHalfLength(body);

  if (profile.boxOnly || body === "jeepney") {
    const topY = baseY + profile.roofY;
    writeObbSlot(
      out,
      pool,
      start,
      id,
      x,
      z,
      hx,
      halfLen,
      obbYaw,
      baseY,
      topY,
      topY - baseY <= CLIMB_MAX_HEIGHT,
    );
    return 1;
  }

  // Forward unit vector matching `trafficBodies.ts` (`yaw + PI/2` on body `+z`).
  const fx = Math.sin(obbYaw);
  const fz = Math.cos(obbYaw);
  let written = 0;

  // Hood at front (+z in body frame).
  const hoodHz = profile.hoodLen / 2;
  const hoodLocalZ = halfLen - hoodHz;
  writeObbSlot(
    out,
    pool,
    start + written,
    `${id}-hood`,
    x + fx * hoodLocalZ,
    z + fz * hoodLocalZ,
    hx,
    hoodHz,
    obbYaw,
    baseY,
    baseY + profile.hoodY,
    profile.hoodY <= CLIMB_MAX_HEIGHT,
  );
  written++;

  // Cabin immediately behind the hood.
  const cabinHz = profile.cabinLen / 2;
  const cabinLocalZ = halfLen - profile.hoodLen - cabinHz;
  writeObbSlot(
    out,
    pool,
    start + written,
    `${id}-cabin`,
    x + fx * cabinLocalZ,
    z + fz * cabinLocalZ,
    hx,
    cabinHz,
    obbYaw,
    baseY,
    baseY + profile.roofY,
    true,
  );
  written++;

  // Trunk behind the cabin when the body has one (`sports` has 0).
  const trunkLen = halfLen * 2 - profile.hoodLen - profile.cabinLen;
  if (trunkLen > MIN_TIER_LENGTH) {
    const trunkHz = trunkLen / 2;
    const trunkLocalZ = -halfLen + trunkHz;
    writeObbSlot(
      out,
      pool,
      start + written,
      `${id}-trunk`,
      x + fx * trunkLocalZ,
      z + fz * trunkLocalZ,
      hx,
      trunkHz,
      obbYaw,
      baseY,
      baseY + profile.trunkY,
      profile.trunkY <= CLIMB_MAX_HEIGHT,
    );
    written++;
  }

  return written;
}

/** Builds the tiered solids for every parked car once, at road height. */
function buildParkedCarSolids(): readonly SolidVolume[] {
  const out: SolidVolume[] = [];
  for (let i = 0; i < PARKED_CARS.length; i++) {
    const car = PARKED_CARS[i];
    carTierSolids(
      `parked-${i}-${car.body}`,
      car.x,
      car.z,
      car.yaw,
      car.body,
      ROAD_HEIGHT,
      out,
    );
  }
  return out;
}

/** Static tiered solid volumes for every curb and lot parked car on the roads. */
export const PARKED_CAR_SOLIDS: readonly SolidVolume[] = buildParkedCarSolids();
