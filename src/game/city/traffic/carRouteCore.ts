// Pure waypoint routing for walking to a parked car on the city streets:
// direct stride when clear, compact local A* detour around curb props/cars,
// and road network waypoints for long trips. Takes solids as an argument so
// client bundles can keep city solid data in the lazy CityScene chunk.
import { clampToArea, isBlocked, type WalkArea } from "../../area.ts";
import { BODY_RADIUS } from "../../core/areaTypes.ts";
import { portalAt } from "../../portals.ts";
import {
  BODY_HEIGHT,
  KNEE_HEIGHT,
  circleVsSolidMtv,
  queryNearbySolids,
  type SolidVolume,
} from "../../core/solids.ts";
import { stepTowards, type Vec2 } from "../../core/walk.ts";
import { groundHeightAt } from "../buildings/ground.ts";
import { CITY_AREA, ROAD_NODES } from "../layout.ts";
import { shortest, snapToRoad } from "./taxi.ts";

/** Static-solid list passed to the nearby query when only `solids` matter. */
const EMPTY_SOLIDS: readonly SolidVolume[] = [];
/** Scratch buffers reused across queries so routing allocates no per-step arrays. */
const _nearby: SolidVolume[] = [];
const _mtv = { x: 0, z: 0, depth: 0 };

/** Road node id to its [x, z] position. */
const nodeMap = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
/** Straight-line meters between two points. */
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Whether a walker body at `p` overlaps a solid between knee and head height. */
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
 * Samples the line every 0.5 m; `solids` are optional extra solids to avoid.
 */
export function isDirectClearWith(
  from: Vec2,
  to: Vec2,
  area: WalkArea = CITY_AREA,
  solids?: readonly SolidVolume[],
): boolean {
  let p: Vec2 = from;
  while (p[0] !== to[0] || p[1] !== to[1]) {
    p = stepTowards(p, to, 0.5);
    if (isBlocked(area, p)) return false;
    if (solids && hitsSolids(solids, p)) return false;
    const clamped = clampToArea(area, p);
    if (dist(clamped, p) > 0.05) return false;
    if (portalAt(area, p)) return false;
  }
  return true;
}

/** Longest trip (meters) that tries the local A* before the road network. */
const LOCAL_DETOUR_MAX_DIST = 28;
/** Local grid cell size in meters. */
const LOCAL_STEP = 0.75;
/** Meters of grid margin around the from/to bounding box. */
const LOCAL_PAD = 6;
/** Cells this close to the goal always count as passable: the car itself
 * is a solid, and the walker only needs to reach its side. */
const TARGET_CLEAR_RADIUS = 2.8;
/** 8-neighbor moves as [dx, dz, step cost]; diagonals cost sqrt(2). */
const DIRS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * A* over a small grid around the trip (octile moves, Euclidean heuristic),
 * then line-of-sight smoothing. Null when the grid would exceed 4000 cells or
 * no path exists, so the caller falls back to the road network.
 */
