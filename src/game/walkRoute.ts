// Find a short, clear detour via aisle and doorway points around furniture.
// Plans only within opted-in venues, once per target, so long city walks and
// key movement continue to use the ordinary collision step.
import { isBlocked, type WalkArea } from "./area.ts";
import { portalAt } from "./portals.ts";
import { pointInPolygon, type Vec2 } from "./core/walk.ts";

/** Euclidean distance between two floor points (m). */
const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Intermediate points for a click from `from` to `to`, or an empty list when
 * the straight walk is clear, the points are not in one opted-in route region,
 * or no waypoint path exists (the ordinary collision step then takes over).
 */
export function walkDetour(area: WalkArea, from: Vec2, to: Vec2): Vec2[] {
  const region = area.routes?.find(
    ({ surfaces }) =>
      surfaces.some((s) => pointInPolygon(s, from)) &&
      surfaces.some((s) => pointInPolygon(s, to)),
  );
  if (!region) return [];
  const destinationPortal = portalAt(area, to);
  // A leg is clear when sampled every 0.1 m it stays on the region's floor,
  // misses every blocker, and crosses no portal circle except the one the
  // click itself lands in (so a detour never accidentally walks out a door).
  const clear = (a: Vec2, b: Vec2): boolean => {
    const steps = Math.ceil(distance(a, b) / 0.1);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const p: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const portal = portalAt(area, p);
      if (
        isBlocked(area, p) ||
        !region.surfaces.some((s) => pointInPolygon(s, p)) ||
        (portal && (b !== to || portal !== destinationPortal))
      )
        return false;
    }
    return true;
  };
  if (clear(from, to)) return [];

  // Dijkstra on the small graph of visible aisle and doorway legs.
  const points = [from, ...region.waypoints, to];
  const end = points.length - 1;
  const costs = points.map(() => Infinity);
  const previous = points.map(() => -1);
  const remaining = new Set(points.keys());
  costs[0] = 0;
  while (remaining.size) {
    let nearest = -1;
    let cost = Infinity;
    for (const i of remaining) {
      if (costs[i] < cost) {
        nearest = i;
        cost = costs[i];
      }
    }
    if (nearest < 0 || nearest === end) break;
    remaining.delete(nearest);
    for (const i of remaining) {
      const nextCost = cost + distance(points[nearest], points[i]);
      if (nextCost < costs[i] && clear(points[nearest], points[i])) {
        costs[i] = nextCost;
        previous[i] = nearest;
      }
    }
  }

  // Walk the predecessor chain back from the goal; `from` (index 0) is omitted
  // and an unreached goal (previous -1) yields an empty route.
  const route: Vec2[] = [];
  for (let i = previous[end]; i > 0; i = previous[i]) route.unshift(points[i]);
  return route;
}
