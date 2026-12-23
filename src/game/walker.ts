// The player's walking state and its fixed-rate step. The renderer
// interpolates between steps, so speed is the same at any frame rate.
import { BODY_RADIUS, clampToArea, stepInArea, type WalkArea } from "./area.ts";
import { portalAt } from "./portals.ts";
import type { Portal, Spawn } from "./rooms.ts";
import { SIM_HZ } from "./city/tuning.ts";
import {
  autoSitCandidate,
  BODY_HEIGHT,
  circleVsSolidMtv,
  CLIMB_MAX_HEIGHT,
  climbTarget,
  KNEE_HEIGHT,
  queryNearbySolids,
  SEAT_EXIT_GRACE,
  STEP_DOWN_SNAP,
  supportAtInto,
  unstickFromSolidsInto,
  type MtvResult,
  type SolidVolume,
  type SupportResult,
} from "./solids.ts";
import { WALK_SPEED, yawTowards, type Vec2 } from "./walk.ts";
import { walkDetour } from "./walkRoute.ts";

/** Seconds per simulation step: walking runs at a fixed rate, whatever the frame rate. */
export const SIM_STEP = 1 / SIM_HZ;
/** Initial vertical velocity on a jump (apex ~0.65 m at GRAVITY = 20 m/s²). */
export const JUMP_VY = 5.1;
/** Downward acceleration in m/s² for jumping and falling. */
export const GRAVITY = 20;
/** Moving support speed (m/s) at or above which a standing walker is knocked off. */
export const SUPPORT_KNOCKOFF_SPEED = 3;
/** Minimum upward velocity (m/s) applied when knocked off a fast-moving support. */
export const SUPPORT_KNOCKOFF_VY = 1.5;

const CLIMB_MIN_DURATION = 0.3;
const CLIMB_MAX_DURATION = 0.45;
const SUBSTEP_MAX = 0.25;
const MAX_SUBSTEPS = 64;
const MTV_SOLVER_ITERS = 4;
const EMPTY_SOLIDS: readonly SolidVolume[] = [];

// Module-private scratch buffers to avoid per-step allocations.
const _nearbySolids: SolidVolume[] = [];
const _mtv: MtvResult = { x: 0, z: 0, depth: 0 };
const _supportOut: SupportResult = { y: 0, id: null };
const _unstickOut: { x: number; z: number } = { x: 0, z: 0 };
const _stepResult: Step3DResult = {
  moved: false,
  portal: null,
  autoSit: null,
  jumped: false,
  climbed: false,
  landed: false,
};

function setStepResult(
  moved: boolean,
  portal: Portal | null,
  autoSit: string | null,
  jumped: boolean,
  climbed: boolean,
  landed: boolean,
): Step3DResult {
  _stepResult.moved = moved;
  _stepResult.portal = portal;
  _stepResult.autoSit = autoSit;
  _stepResult.jumped = jumped;
  _stepResult.climbed = climbed;
  _stepResult.landed = landed;
  return _stepResult;
}

function hasClimbSupport(
  statics: readonly SolidVolume[],
  dynamics: readonly SolidVolume[],
  solidId: string,
  tx: number,
  ty: number,
  tz: number,
): boolean {
  const count = queryNearbySolids(
    statics,
    dynamics,
    tx,
    tz,
    BODY_RADIUS,
    _nearbySolids,
  );
  for (let i = 0; i < count; i++) {
    const s = _nearbySolids[i];
    if (s.id === solidId && Math.abs(s.topY - ty) <= 0.15) return true;
  }
  return false;
}

/** Active climb interpolation state between `from` and `to`. */
export type ClimbState = {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  t: number;
  duration: number;
  solidId: string;
};

/** Vertical, climbing, and seat-trigger fields carried by a 3D walker. */
export type Walker3DFields = {
  y: number;
  vy: number;
  grounded: boolean;
  supportId: string | null;
  climb: ClimbState | null;
  lastSeatId: string | null;
  seatExitCooldown: number;
};

/** The simulated walking state. The renderer interpolates between steps. */
export type Walker = {
  pos: Vec2;
  yaw: number;
  target: Vec2 | null;
  /** The target stays the final click; intermediate legs are internal. */
  route?: { destination: Vec2; waypoints: Vec2[] };
  /** Set once a portal fires, so it fires once per visit. */
  leaving: boolean;
} & Walker3DFields;

