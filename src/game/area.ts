// Walk areas: the walkable surfaces, solid blockers and portals of a room, plus
// clamping and one-step movement with wall sliding. Blockers are bucketed on an
// 8 m grid, cached per blocker list in a WeakMap, so the lists must not be
// mutated after first use. Pure.

import { CITY_AREA } from "./city/layout.ts";
import { BODY_RADIUS, type WalkArea } from "./core/areaTypes.ts";
import type { RoomDefinition } from "./core/roomTypes.ts";
import { ROOM_WAYPOINTS } from "./roomWaypoints.ts";
import {
  distanceSqToPolygon,
  nearestPointOnPolygon,
  pointInPolygon,
  stepTowards,
  type Vec2,
} from "./core/walk.ts";

export { BODY_RADIUS, type WalkArea };

/**
 * A single-surface walk area from a room definition: its walkable polygon, its
 * blockers (none if unset) and its portals.
 */
export function roomArea(room: RoomDefinition): WalkArea {
  const waypoints = ROOM_WAYPOINTS[room.id];
  return {
    surfaces: [room.walkable],
    blockers: room.blockers ?? [],
    portals: room.portals,
    routes: waypoints ? [{ surfaces: [room.walkable], waypoints }] : [],
  };
}

/** The walk area of any room; the city is one area of many surfaces. */
export function areaOf(room: RoomDefinition): WalkArea {
  return room.id === "city" ? CITY_AREA : roomArea(room);
}

/** Squared distance, so nearest-point searches skip the square root. */
function distanceSq(a: Vec2, b: Vec2): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

/** The point itself if walkable, else the nearest walkable point. */
export function clampToArea(area: WalkArea, p: Vec2): Vec2 {
  let best: Vec2 | null = null;
  let bestSq = Infinity;
  for (const surface of area.surfaces) {
    if (pointInPolygon(surface, p)) return p;
    const candidate = nearestPointOnPolygon(surface, p);
    const sq = distanceSq(candidate, p);
    if (best === null || sq < bestSq) {
      best = candidate;
      bestSq = sq;
    }
  }
  return best ?? p;
}

// Blockers are bucketed on an 8 m grid, so a point only tests the few
// footprints near it instead of every footprint in the city.
const BUCKET = 8;
/** Bucket key (see `bucketKey`) to the indices of blockers touching it. */
type BlockerIndex = Map<number, number[]>;
/** One index per blocker list; weak keys let a discarded room's index go. */
const indexes = new WeakMap<readonly (readonly Vec2[])[], BlockerIndex>();

/** Packs a grid cell into one number; the large prime keeps cells distinct. */
function bucketKey(ix: number, iz: number): number {
  return ix * 1_000_003 + iz;
}

/** The bucket index for a blocker list, built once and then cached. */
function indexOf(blockers: readonly (readonly Vec2[])[]): BlockerIndex {
  const cached = indexes.get(blockers);
  if (cached) return cached;
  const index: BlockerIndex = new Map();
  blockers.forEach((blocker, i) => {
    const xs = blocker.map(([x]) => x);
    const zs = blocker.map(([, z]) => z);
    // expanded by the body radius, so any point that could touch it finds it
    const x0 = Math.floor((Math.min(...xs) - BODY_RADIUS) / BUCKET);
    const x1 = Math.floor((Math.max(...xs) + BODY_RADIUS) / BUCKET);
    const z0 = Math.floor((Math.min(...zs) - BODY_RADIUS) / BUCKET);
    const z1 = Math.floor((Math.max(...zs) + BODY_RADIUS) / BUCKET);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const key = bucketKey(ix, iz);
        const bucket = index.get(key);
        if (bucket) bucket.push(i);
        else index.set(key, [i]);
      }
    }
  });
  indexes.set(blockers, index);
  return index;
}

/** True if the body would overlap a blocker at this point. */
export function isBlocked(area: WalkArea, p: Vec2): boolean {
  const near = indexOf(area.blockers).get(
    bucketKey(Math.floor(p[0] / BUCKET), Math.floor(p[1] / BUCKET)),
  );
  if (!near) return false;
  // a plain loop and a scalar distance: this runs per figure per frame
  for (let k = 0; k < near.length; k++) {
    const blocker = area.blockers[near[k]];
    if (
      pointInPolygon(blocker, p) ||
      distanceSqToPolygon(blocker, p) < BODY_RADIUS * BODY_RADIUS
    )
      return true;
  }
  return false;
}

