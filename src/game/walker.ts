// The player's walking state and its fixed-rate step. The renderer
// interpolates between steps, so speed is the same at any frame rate.
import { clampToArea, stepInArea, type WalkArea } from "./area.ts";
import { portalAt } from "./portals.ts";
import type { Portal, Spawn } from "./rooms.ts";
import { SIM_HZ } from "./city/tuning.ts";
import type { SolidVolume } from "./core/solids.ts";
/** Seconds after standing up before the seat can auto-trigger again. */
const SEAT_EXIT_GRACE = 0.65;
/** Shared empty default, so a step without people allocates nothing. */
const NO_NPCS: readonly NpcBody[] = [];
import { WALK_SPEED, yawTowards, type Vec2 } from "./core/walk.ts";
import { blocksNpcStep, type NpcBody } from "./core/npcBodies.ts";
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

/** Active climb interpolation state between `from` and `to`. */
export type ClimbState = {
  /** Start and end of the climb as [x, y, z] meters. */
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  /** Seconds elapsed, 0 to `duration`. */
  t: number;
  /** Seconds the whole climb takes. */
  duration: number;
  /** The climbable solid being scaled. */
  solidId: string;
};

/** Vertical, climbing, and seat-trigger fields carried by a 3D walker. */
export type Walker3DFields = {
  /** Feet height (m) and vertical velocity (m/s, up positive). */
  y: number;
  vy: number;
  /** Standing on a surface rather than in the air. */
  grounded: boolean;
  /** Id of the solid she stands on (a moving one carries her), or null. */
  supportId: string | null;
  /** The climb in progress, or null. */
  climb: ClimbState | null;
  /** The seat she last stood up from, so it does not re-trigger at once. */
  lastSeatId: string | null;
  /** Seconds left before `lastSeatId` may auto-trigger again. */
  seatExitCooldown: number;
};

/** The simulated walking state. The renderer interpolates between steps. */
export type Walker = {
  /** Floor position (x, z) in room meters, and facing in radians. */
  pos: Vec2;
  yaw: number;
  /** The click destination being walked to, or null when idle. */
  target: Vec2 | null;
  /** The target stays the final click; intermediate legs are internal. */
  route?: { destination: Vec2; waypoints: Vec2[] };
  /** Set once a portal fires, so it fires once per visit. */
  leaving: boolean;
} & Walker3DFields;

/** Inputs to a 3D step; `statics` and `dynamics` are the solids to collide with. */
export type Step3DOptions = {
  /** Fixed solids; `dynamics` are moving ones; `people` are NPC bodies to slide round. */
  statics: readonly SolidVolume[];
  dynamics?: readonly SolidVolume[];
  people?: readonly NpcBody[];
  /** Terrain height (m) under a point; flat 0 when omitted. */
  groundHeightAt?: (x: number, z: number) => number;
  /** True on the step the jump key went down. */
  jumpPressed?: boolean;
  /** Seat ids taken by someone else; auto-sit skips them. */
  occupiedSeats?: ReadonlySet<string>;
};

/** What happened in one 3D step; the walker3d step reuses one object. */
export type Step3DResult = {
  moved: boolean;
  portal: Portal | null;
  autoSit: string | null;
  jumped: boolean;
  climbed: boolean;
  landed: boolean;
};

/** A standing walker at the spawn, grounded and with no target. */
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

/** Scratch point reused by `stepAroundPeople` to avoid allocating. */
const personSlidePoint: [number, number] = [0, 0];

/** Apply the same solid-person wall slide in rooms and 3D spaces. */
export function stepAroundPeople(
  area: WalkArea,
  from: Vec2,
  goal: Vec2,
  step: number,
  y: number,
  people: readonly NpcBody[] = NO_NPCS,
): Vec2 {
  const aim = stepInArea(area, from, goal, step);
  let next = aim;
  if (blocksNpcStep(people, from, aim, y)) {
    next = from;
    // Slide along the open component of a diagonal move.
    for (let axis = 0; axis < 2; axis++) {
      personSlidePoint[0] = axis === 0 ? aim[0] : from[0];
      personSlidePoint[1] = axis === 1 ? aim[1] : from[1];
      const slide = stepInArea(area, from, personSlidePoint, step);
      if (
        !blocksNpcStep(people, from, slide, y) &&
        Math.hypot(slide[0] - from[0], slide[1] - from[1]) >
          Math.hypot(next[0] - from[0], next[1] - from[1])
      )
        // stepInArea can return its goal object on arrival. The walker must
        // own the returned position before the scratch vector is overwritten.
        next = slide === personSlidePoint ? [slide[0], slide[1]] : slide;
    }
  }
  return next;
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
  people: readonly NpcBody[] = NO_NPCS,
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
  const next = stepAroundPeople(area, from, goal, step, walker.y, people);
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