function localDetour(
  from: Vec2,
  to: Vec2,
  area: WalkArea,
  solids: readonly SolidVolume[] | undefined,
): Vec2[] | null {
  const minX = Math.min(from[0], to[0]) - LOCAL_PAD;
  const maxX = Math.max(from[0], to[0]) + LOCAL_PAD;
  const minZ = Math.min(from[1], to[1]) - LOCAL_PAD;
  const maxZ = Math.max(from[1], to[1]) + LOCAL_PAD;
  const cols = Math.ceil((maxX - minX) / LOCAL_STEP) + 1;
  const rows = Math.ceil((maxZ - minZ) / LOCAL_STEP) + 1;
  if (cols * rows > 4000) return null;

  const toIdx = (cx: number, cz: number) => cz * cols + cx;
  const toWorld = (cx: number, cz: number): Vec2 => [
    minX + cx * LOCAL_STEP,
    minZ + cz * LOCAL_STEP,
  ];
  const sCx = Math.max(
    0,
    Math.min(cols - 1, Math.round((from[0] - minX) / LOCAL_STEP)),
  );
  const sCz = Math.max(
    0,
    Math.min(rows - 1, Math.round((from[1] - minZ) / LOCAL_STEP)),
  );
  const gCx = Math.max(
    0,
    Math.min(cols - 1, Math.round((to[0] - minX) / LOCAL_STEP)),
  );
  const gCz = Math.max(
    0,
    Math.min(rows - 1, Math.round((to[1] - minZ) / LOCAL_STEP)),
  );

  const start = toIdx(sCx, sCz);
  // blocked: 0 unknown, 1 passable, -1 blocked (lazy, cached per cell).
  const blocked = new Int8Array(cols * rows);
  const gScore = new Float64Array(cols * rows).fill(Infinity);
  const parent = new Int32Array(cols * rows).fill(-1);
  const closed = new Uint8Array(cols * rows);

  const isPassable = (cx: number, cz: number): boolean => {
    const idx = toIdx(cx, cz);
    if (blocked[idx] !== 0) return blocked[idx] === 1;
    const p = toWorld(cx, cz);
    if (dist(p, to) <= TARGET_CLEAR_RADIUS) {
      blocked[idx] = 1;
      return true;
    }
    const clamped = clampToArea(area, p);
    const bad =
      dist(clamped, p) > 0.05 ||
      isBlocked(area, p) ||
      Boolean(portalAt(area, p)) ||
      (solids !== undefined && hitsSolids(solids, p));
    blocked[idx] = bad ? -1 : 1;
    return !bad;
  };

  gScore[start] = 0;
  const open: { cx: number; cz: number; f: number }[] = [
    { cx: sCx, cz: sCz, f: Math.hypot(gCx - sCx, gCz - sCz) },
  ];
  let reached = -1;
  while (open.length > 0) {
    let bestI = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestI].f) bestI = i;
    }
    const cur = open.splice(bestI, 1)[0];
    const curIdx = toIdx(cur.cx, cur.cz);
    if (closed[curIdx]) continue;
    closed[curIdx] = 1;
    if (dist(toWorld(cur.cx, cur.cz), to) <= TARGET_CLEAR_RADIUS) {
      reached = curIdx;
      break;
    }
    for (const [dx, dz, cost] of DIRS) {
      const nx = cur.cx + dx;
      const nz = cur.cz + dz;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
      const nIdx = toIdx(nx, nz);
      if (closed[nIdx] || !isPassable(nx, nz)) continue;
      const ng = gScore[curIdx] + cost;
      if (ng < gScore[nIdx]) {
        gScore[nIdx] = ng;
        parent[nIdx] = curIdx;
        open.push({
          cx: nx,
          cz: nz,
          f: ng + Math.hypot(gCx - nx, gCz - nz),
        });
      }
    }
  }
  if (reached < 0) return null;

  const raw: Vec2[] = [];
  for (let cur = reached; cur >= 0 && cur !== start; cur = parent[cur]) {
    const cx = cur % cols;
    const cz = (cur - cx) / cols;
    raw.push(toWorld(cx, cz));
  }
  raw.reverse();
  if (raw.length === 0) return [to];

  // String-pull: keep a cell only where the straight line onward is blocked.
  const out: Vec2[] = [];
  let anchor = from;
  for (let i = 0; i < raw.length; i++) {
    const next = i + 1 < raw.length ? raw[i + 1] : to;
    if (i + 1 < raw.length && !isDirectClearWith(anchor, next, area, solids)) {
      out.push(raw[i]);
      anchor = raw[i];
    }
  }
  if (out.length === 0 || dist(out[out.length - 1], to) > 0.1) out.push(to);
  return out;
}

/**
 * Plans a waypoint route from `from` to `to` avoiding `area` blockers,
 * `solids`, and venue doors. Returns the waypoints to walk through in order,
 * excluding the start and ending at `to`; empty when already within 0.1 m.
 * Tries, in order: a straight line, a local A* detour (trips up to 28 m), and
 * the road graph (long or boxed-in trips).
 */
export function carApproachRouteWith(
  from: Vec2,
  to: Vec2,
  area: WalkArea = CITY_AREA,
  solids?: readonly SolidVolume[],
): Vec2[] {
  if (dist(from, to) < 0.1) return [];
  if (isDirectClearWith(from, to, area, solids)) return [to];

  if (dist(from, to) <= LOCAL_DETOUR_MAX_DIST) {
    const detour = localDetour(from, to, area, solids);
    if (detour) return detour;
  }

  // Long or boxed-in trip: ride the road graph, trying both ends of the
  // start and goal edges and keeping the shortest total.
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
