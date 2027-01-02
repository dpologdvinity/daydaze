// Pure stealth mechanics for venue backroom heists (#253): vision cones for
// bouncers and guards, sweeping security cameras, cycling laser beams, keycard
// pickpocketing from behind distracted targets, and alarm heat escalation.
// Reuses sight ray checks and star thresholds from src/game/wanted/wanted.ts.
import type { Vec2 } from "../core/walk.ts";
import {
  STAR_HEAT,
  addHeat,
  hasPoliceSight,
  type WantedState,
} from "../wanted/wanted.ts";

/** Default guard/bouncer vision cone angle (60°). */
export const GUARD_FOV_RAD = Math.PI / 3;
/** Default guard/bouncer sight distance in meters. */
export const GUARD_RANGE_M = 6;
/** Maximum distance (m) to pickpocket a keycard behind a target. */
export const PICKPOCKET_REACH_M = 1.6;
/** Hold time (ms) required to lift a keycard. */
export const PICKPOCKET_MS = 2500;
/** Minimum wanted stars escalated when a heist alarm trips. */
export const ALARM_MIN_STARS = 3;
/** Cooldown (ms) before a cracked venue safe resets. */
export const HEIST_COOLDOWN_MS = 5 * 60 * 1000;
/** Player horizontal collision radius (m) for laser beam hits. */
export const PLAYER_LASER_RADIUS_M = 0.28;

/** How a player got caught during a backroom infiltration. */
export type AlertReason = "vision" | "camera" | "laser" | "alarm";

/** Standing-sweeping or waypoint-patrolling bouncer/guard definition. */
export type GuardSpec = {
  id: string;
  label: string;
  /** Room-local [x, z] waypoints. Single point = stationary sweeper. */
  waypoints: readonly Vec2[];
  /** Patrol speed in m/s (used when waypoints.length >= 2). */
  speed: number;
  /** Facing angle (rad, 0 = +z) when stationary. */
  baseYaw?: number;
  /** Total yaw sweep arc (rad) when stationary. */
  sweepArc?: number;
  /** Seconds per full left-right sweep when stationary. */
  sweepPeriodS?: number;
  /** Vision cone field of view (rad); defaults to GUARD_FOV_RAD. */
  fovRad?: number;
  /** Vision cone reach (m); defaults to GUARD_RANGE_M. */
  range?: number;
  /** Phase offset (s) so guards do not synchronize. */
  phaseS?: number;
  /** True when sneaking behind this guard yields the venue keycard. */
  carriesKeycard?: boolean;
};

/** Wall-mounted security camera sweeping back and forth. */
export type CameraSpec = {
  id: string;
  position: Vec2;
  centerYaw: number;
  sweepArc: number;
  periodS: number;
  phaseS?: number;
  fovRad?: number;
  range?: number;
};

/** Cycling infrared beam between two room-local floor coordinates. */
export type LaserSpec = {
  id: string;
  from: Vec2;
  to: Vec2;
  /** Duration active per cycle (ms). */
  onMs: number;
  /** Duration dark per cycle (ms). */
  offMs: number;
  /** Initial phase offset (ms). */
  phaseMs?: number;
};

/** An existing distracted NPC (e.g. dancer or gamer) who holds a keycard. */
export type DistractedTarget = {
  id: string;
  position: Vec2;
  yaw: number;
  label: string;
};

/** Reusable pose struct written by `guardPoseAt` to avoid per-frame allocations. */
export type GuardPose = { x: number; z: number; yaw: number };

