// Track ownership of the walk requested when approaching the city car.
import type { Walker } from "../../../game/walker.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import { carApproachRouteWith } from "../../../game/city/traffic/carRouteCore.ts";
import { CITY_AREA } from "../../../game/city/layout.ts";
import { getCityStatics } from "../cityStaticStore.ts";
import { driving } from "../../world/driving.ts";

/**
 * A walk to the car: the remaining route waypoints and the one the walker is
 * currently heading for (null when none).
 */
export type CarApproach = {
  waypoints: Vec2[];
  target: Vec2 | null;
};

/**
 * True when the walker's current target is this approach's target (same array
 * or same coordinates), meaning no click or key has replaced it.
 */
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

/** How close counts as arriving at an approach waypoint. */
const ARRIVED = 1.0;

function atWaypoint(walker: Pick<Walker, "pos">, target: Vec2 | null): boolean {
  return (
    target !== null &&
    Math.hypot(walker.pos[0] - target[0], walker.pos[1] - target[1]) <= ARRIVED
  );
}

/**
 * True while the walker still follows the approach, or stopped because it
 * arrived; a new click or a movement key (which also clears the target)
 * elsewhere replaces it.
 */
export function approachStillOwned(
  walker: Pick<Walker, "pos" | "target">,
  target: Vec2 | null,
): boolean {
  return walker.target === null
    ? atWaypoint(walker, target)
    : ownsCarApproach(walker, target);
}

/**
 * Cancels the walker's target, but only if the approach still owns it, so a
 * newer click is never wiped.
 */
export function cancelCarApproach(
  walker: Pick<Walker, "target">,
  target: Vec2 | null,
): void {
  if (ownsCarApproach(walker, target)) {
    walker.target = null;
    driving.approaching = false;
  }
}

/**
 * Plans a route around buildings to `dest`, sets the first waypoint as the walk
 * target and flags `driving.approaching`.
 */
export function startCarApproach(
  walker: Pick<Walker, "pos" | "target">,
  dest: Vec2,
  walkToPoint: (point: Vec2) => void,
): CarApproach {
  const waypoints = carApproachRouteWith(
    walker.pos,
    dest,
    CITY_AREA,
    getCityStatics(),
  );
  const target = waypoints[0] ?? dest;
  driving.approaching = true;
  walkToPoint(target);
  return { waypoints, target };
}

/**
 * Per-frame step: moves to the next waypoint on arrival. Returns false when the
 * approach ended (replaced, or route used up), true while it continues.
 */
export function advanceCarApproach(
  walker: Pick<Walker, "pos" | "target">,
  approach: CarApproach,
  walkToPoint: (point: Vec2) => void,
): boolean {
  if (!approachStillOwned(walker, approach.target)) {
    driving.approaching = false;
    return false;
  }
  if (atWaypoint(walker, approach.target)) {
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

/** Clears the approaching flag without touching the walker. */
export function stopCarApproach(): void {
  driving.approaching = false;
}
