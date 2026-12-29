// Bumper cars: a walled 24 m x 16 m arena, chasing bots and equal-mass bounces
// between cars. Each real knock (closing faster than HIT_SPEED) counts a hit
// for both cars. Pure. Used by session.ts' bumper game; the arena is in its own
// local space, centered on [0, 0] (the room places it at layout.ts ARENA_ORIGIN).
// Car yaw 0 faces +z (south), and positions are [x, z] meters.

import type { Vec2 } from "../core/walk.ts";
import { stepCar, type CarInput, type CarState } from "../driving/car.ts";
import { BUMPER_CAR } from "../driving/roster.ts";

/** Arena half extents along x and z, and wall slab thickness, meters (24 m x 16 m floor). */
const HALF_X = 12;
const HALF_Z = 8;
const THICK = 3;
/** Bounciness of a car-to-car collision: 1 is perfectly elastic. */
const RESTITUTION = 0.8;
/** Closing speed (m/s) a collision needs before it counts as a bump. */
const HIT_SPEED = 0.5;
/** Car-to-car collision radius, meters: half the body width plus 0.1 m slack. */
const RADIUS = BUMPER_CAR.width / 2 + 0.1;

// shortcut: square corners, not rounded; round them if the scene wants softer corners.
/**
 * The bumper arena: four wall slabs (polygons, outside the floor, given as
 * south, north, east, west) around a floor of `size` [x, z] meters, centered on
 * the origin. The walls are what stepCar collides against.
 */
export const ARENA: { walls: readonly (readonly Vec2[])[]; size: Vec2 } = {
  size: [HALF_X * 2, HALF_Z * 2],
  walls: [
    [
      [-HALF_X - THICK, HALF_Z],
      [HALF_X + THICK, HALF_Z],
      [HALF_X + THICK, HALF_Z + THICK],
      [-HALF_X - THICK, HALF_Z + THICK],
    ],
    [
      [-HALF_X - THICK, -HALF_Z - THICK],
      [HALF_X + THICK, -HALF_Z - THICK],
      [HALF_X + THICK, -HALF_Z],
      [-HALF_X - THICK, -HALF_Z],
    ],
    [
      [HALF_X, -HALF_Z],
      [HALF_X + THICK, -HALF_Z],
      [HALF_X + THICK, HALF_Z],
      [HALF_X, HALF_Z],
    ],
    [
      [-HALF_X - THICK, -HALF_Z],
      [-HALF_X, -HALF_Z],
      [-HALF_X, HALF_Z],
      [-HALF_X - THICK, HALF_Z],
    ],
  ],
};

/**
 * One car in the arena; `hits` counts the bumps it has been in (both cars get
 * a hit per real knock).
 */
export type Bumper = {
  id: string;
  state: CarState;
  isPlayer: boolean;
  hits: number;
  /**
   * Most recent scored bump, in arena space: the `tick` it happened, `x`/`z` a
   * unit vector pointing away from the other car (the way this car is shoved)
   * and `speed` the m/s change along it. When several bumps land in one tick,
   * the strongest wins. Absent until the first hit.
   */
  impact?: { tick: number; x: number; z: number; speed: number };
};

/**
 * Chase the nearest other car with a slow weave; `index` offsets the weave so
 * bots do not move in step. With nobody else in the arena it just wanders.
 * Steer is clamped to -1..1.
 */
function botInput(
  self: Bumper,
  all: readonly Bumper[],
  index: number,
  tick: number,
): CarInput {
  let target: Bumper | null = null;
  let best = Infinity;
  for (const other of all) {
    if (other === self) continue;
    const d = Math.hypot(
      other.state.position[0] - self.state.position[0],
      other.state.position[1] - self.state.position[1],
    );
    if (d < best) {
      best = d;
      target = other;
    }
  }
  // Wander: a slow per-car weave on top of chasing the nearest car.
  // (0.03 rad per tick is a ~210-tick cycle; 0.6 caps the weave at 60% steer.)
  const weave = Math.sin(tick * 0.03 + index * 1.7) * 0.6;
  if (!target) return { throttle: 0.8, brake: 0, steer: weave };
  const want = Math.atan2(
    target.state.position[0] - self.state.position[0],
    target.state.position[1] - self.state.position[1],
  );
  const diff = Math.atan2(
    Math.sin(want - self.state.yaw),
    Math.cos(want - self.state.yaw),
  );
  return {
    throttle: 1,
    brake: 0,
    steer: Math.max(-1, Math.min(1, diff * 2 + weave)),
  };
}