/** Wrap any angle (radians) into [-π, π]. */
export function normalizeAngle(rad: number): number {
  let a = (rad + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

/**
 * Sample a guard's position and yaw at time `tSec` (seconds). Writes into `out`
 * when supplied so animation loops allocate nothing.
 */
export function guardPoseAt(
  spec: GuardSpec,
  tSec: number,
  out: GuardPose = { x: 0, z: 0, yaw: 0 },
): GuardPose {
  const n = spec.waypoints.length;
  if (n === 0) {
    out.x = 0;
    out.z = 0;
    out.yaw = spec.baseYaw ?? 0;
    return out;
  }
  const t = tSec + (spec.phaseS ?? 0);
  if (n === 1 || spec.speed <= 0) {
    const [x, z] = spec.waypoints[0];
    const period = spec.sweepPeriodS ?? 6;
    const arc = spec.sweepArc ?? 0;
    const offset =
      period > 0 ? Math.sin((t / period) * Math.PI * 2) * (arc / 2) : 0;
    out.x = x;
    out.z = z;
    out.yaw = normalizeAngle((spec.baseYaw ?? 0) + offset);
    return out;
  }

  // Build ping-pong distance along the waypoint polyline without allocating.
  let totalLen = 0;
  for (let i = 1; i < n; i++) {
    totalLen += Math.hypot(
      spec.waypoints[i][0] - spec.waypoints[i - 1][0],
      spec.waypoints[i][1] - spec.waypoints[i - 1][1],
    );
  }
  if (totalLen <= 0) {
    out.x = spec.waypoints[0][0];
    out.z = spec.waypoints[0][1];
    out.yaw = spec.baseYaw ?? 0;
    return out;
  }

  const cycleLen = totalLen * 2;
  const dist = (((t * spec.speed) % cycleLen) + cycleLen) % cycleLen;
  const forward = dist <= totalLen;
  let rem = forward ? dist : cycleLen - dist;

  for (let i = 1; i < n; i++) {
    const a = spec.waypoints[i - 1];
    const b = spec.waypoints[i];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (segLen <= 0) continue;
    if (rem <= segLen || i === n - 1) {
      const f = Math.min(1, Math.max(0, rem / segLen));
      out.x = a[0] + (b[0] - a[0]) * f;
      out.z = a[1] + (b[1] - a[1]) * f;
      const dx = forward ? b[0] - a[0] : a[0] - b[0];
      const dz = forward ? b[1] - a[1] : a[1] - b[1];
      out.yaw = Math.atan2(dx, dz);
      return out;
    }
    rem -= segLen;
  }

  out.x = spec.waypoints[0][0];
  out.z = spec.waypoints[0][1];
  out.yaw = spec.baseYaw ?? 0;
  return out;
}

/** Sample a sweeping security camera's heading (radians) at `tSec`. */
export function cameraYawAt(spec: CameraSpec, tSec: number): number {
  if (spec.periodS <= 0 || spec.sweepArc === 0)
    return normalizeAngle(spec.centerYaw);
  const t = tSec + (spec.phaseS ?? 0);
  const offset =
    Math.sin((t / spec.periodS) * Math.PI * 2) * (spec.sweepArc / 2);
  return normalizeAngle(spec.centerYaw + offset);
}

/**
 * Whether `target` lies inside a vision cone centered at `origin` facing `yaw`
 * (Three.js doll convention: yaw 0 faces +z, forward = (sin yaw, cos yaw)).
 * Reuses `hasPoliceSight` from wanted.ts when solid `blockers` are passed.
 */
export function inVisionCone(
  origin: Vec2,
  yaw: number,
  target: Vec2,
  fovRad: number,
  range: number,
  blockers?: readonly (readonly Vec2[])[],
): boolean {
  const dx = target[0] - origin[0];
  const dz = target[1] - origin[1];
  const distSq = dx * dx + dz * dz;
  if (distSq === 0) return true;
  if (range <= 0 || distSq > range * range) return false;
  const bearing = Math.atan2(dx, dz);
  if (Math.abs(normalizeAngle(bearing - yaw)) > fovRad / 2) return false;
  if (blockers && blockers.length > 0) {
    return hasPoliceSight(origin, target, blockers);
  }
  return true;
}

/** Whether a cycling laser beam is energized at `tMs`. */
export function laserActiveAt(spec: LaserSpec, tMs: number): boolean {
  const cycle = spec.onMs + spec.offMs;
  if (spec.onMs <= 0 || cycle <= 0) return false;
  const shifted = tMs + (spec.phaseMs ?? 0);
  const phase = ((shifted % cycle) + cycle) % cycle;
  return phase < spec.onMs;
}

/** Distance test between a 2D line segment (`from`..`to`) and a circle. */
export function segmentHitsCircle(
  from: Vec2,
  to: Vec2,
  point: Vec2,
  radius: number,
): boolean {
  const abx = to[0] - from[0];
  const abz = to[1] - from[1];
  const lenSq = abx * abx + abz * abz;
  const t =
    lenSq === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            ((point[0] - from[0]) * abx + (point[1] - from[1]) * abz) / lenSq,
          ),
        );
  const cx = from[0] + abx * t;
  const cz = from[1] + abz * t;
  return Math.hypot(point[0] - cx, point[1] - cz) <= radius;
}