export type Step3DOptions = {
  statics: readonly SolidVolume[];
  dynamics?: readonly SolidVolume[];
  groundHeightAt?: (x: number, z: number) => number;
  jumpPressed?: boolean;
  occupiedSeats?: ReadonlySet<string>;
};

export type Step3DResult = {
  moved: boolean;
  portal: Portal | null;
  autoSit: string | null;
  jumped: boolean;
  climbed: boolean;
  landed: boolean;
};

export function createWalker(spawn: Spawn): Walker {
  return {
    pos: spawn.position,
    yaw: spawn.yaw,
    target: null,
    leaving: false,
    y: 0,
    vy: 0,
    grounded: true,
    supportId: null,
    climb: null,
    lastSeatId: null,
    seatExitCooldown: 0,
  };
}

/** Records that the walker just stood up from `seatId` so auto-sit waits out the grace window. */
export function markSeatExit(walker: Walker, seatId: string): void {
  walker.lastSeatId = seatId;
  walker.seatExitCooldown = SEAT_EXIT_GRACE;
}

/**
 * Zero-allocation variant of {@link applySupportMotion} for per-frame loops.
 * Below `knockOffSpeed` the walker rides along; at or above it she detaches
 * with a small upward impulse so she drops off instead of floating in midair.
 * Only allocates a new `pos` tuple when carrying a nonzero move.
 * Returns `true` when the walker was knocked off.
 */
export function stepSupportMotion(
  walker: Walker,
  id: string,
  dx: number,
  dz: number,
  speed: number,
  knockOffSpeed = SUPPORT_KNOCKOFF_SPEED,
): boolean {
  if (!walker.grounded || walker.supportId !== id) {
    return false;
  }
  if (Math.abs(speed) >= knockOffSpeed) {
    walker.grounded = false;
    walker.supportId = null;
    walker.vy = Math.max(walker.vy, SUPPORT_KNOCKOFF_VY);
    return true;
  }
  if (dx !== 0 || dz !== 0) {
    walker.pos = [walker.pos[0] + dx, walker.pos[1] + dz];
  }
  return false;
}

/**
 * Applies horizontal motion `(dx, dz)` from a moving support solid identified
 * by `id` when the walker is grounded on it. Below `knockOffSpeed` the walker
 * rides along; at or above it she detaches with a small upward impulse so she
 * drops off instead of floating in midair.
 */
export function applySupportMotion(
  walker: Walker,
  id: string,
  dx: number,
  dz: number,
  speed: number,
  knockOffSpeed = SUPPORT_KNOCKOFF_SPEED,
): { knockedOff: boolean } {
  return {
    knockedOff: stepSupportMotion(walker, id, dx, dz, speed, knockOffSpeed),
  };
}

/** Sends a click on the floor to the walker as a target. */
export function setTarget(walker: Walker, area: WalkArea, point: Vec2) {
  const destination = clampToArea(area, point);
  walker.target = destination;
  const waypoints = walkDetour(area, walker.pos, destination);
  if (waypoints.length) walker.route = { destination, waypoints };
  else delete walker.route;
}

/** The shortest signed turn from `from` to `to`, in (-pi, pi]. */
export function turnBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * One simulation step. `intent` is a unit move direction in the world (or
 * null to follow the target); `dt` is the step length. Moves the walker,
 * returns whether it moved and any portal it stepped into.
 */
export function stepWalker(
  walker: Walker,
  area: WalkArea,
  intent: Vec2 | null,
  dt: number,
  /** Faster than walking (on skates), slower, or 1. */
  speedScale = 1,
): { moved: boolean; portal: Portal | null } {
  const from = walker.pos;
  if (walker.route && (intent || walker.route.destination !== walker.target))
    delete walker.route;
  const route = walker.route;
  let goal = route?.waypoints[0] ?? walker.target;
  if (intent) {
    walker.target = null;
    goal = [from[0] + intent[0], from[1] + intent[1]];
  }
  if (!goal || walker.leaving) return { moved: false, portal: null };

  const diff = turnBetween(walker.yaw, yawTowards(from, goal));
  walker.yaw += diff * Math.min(1, dt * 16);
  // pivot first on sharp turns, then stride
  const step = WALK_SPEED * speedScale * dt * (Math.abs(diff) < 1.2 ? 1 : 0.5);
  const next = stepInArea(area, from, goal, step);
  const progress = Math.hypot(next[0] - from[0], next[1] - from[1]);
  const moved = progress > 1e-4;
  walker.pos = next;
  // stop at the target, or when pinned against an edge
  const arrived = next[0] === goal[0] && next[1] === goal[1];
  if (arrived && route?.waypoints.length) {
    route.waypoints.shift();
  } else if (!moved || arrived) {
    walker.target = null;
    delete walker.route;
  }
  const portal = portalAt(area, next);
  if (portal) {
    walker.leaving = true;
    walker.target = null;
    delete walker.route;
  }
  return { moved, portal };
}

