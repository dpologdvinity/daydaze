// Find a short, clear detour via one or two aisle points around furniture.
// Plans only within opted-in floors, once per target, so city walks and key
// movement continue to use the ordinary collision step.
import { isBlocked, type WalkArea } from "./area.ts";
import { portalAt } from "./portals.ts";
import { pointInPolygon, type Vec2 } from "./walk.ts";

const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Intermediate points for a click, or an empty list for the normal walk. */
export function walkDetour(area: WalkArea, from: Vec2, to: Vec2): Vec2[] {
  const region = area.routes?.find(
    ({ floor }) => pointInPolygon(floor, from) && pointInPolygon(floor, to),
  );
  if (!region) return [];
  const destinationPortal = portalAt(area, to);
  const clear = (a: Vec2, b: Vec2): boolean => {
    const steps = Math.ceil(distance(a, b) / 0.1);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const p: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const portal = portalAt(area, p);
      if (
        isBlocked(area, p) ||
        !pointInPolygon(region.floor, p) ||
        (portal && (b !== to || portal !== destinationPortal))
      )
        return false;
    }
    return true;
  };
  if (clear(from, to)) return [];

  let best: Vec2[] = [];
  let shortest = Infinity;
  const starts = region.waypoints.filter((p) => clear(from, p));
  const ends = region.waypoints.filter((p) => clear(p, to));
  for (const a of starts) {
    for (const b of ends) {
      const length = distance(from, a) + distance(a, b) + distance(b, to);
      if (length < shortest && clear(a, b)) {
        shortest = length;
        best = a === b ? [a] : [a, b];
      }
    }
  }
  return best;
}