/** Keeps a car's center far enough inside the floor for its radius. */
function clampInside(p: Vec2): Vec2 {
  return [
    Math.max(-HALF_X + RADIUS, Math.min(HALF_X - RADIUS, p[0])),
    Math.max(-HALF_Z + RADIUS, Math.min(HALF_Z - RADIUS, p[1])),
  ];
}

/**
 * One fixed tick: drive every car, then bounce overlapping pairs apart. The
 * player's input drives the `isPlayer` car and bots chase. Returns new Bumper
 * objects; `cars` is not mutated. `tick` seeds the bots' weave and stamps hits.
 */
export function stepBumpers(
  cars: readonly Bumper[],
  playerInput: CarInput,
  tick: number,
): readonly Bumper[] {
  const next = cars.map((car, i) => ({
    ...car,
    state: stepCar(
      BUMPER_CAR,
      car.state,
      car.isPlayer ? playerInput : botInput(car, cars, i, tick),
      ARENA.walls,
    ),
  }));
  // Three relaxation passes so a car squeezed between two others or a wall
  // still ends up separated.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < next.length; i++) {
      for (let j = i + 1; j < next.length; j++) {
        const a = next[i];
        const b = next[j];
        const dx = b.state.position[0] - a.state.position[0];
        const dz = b.state.position[1] - a.state.position[1];
        const d = Math.hypot(dx, dz);
        if (d >= 2 * RADIUS) continue;
        // Unit normal from a to b (arbitrary +x if the centers coincide).
        const n: Vec2 = d > 1e-9 ? [dx / d, dz / d] : [1, 0];
        const fa: Vec2 = [Math.sin(a.state.yaw), Math.cos(a.state.yaw)];
        const fb: Vec2 = [Math.sin(b.state.yaw), Math.cos(b.state.yaw)];
        const va: Vec2 = [fa[0] * a.state.speed, fa[1] * a.state.speed];
        const vb: Vec2 = [fb[0] * b.state.speed, fb[1] * b.state.speed];
        // Relative velocity along n: negative means the cars are approaching.
        const closing = (vb[0] - va[0]) * n[0] + (vb[1] - va[1]) * n[1];
        let sa = a.state.speed;
        let sb = b.state.speed;
        let ha = a.hits;
        let hb = b.hits;
        let impactA = a.impact;
        let impactB = b.impact;
        if (closing < 0) {
          // Equal masses: exchange the normal component with restitution.
          const k = (-(1 + RESTITUTION) * closing) / 2;
          const nva: Vec2 = [va[0] - k * n[0], va[1] - k * n[1]];
          const nvb: Vec2 = [vb[0] + k * n[0], vb[1] + k * n[1]];
          const cap = BUMPER_CAR.topSpeed;
          sa = Math.max(-cap, Math.min(cap, nva[0] * fa[0] + nva[1] * fa[1]));
          sb = Math.max(-cap, Math.min(cap, nvb[0] * fb[0] + nvb[1] * fb[1]));
          // Cars pressed together keep closing by a hair each tick; only a real knock counts.
          if (-closing > HIT_SPEED) {
            ha++;
            hb++;
            if (impactA?.tick !== tick || k > impactA.speed)
              impactA = { tick, x: -n[0], z: -n[1], speed: k };
            if (impactB?.tick !== tick || k > impactB.speed)
              impactB = { tick, x: n[0], z: n[1], speed: k };
          }
        }
        // Half the overlap each, plus a hair so they no longer touch.
        const push = (2 * RADIUS - d) / 2 + 1e-6;
        // A car held by a wall gives the rest of its push to the other car.
        const pa = a.state.position;
        const pb = b.state.position;
        const aWanted = clampInside([pa[0] - n[0] * push, pa[1] - n[1] * push]);
        const bWanted = clampInside([pb[0] + n[0] * push, pb[1] + n[1] * push]);
        // aLost/bLost: how much of each car's push the wall swallowed.
        const aLost =
          push + (aWanted[0] - pa[0]) * n[0] + (aWanted[1] - pa[1]) * n[1];
        const bLost =
          push - ((bWanted[0] - pb[0]) * n[0] + (bWanted[1] - pb[1]) * n[1]);
        const aShift = push + bLost;
        const bShift = push + aLost;
        next[i] = {
          ...a,
          hits: ha,
          ...(impactA && { impact: impactA }),
          state: {
            ...a.state,
            speed: sa,
            position: clampInside([
              pa[0] - n[0] * aShift,
              pa[1] - n[1] * aShift,
            ]),
          },
        };
        next[j] = {
          ...b,
          hits: hb,
          ...(impactB && { impact: impactB }),
          state: {
            ...b.state,
            speed: sb,
            position: clampInside([
              pb[0] + n[0] * bShift,
              pb[1] + n[1] * bShift,
            ]),
          },
        };
      }
    }
  }
  return next;
}