/**
 * One 3D simulation step with gravity, knee-high auto-step-up, curb snap-down,
 * climbable ledge transitions, front-side auto-sit detection, solid MTV wall
 * sliding, and unstick recovery.
 */
export function stepWalker3D(
  walker: Walker,
  area: WalkArea,
  intent: Vec2 | null,
  dt: number,
  speedScale = 1,
  options: Step3DOptions,
): Step3DResult {
  if (walker.seatExitCooldown > 0) {
    walker.seatExitCooldown = Math.max(0, walker.seatExitCooldown - dt);
    if (walker.seatExitCooldown === 0) walker.lastSeatId = null;
  }

  if (walker.leaving) {
    return setStepResult(false, null, null, false, false, false);
  }

  const statics = options.statics;
  const dynamics = options.dynamics ?? EMPTY_SOLIDS;

  // (1) Advance active climb interpolation; cancel cleanly if dynamic support vanished or moved.
  if (walker.climb) {
    const c = walker.climb;
    if (
      !hasClimbSupport(statics, dynamics, c.solidId, c.to[0], c.to[1], c.to[2])
    ) {
      walker.climb = null;
      walker.grounded = false;
      walker.supportId = null;
    } else {
      c.t = Math.min(1, c.t + dt / c.duration);
      const t = c.t;
      const easeY = 1 - (1 - t) * (1 - t);
      walker.pos = [
        c.from[0] + (c.to[0] - c.from[0]) * t,
        c.from[2] + (c.to[2] - c.from[2]) * t,
      ];
      walker.y = c.from[1] + (c.to[1] - c.from[1]) * easeY;
      walker.vy = 0;
      if (t >= 1) {
        walker.y = c.to[1];
        walker.grounded = true;
        walker.supportId = c.solidId;
        walker.climb = null;
      }
      return setStepResult(true, null, null, false, false, false);
    }
  }

  // (6) Safety unstick at step start in case geometry moved around the walker.
  if (
    unstickFromSolidsInto(
      statics,
      dynamics,
      walker.pos[0],
      walker.pos[1],
      walker.y,
      BODY_RADIUS,
      _unstickOut,
    )
  ) {
    walker.pos = [_unstickOut.x, _unstickOut.z];
  }

  let jumped = false;
  let landed = false;
  let autoSit: string | null = null;

  const from = walker.pos;
  let goal = walker.target;
  if (intent) {
    walker.target = null;
    goal = [from[0] + intent[0], from[1] + intent[1]];
  }

  // (2) Jump / climb press: climbTarget takes priority over a normal hop.
  if (options.jumpPressed && walker.grounded) {
    const candidate = climbTarget(
      statics,
      dynamics,
      walker.pos[0],
      walker.pos[1],
      walker.yaw,
      walker.y,
      BODY_RADIUS,
    );
    if (candidate) {
      const rise = Math.max(0, candidate.landing[1] - walker.y);
      const frac =
        (rise - KNEE_HEIGHT) / Math.max(1e-6, CLIMB_MAX_HEIGHT - KNEE_HEIGHT);
      const duration = Math.min(
        CLIMB_MAX_DURATION,
        Math.max(
          CLIMB_MIN_DURATION,
          CLIMB_MIN_DURATION + frac * (CLIMB_MAX_DURATION - CLIMB_MIN_DURATION),
        ),
      );
      walker.climb = {
        from: [walker.pos[0], walker.y, walker.pos[1]],
        to: candidate.landing,
        t: 0,
        duration,
        solidId: candidate.solid.id,
      };
      walker.target = null;
      walker.grounded = false;
      walker.vy = 0;
      return setStepResult(true, null, null, false, true, false);
    }
    walker.vy = JUMP_VY;
    walker.grounded = false;
    jumped = true;
  }

  // (3) Subdivided horizontal movement with front-side seat check before
  // knee auto-step-up and solid MTV wall-slide.
  let px = from[0];
  let pz = from[1];
  let moved = false;

  if (goal) {
    const diff = turnBetween(walker.yaw, yawTowards(from, goal));
    walker.yaw += diff * Math.min(1, dt * 16);
    const maxStep =
      WALK_SPEED * speedScale * dt * (Math.abs(diff) < 1.2 ? 1 : 0.5);
    const distToGoal = Math.hypot(goal[0] - from[0], goal[1] - from[1]);
    const totalStep = Math.min(maxStep, distToGoal);

    if (totalStep > 0) {
      const steps = Math.min(
        MAX_SUBSTEPS,
        Math.max(1, Math.ceil(totalStep / SUBSTEP_MAX)),
      );
      const subStep = totalStep / steps;
      const bandMin =
        walker.grounded && !jumped ? walker.y + KNEE_HEIGHT : walker.y;
      const bandMax = walker.y + BODY_HEIGHT;

      for (let i = 0; i < steps; i++) {
        const areaNext = stepInArea(area, [px, pz], goal, subStep);
        let cx = areaNext[0];
        let cz = areaNext[1];

        const nearCount = queryNearbySolids(
          statics,
          dynamics,
          cx,
          cz,
          BODY_RADIUS,
          _nearbySolids,
        );

        // Front-side auto-sit runs before knee step-up and solid push-out.
        if (walker.grounded && !jumped && nearCount > 0) {
          const seat = autoSitCandidate(
            _nearbySolids,
            cx,
            cz,
            walker.y,
            BODY_RADIUS,
            walker.lastSeatId,
            walker.seatExitCooldown,
            options.occupiedSeats,
          );
          if (seat?.seatId) {
            autoSit = seat.seatId;
            walker.target = null;
            break;
          }
        }

        if (nearCount > 0) {
          for (let iter = 0; iter < MTV_SOLVER_ITERS; iter++) {
            let pushed = false;
            for (let j = 0; j < nearCount; j++) {
              const solid = _nearbySolids[j];
              if (solid.topY <= bandMin || solid.baseY >= bandMax) continue;
              if (circleVsSolidMtv(cx, cz, BODY_RADIUS, solid, _mtv)) {
                cx += _mtv.x * _mtv.depth;
                cz += _mtv.z * _mtv.depth;
                pushed = true;
              }
            }
            if (!pushed) break;
          }
          const clamped = clampToArea(area, [cx, cz]);
          cx = clamped[0];
          cz = clamped[1];
        }

        if (Math.hypot(cx - px, cz - pz) <= 1e-6) break;
        px = cx;
        pz = cz;
      }

      const progress = Math.hypot(px - from[0], pz - from[1]);
      moved = progress > 1e-4;
      walker.pos = [px, pz];
      const arrived = px === goal[0] && pz === goal[1];
      if (!moved || arrived) walker.target = null;
    }
  }

  // (4) Knee step-up & STEP_DOWN_SNAP, and (5) gravity & landing.
  const prevY = walker.y;
  const groundY = options.groundHeightAt
    ? options.groundHeightAt(walker.pos[0], walker.pos[1])
    : 0;
  const support = supportAtInto(
    statics,
    dynamics,
    walker.pos[0],
    walker.pos[1],
    walker.y,
    groundY,
    BODY_RADIUS,
    _supportOut,
  );

  if (walker.grounded && !jumped) {
    if (support.y >= walker.y - STEP_DOWN_SNAP) {
      walker.y = support.y;
      walker.vy = 0;
      walker.grounded = true;
      walker.supportId = support.id;
    } else {
      walker.grounded = false;
      walker.supportId = null;
      walker.vy -= GRAVITY * dt;
      walker.y += walker.vy * dt;
      if (walker.y <= support.y) {
        walker.y = support.y;
        walker.vy = 0;
        walker.grounded = true;
        walker.supportId = support.id;
        landed = true;
      }
    }
  } else if (!jumped) {
    walker.vy -= GRAVITY * dt;
    walker.y += walker.vy * dt;
    const crossedFromAbove = support.id === null || prevY >= support.y - 0.05;
    if (walker.vy <= 0 && crossedFromAbove && walker.y <= support.y) {
      walker.y = support.y;
      walker.vy = 0;
      walker.grounded = true;
      walker.supportId = support.id;
      landed = true;
    }
  }

  const portal = portalAt(area, walker.pos);
  if (portal) {
    walker.leaving = true;
    walker.target = null;
  }

  return setStepResult(moved, portal, autoSit, jumped, false, landed);
}
