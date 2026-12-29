// Where each downloaded car body's wheels sit, and how they turn. The wheels
// are not part of a body's GLB meshes (public/models/cars/): the `tyre` and
// `rim` meshes hold ONE wheel around the origin, axle along x, which the client
// instances four times so each can spin by distance traveled and the front pair
// can steer. Pure data and arithmetic: no three.js, so the tests can read it.

import type { BodyKey } from "./bodies.ts";

/**
 * One body's wheels in meters, in the body's frame (x sideways, y up, z toward
 * the nose); wheels come in mirrored pairs across x = 0. The wheels rest on
 * the road, so a wheel's center is `radius` high.
 */
export type WheelLayout = {
  /** Wheel radius, m. */
  radius: number;
  /** Half the track (the wheel's |x|) at the front and rear axles. */
  frontX: number;
  rearX: number;
  /** The axles' distance along the body (front positive, rear negative). */
  frontZ: number;
  rearZ: number;
};

/** Printed as `CARWHEELS` by art/cars/import.py (scripts/import-cars.sh). */
/** Wheel layout of each car body. */
export const BODY_WHEELS: Readonly<Record<BodyKey, WheelLayout>> = {
  sedan: {
    radius: 0.305,
    frontX: 0.721,
    rearX: 0.722,
    frontZ: 1.468,
    rearZ: -1.309,
  },
  hatch: {
    radius: 0.303,
    frontX: 0.717,
    rearX: 0.717,
    frontZ: 1.119,
    rearZ: -1.322,
  },
  suv: {
    radius: 0.357,
    frontX: 0.788,
    rearX: 0.788,
    frontZ: 1.49,
    rearZ: -1.444,
  },
  coupe: {
    radius: 0.325,
    frontX: 0.761,
    rearX: 0.76,
    frontZ: 1.336,
    rearZ: -1.266,
  },
  sports: {
    radius: 0.318,
    frontX: 0.771,
    rearX: 0.798,
    frontZ: 1.276,
    rearZ: -1.467,
  },
  cop: {
    radius: 0.298,
    frontX: 0.719,
    rearX: 0.718,
    frontZ: 1.412,
    rearZ: -1.24,
  },
  taxi: {
    radius: 0.286,
    frontX: 0.687,
    rearX: 0.687,
    frontZ: 1.352,
    rearZ: -1.19,
  },
  ambulance: {
    radius: 0.414,
    frontX: 0.992,
    rearX: 0.991,
    frontZ: 2.194,
    rearZ: -1.558,
  },
  schoolbus: {
    radius: 0.286,
    frontX: 1.22,
    rearX: 1.306,
    frontZ: 2.923,
    rearZ: -3.26,
  },
};

/**
 * The procedural jeepney's wheels in the same frame as a body's (x sideways, z
 * toward the nose): it is modeled with its nose on +x and its axles on z, so the
 * traffic turns this frame a quarter turn onto the jeepney (Traffic.tsx). The
 * 4 m wheelbase steers its front pair like any car's.
 */
export const JEEPNEY_WHEELS: WheelLayout = {
  radius: 0.36,
  frontX: 0.9,
  rearX: 0.9,
  frontZ: 1.95,
  rearZ: -1.7,
};

/** The front wheels never turn further than this, in radians (about 35 degrees). */
export const MAX_STEER = 0.6;

/**
 * The angle the front wheels are turned for a car that moved `ds` meters
 * (negative in reverse) while its heading changed by `dYaw` radians (positive
 * turns toward +x from +z): the bicycle model's atan(wheelbase * yaw rate /
 * speed), clamped to +-MAX_STEER. Zero when the car is not rolling (under 1 mm
 * moved) or `dYaw` is not finite, so a car turning on a spot or a
 * showroom turntable keeps its wheels straight.
 */
export function steerAngle(
  wheelbase: number,
  dYaw: number,
  ds: number,
): number {
  if (!(Math.abs(ds) > 1e-3) || !Number.isFinite(dYaw)) return 0;
  const wrapped = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
  const angle = Math.atan((wheelbase * wrapped) / ds);
  return Math.max(-MAX_STEER, Math.min(MAX_STEER, angle));
}