/**
 * True when the player stands close enough behind (outside the front cone of)
 * a guard or distracted NPC to lift their keycard.
 */
export function canPickpocket(
  targetPos: Vec2,
  targetYaw: number,
  playerPos: Vec2,
  reach = PICKPOCKET_REACH_M,
): boolean {
  const dx = playerPos[0] - targetPos[0];
  const dz = playerPos[1] - targetPos[1];
  const dist = Math.hypot(dx, dz);
  if (dist === 0) return true;
  if (dist > reach) return false;
  // Target forward vector is (sin yaw, cos yaw); dot <= 0.25 keeps the front safe.
  const dot = (dx * Math.sin(targetYaw) + dz * Math.cos(targetYaw)) / dist;
  return dot <= 0.25;
}

/** Advance or reset the 2.5 s keycard pickpocket hold timer. */
export function stepPickpocket(
  elapsedMs: number,
  dtMs: number,
  eligible: boolean,
): { elapsedMs: number; progress: number; lifted: boolean } {
  if (!eligible || !Number.isFinite(dtMs) || dtMs <= 0) {
    return { elapsedMs: 0, progress: 0, lifted: false };
  }
  const next = Math.min(PICKPOCKET_MS, Math.max(0, elapsedMs) + dtMs);
  return {
    elapsedMs: next,
    progress: next / PICKPOCKET_MS,
    lifted: next >= PICKPOCKET_MS,
  };
}

/** Raise wanted heat to at least `minStars` without lowering higher heat. */
export function alarmHeat(
  wanted: WantedState,
  minStars = ALARM_MIN_STARS,
): WantedState {
  const clamped = Math.max(
    0,
    Math.min(STAR_HEAT.length - 1, Math.floor(minStars)),
  );
  const floor = STAR_HEAT[clamped];
  return wanted.heat < floor ? addHeat(wanted, floor - wanted.heat) : wanted;
}

// Scratch structs shared by detectThreat to keep per-frame loops allocation-free.
const guardScratch: GuardPose = { x: 0, z: 0, yaw: 0 };
const originScratch: [number, number] = [0, 0];

/**
 * Evaluate every guard cone, camera cone, and active laser in a venue layout.
 * Returns the first threat that spots `playerPos`, or null when hidden.
 */
export function detectThreat(
  layout: {
    guards: readonly GuardSpec[];
    cameras: readonly CameraSpec[];
    lasers: readonly LaserSpec[];
  },
  playerPos: Vec2,
  tSec: number,
  blockers?: readonly (readonly Vec2[])[],
  playerRadius = PLAYER_LASER_RADIUS_M,
): AlertReason | null {
  for (const guard of layout.guards) {
    guardPoseAt(guard, tSec, guardScratch);
    originScratch[0] = guardScratch.x;
    originScratch[1] = guardScratch.z;
    if (
      inVisionCone(
        originScratch,
        guardScratch.yaw,
        playerPos,
        guard.fovRad ?? GUARD_FOV_RAD,
        guard.range ?? GUARD_RANGE_M,
        blockers,
      )
    ) {
      return "vision";
    }
  }
  for (const cam of layout.cameras) {
    const yaw = cameraYawAt(cam, tSec);
    if (
      inVisionCone(
        cam.position,
        yaw,
        playerPos,
        cam.fovRad ?? GUARD_FOV_RAD,
        cam.range ?? GUARD_RANGE_M,
        blockers,
      )
    ) {
      return "camera";
    }
  }
  const tMs = tSec * 1000;
  for (const laser of layout.lasers) {
    if (
      laserActiveAt(laser, tMs) &&
      segmentHitsCircle(laser.from, laser.to, playerPos, playerRadius)
    ) {
      return "laser";
    }
  }
  return null;
}
