// Waypoint routes for walking to a parked car on the city streets: direct
// stride when unobstructed and clear of venue entrances, road network
// waypoints when city blocks or doors stand in the way.
import { clampToArea, isBlocked, type WalkArea } from "../area.ts";
import { BODY_RADIUS } from "../areaTypes.ts";
import { portalAt } from "../portals.ts";
import {
  BODY_HEIGHT,
  KNEE_HEIGHT,
  circleVsSolidMtv,
  queryNearbySolids,
  type SolidVolume,
} from "../solids.ts";
import { stepTowards, type Vec2 } from "../walk.ts";
import { PARKED_CAR_SOLIDS } from "./carSolids.ts";
import { CITY_SOLIDS } from "./citySolids.ts";
import { groundHeightAt } from "./ground.ts";
import { CITY_AREA, ROAD_NODES } from "./layout.ts";
import { shortest, snapToRoad } from "./taxi.ts";

const CITY_AND_PARKED_SOLIDS: readonly SolidVolume[] = [
  ...CITY_SOLIDS,
  ...PARKED_CAR_SOLIDS,
];
const EMPTY_SOLIDS: readonly SolidVolume[] = [];
const _nearby: SolidVolume[] = [];
const _mtv = { x: 0, z: 0, depth: 0 };

const nodeMap = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function hitsSolids(solids: readonly SolidVolume[], p: Vec2): boolean {
  const groundY = groundHeightAt(p[0], p[1]);
  const bandMin = groundY + KNEE_HEIGHT;
  const bandMax = groundY + BODY_HEIGHT;
  const count = queryNearbySolids(
    solids,
    EMPTY_SOLIDS,
    p[0],
    p[1],
    BODY_RADIUS,
    _nearby,
  );
  for (let i = 0; i < count; i++) {
    const solid = _nearby[i];
    if (solid.topY <= bandMin || solid.baseY >= bandMax) continue;
    if (circleVsSolidMtv(p[0], p[1], BODY_RADIUS, solid, _mtv)) return true;
  }
  return false;
}

/**
 * Checks whether a direct straight-line walk from `from` to `to` stays on
 * walkable ground, avoids blockers and solids, and crosses no venue door triggers.
 */
export function isDirectClear(
  from: Vec2,
  to: Vec2,
  area: WalkArea = CITY_AREA,
  solids?: readonly SolidVolume[],
): boolean {
  const activeSolids =
    solids ?? (area === CITY_AREA ? CITY_AND_PARKED_SOLIDS : undefined);
  let p: Vec2 = from;
  while (p[0] !== to[0] || p[1] !== to[1]) {
    p = stepTowards(p, to, 0.5);
    if (isBlocked(area, p)) return false;
    if (activeSolids && hitsSolids(activeSolids, p)) return false;
    const clamped = clampToArea(area, p);
    if (dist(clamped, p) > 0.05) return false;
    if (portalAt(area, p)) return false;
  }
  return true;
}

/**
 * Plans a waypoint route from `from` to `to` to approach a parked car without
 * walking through buildings, parked cars, furniture solids, or venue doors.
 */
export function carApproachRoute(
  from: Vec2,
  to: Vec2,
  area: WalkArea = CITY_AREA,
  solids?: readonly SolidVolume[],
): Vec2[] {
  if (dist(from, to) < 0.1) return [];
  if (isDirectClear(from, to, area, solids)) return [to];

  const snapA = snapToRoad(from);
  const snapB = snapToRoad(to);

  const sameEdge =
    (snapA.from === snapB.from && snapA.to === snapB.to) ||
    (snapA.from === snapB.to && snapA.to === snapB.from);

  let raw: Vec2[];
  if (sameEdge) {
    raw = [snapA.point, snapB.point, to];
  } else {
    let best: { ids: string[]; startNode: string; endNode: string } | null =
      null;
    let minD = Infinity;

    for (const startNode of [snapA.from, snapA.to]) {
      const posA = nodeMap.get(startNode);
      if (!posA) continue;
      for (const endNode of [snapB.from, snapB.to]) {
        const posB = nodeMap.get(endNode);
        if (!posB) continue;
        const res = shortest(startNode, endNode);
        const d =
          dist(from, snapA.point) +
          dist(snapA.point, posA) +
          res.length +
          dist(posB, snapB.point) +
          dist(snapB.point, to);
        if (d < minD) {
          minD = d;
          best = { ids: res.ids, startNode, endNode };
        }
      }
    }

    if (!best) return [to];
    const nodePoints = best.ids
      .map((id) => nodeMap.get(id))
      .filter((p): p is Vec2 => p !== undefined);
    raw = [snapA.point, ...nodePoints, snapB.point, to];
  }

  // Deduplicate consecutive points
  const waypoints: Vec2[] = [];
  let prev = from;
  for (const pt of raw) {
    if (dist(prev, pt) > 0.5) {
      waypoints.push(pt);
      prev = pt;
    }
  }
  if (
    waypoints.length === 0 ||
    dist(waypoints[waypoints.length - 1], to) > 0.1
  ) {
    waypoints.push(to);
  }
  return waypoints;
}
