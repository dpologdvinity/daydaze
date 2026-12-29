// 3D walking step with gravity, knee-high step-up, climbing, solid MTV
// wall-sliding, and front-side auto-sit triggers. Kept in its own module so
// the initial client bundle does not load solids.ts until a 3D scene mounts.
// Used by the 3D scenes; flat rooms use `stepWalker` in walker.ts. The numbered
// comments in `stepWalker3D` tag the phases (1 climb, 6 unstick, 2 jump, 3
// horizontal move, 4 step-up/snap-down, 5 gravity), which run in that order of
// appearance, not numeric order. Mutates the walker and one shared result.
import { BODY_RADIUS, clampToArea, isBlocked, type WalkArea } from "./area.ts";
import { blocksNpcStep, npcOccupies } from "./core/npcBodies.ts";
import { portalAt } from "./portals.ts";
import type { Portal } from "./rooms.ts";
import {
  autoSitCandidate,
  BODY_HEIGHT,
  circleVsSolidMtv,
  CLIMB_MAX_HEIGHT,
  climbTarget,
  KNEE_HEIGHT,
  queryNearbySolids,
  STEP_DOWN_SNAP,
  supportAtInto,
  unstickFromSolidsInto,
  type MtvResult,
  type SolidVolume,
  type SupportResult,
} from "./core/solids.ts";
import { WALK_SPEED, yawTowards, type Vec2 } from "./core/walk.ts";
import {
  GRAVITY,
  JUMP_VY,
  stepAroundPeople,
  turnBetween,
  type Step3DOptions,
  type Step3DResult,
  type Walker,
} from "./walker.ts";

/** Seconds a ledge climb lasts: shortest and longest, by height climbed. */
const CLIMB_MIN_DURATION = 0.3;
const CLIMB_MAX_DURATION = 0.45;
/** Longest distance (m) one substep moves, so a fast mover cannot tunnel. */
const SUBSTEP_MAX = 0.25;
/** Cap on substeps per step, bounding the cost of a very long move. */
const MAX_SUBSTEPS = 64;
/** Passes resolving overlaps with several solids at once (corners). */
const MTV_SOLVER_ITERS = 4;
/** Shared empty default for the optional `dynamics` list. */
const EMPTY_SOLIDS: readonly SolidVolume[] = [];

// Module-private scratch buffers to avoid per-step allocations.
// Reused every call, so a step allocates nothing; the returned result object
// is therefore valid only until the next step.
const _nearbySolids: SolidVolume[] = [];
const _fromStep: [number, number] = [0, 0];
const _toStep: [number, number] = [0, 0];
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

/** Fills and returns the shared result object (valid until the next step). */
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

/** Whether a solid with `solidId` still has a top within 0.15 m of `ty` at (tx, tz). */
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
      const t = Math.min(1, c.t + dt / c.duration);
      const easeY = 1 - (1 - t) * (1 - t);
      const next: Vec2 = [
        c.from[0] + (c.to[0] - c.from[0]) * t,
        c.from[2] + (c.to[2] - c.from[2]) * t,
      ];
      const nextY = c.from[1] + (c.to[1] - c.from[1]) * easeY;
      if (
        options.people &&
        (blocksNpcStep(
          options.people,
          walker.pos,
          next,
          Math.min(walker.y, nextY),
        ) ||
          npcOccupies(options.people, next, nextY))
      ) {
        walker.climb = null;
        walker.grounded = false;
        walker.supportId = null;
        walker.vy = 0;
        return setStepResult(false, null, null, false, false, false);
      }
      c.t = t;
      walker.pos = next;
      walker.y = nextY;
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
    const recovered: Vec2 = [_unstickOut.x, _unstickOut.z];
    if (
      !isBlocked(area, recovered) &&
      (!options.people ||
        !blocksNpcStep(options.people, walker.pos, recovered, walker.y))
    )
      walker.pos = recovered;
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
    if (
      candidate &&
      (!options.people ||
        !npcOccupies(
          options.people,
          [candidate.landing[0], candidate.landing[2]],
          candidate.landing[1],
        ))
    ) {
      const rise = Math.max(0, candidate.landing[1] - walker.y);
      // taller ledges take longer: knee height maps to 0, max climb to 1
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
      // Only solids overlapping this height band push her sideways. A grounded
      // walker ignores anything below knee height (she steps up onto it).
      const bandMin =
        walker.grounded && !jumped ? walker.y + KNEE_HEIGHT : walker.y;
      const bandMax = walker.y + BODY_HEIGHT;

      for (let i = 0; i < steps; i++) {
        _fromStep[0] = px;
        _fromStep[1] = pz;
        const areaNext = stepAroundPeople(
          area,
          _fromStep,
          goal,
          subStep,
          walker.y,
          options.people,
        );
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

        _toStep[0] = cx;
        _toStep[1] = cz;
        if (
          options.people &&
          blocksNpcStep(options.people, _fromStep, _toStep, walker.y)
        )
          break;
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
    // within snap range she sticks to the surface (curbs, stairs down);
    // otherwise she walked off an edge and falls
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
    // Airborne: land only when falling, and only on a surface she was at or
    // above last step (5 cm slack), so she cannot snap up through a ceiling.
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