/**
 * One frame of walking towards `goal`: at most `maxStep` meters, clamped to
 * the walkable surfaces, and slid along whichever axis is still open when a
 * blocker is in the way. Bad input or no open axis leaves you at `from`.
 * With `out`, the result is written into it and `out` is returned, so a
 * per-frame caller can reuse one pair (`out` may be `from` itself); without
 * it the result is a fresh or shared pair as before. The steps work in
 * module scratch pairs, so a call with `out` allocates nothing on the common
 * paths (an unblocked step, a slide, a long step subdivided).
 */
export function stepInArea(
  area: WalkArea,
  from: Vec2,
  goal: Vec2,
  maxStep: number,
  out?: [number, number],
): Vec2 {
  const result = stepInAreaPlain(area, from, goal, maxStep);
  if (!out) {
    // never leak a scratch pair: the next call would overwrite it
    const shared =
      result === endScratch ||
      result === posScratch ||
      result === subScratch ||
      result === slideScratch;
    return shared ? [result[0], result[1]] : result;
  }
  // read before writing: `result` may be `from`, which may be `out`
  const x = result[0];
  const z = result[1];
  out[0] = x;
  out[1] = z;
  return out;
}

/** Scratch pairs for one `stepInArea` call (the function is synchronous and
 * never re-entered): `endScratch` the clipped step target, `posScratch` the
 * walker while a long step is subdivided, `subScratch` one sub-step target and
 * `slideScratch` the slide candidate being tried. */
const endScratch: [number, number] = [0, 0];
const posScratch: [number, number] = [0, 0];
const subScratch: [number, number] = [0, 0];
const slideScratch: [number, number] = [0, 0];

/** Steps like `stepInArea` and returns `from`, `goal`-derived scratch pairs or a
 * fresh pair; stepInArea copies any scratch before handing it out. */
function stepInAreaPlain(
  area: WalkArea,
  from: Vec2,
  goal: Vec2,
  maxStep: number,
): Vec2 {
  const end = stepTowards(from, goal, maxStep, endScratch);
  const distance = Math.hypot(end[0] - from[0], end[1] - from[1]);
  if (distance > BODY_RADIUS) {
    // Subdivide unusually large steps (a long frame, a click far away, a
    // position correction) so no step can jump a thin wall or a window.
    // Bounded, so a suspended tab or an untrusted position stays cheap.
    posScratch[0] = from[0];
    posScratch[1] = from[1];
    const steps = Math.min(64, Math.ceil(distance / BODY_RADIUS));
    for (let i = 0; i < steps; i++) {
      const target = stepTowards(
        posScratch,
        end,
        Math.min(distance / steps, BODY_RADIUS),
        subScratch,
      );
      const next = shortStep(area, posScratch, target);
      if (next[0] === posScratch[0] && next[1] === posScratch[1]) break;
      posScratch[0] = next[0];
      posScratch[1] = next[1];
    }
    return posScratch;
  }
  return shortStep(area, from, end);
}

/** One step of at most a body radius: clamped, then slid along an open axis
 * or turned around a corner. */
function shortStep(area: WalkArea, from: Vec2, end: Vec2): Vec2 {
  const aim = clampToArea(area, end);
  if (distanceSq(aim, from) > (BODY_RADIUS + 1e-8) ** 2) {
    // An old spawn or displaced walker can start outside all surfaces.
    // Recover to its own nearest edge without jumping to a different island.
    const edge = clampToArea(area, from);
    return isBlocked(area, edge) ? from : edge;
  }
  if (!isBlocked(area, aim)) return aim;
  // along one axis first; a rounded corner met on the diagonal blocks both,
  // so then the same step turned 45 and then 90 degrees either way, around
  // the corner (hugging it, only the tangent stays clear)
  const dx = aim[0] - from[0];
  const dz = aim[1] - from[1];
  const h = Math.SQRT1_2;
  for (let k = 0; k < 6; k++) {
    switch (k) {
      case 0:
        slideScratch[0] = aim[0];
        slideScratch[1] = from[1];
        break;
      case 1:
        slideScratch[0] = from[0];
        slideScratch[1] = aim[1];
        break;
      case 2:
        slideScratch[0] = from[0] + (dx - dz) * h;
        slideScratch[1] = from[1] + (dx + dz) * h;
        break;
      case 3:
        slideScratch[0] = from[0] + (dx + dz) * h;
        slideScratch[1] = from[1] + (dz - dx) * h;
        break;
      case 4:
        slideScratch[0] = from[0] - dz;
        slideScratch[1] = from[1] + dx;
        break;
      default:
        slideScratch[0] = from[0] + dz;
        slideScratch[1] = from[1] - dx;
    }
    const p = clampToArea(area, slideScratch);
    if (distanceSq(p, from) <= (BODY_RADIUS + 1e-8) ** 2 && !isBlocked(area, p))
      // the scratch pair itself is returned only through the copy in stepInArea
      return p;
  }
  return from;
}
