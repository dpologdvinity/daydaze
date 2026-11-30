// Track ownership of the walk requested when approaching the city car.
import type { Walker } from "../../game/walker.ts";
import type { Vec2 } from "../../game/walk.ts";
import { carApproachRoute } from "../../game/city/carRoute.ts";
import { driving } from "../world/driving.ts";

export type CarApproach = {
  waypoints: Vec2[];
  target: Vec2 | null;
};

export function ownsCarApproach(
  walker: Pick<Walker, "target">,
  target: Vec2 | null,
): boolean {
  if (target === null || walker.target === null) return false;
  return (
    walker.target === target ||
    (walker.target[0] === target[0] && walker.target[1] === target[1])
  );
}

/** True unless the player has replaced the approach walk with their own. */
export function approachStillOwned(
  walker: Pick<Walker, "target">,
  target: Vec2 | null,
): boolean {
  return walker.target === null || ownsCarApproach(walker, target);
}

export function cancelCarApproach(
  walker: Pick<Walker, "target">,
  target: Vec2 | null,
): void {
  if (ownsCarApproach(walker, target)) {
    walker.target = null;
    driving.approaching = false;
  }
}

export function startCarApproach(
  walker: Pick<Walker, "pos" | "target">,
  dest: Vec2,
  walkToPoint: (point: Vec2) => void,
): CarApproach {
  const waypoints = carApproachRoute(walker.pos, dest);
  const target = waypoints[0] ?? dest;
  driving.approaching = true;
  walkToPoint(target);
  return { waypoints, target };
}

export function advanceCarApproach(
  walker: Pick<Walker, "pos" | "target">,
  approach: CarApproach,
  walkToPoint: (point: Vec2) => void,
): boolean {
  const distToTarget = approach.target
    ? Math.hypot(
        walker.pos[0] - approach.target[0],
        walker.pos[1] - approach.target[1],
      )
    : 0;
  const atWaypoint = approach.target !== null && distToTarget <= 1.0;
  if (
    !ownsCarApproach(walker, approach.target) &&
    !(walker.target === null && atWaypoint)
  ) {
    driving.approaching = false;
    return false;
  }
  if (!walker.target || distToTarget <= 1.0) {
    approach.waypoints.shift();
    if (approach.waypoints.length > 0) {
      approach.target = approach.waypoints[0];
      walkToPoint(approach.target);
      return true;
    }
    // route used up without reaching the car: end instead of idling forever
    driving.approaching = false;
    return false;
  }
  return true;
}

export function stopCarApproach(): void {
  driving.approaching = false;
}
