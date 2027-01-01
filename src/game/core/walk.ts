// Walking on the ground plane: 2D points as [x, z] in meters, point-in-polygon
// tests and clamping to a room's walkable area, and stepping and turning
// towards a target. Pure; non-finite input is tolerated and never moves you.

/** A point or direction on the ground plane, [x, z] in meters. */
export type Vec2 = readonly [x: number, z: number];

/** Meters per second: the brisk game pace the player hurries at on long trips
 * (the jog clip plays near 1x, stride.ts needsRun); short trips stroll in her
 * walk style at its own pace (dance/pace.ts). */
export const WALK_SPEED = 2.6;

// Points this close to an edge count as on it, so clamped points test inside.
const EDGE_EPSILON = 1e-9;

/** Whether both coordinates are finite numbers (rejects NaN and infinity). */
function isFiniteVec(p: Vec2): boolean {
  return Number.isFinite(p[0]) && Number.isFinite(p[1]);
}

/** The point on segment `a`-`b` nearest `p` (`a` when the segment is a point). */
export function closestOnSegment(a: Vec2, b: Vec2, p: Vec2): Vec2 {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq === 0) return a;
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / lengthSq;
  const clamped = Math.min(1, Math.max(0, t));
  return [a[0] + clamped * dx, a[1] + clamped * dz];
}

/** Squared distance from `p` to the nearest edge of `polygon`. Same value as
 * measuring to `nearestPointOnPolygon`, without allocating a point per edge, so
 * per-frame collision tests stay allocation-free. Infinity for no edges. */
export function distanceSqToPolygon(polygon: readonly Vec2[], p: Vec2): number {
  let best = Infinity;
  const px = p[0];
  const pz = p[1];
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const ax = polygon[j][0];
    const az = polygon[j][1];
    const dx = polygon[i][0] - ax;
    const dz = polygon[i][1] - az;
    const lengthSq = dx * dx + dz * dz;
    let cx = ax;
    let cz = az;
    if (lengthSq !== 0) {
      const t = Math.min(
        1,
        Math.max(0, ((px - ax) * dx + (pz - az) * dz) / lengthSq),
      );
      cx = ax + t * dx;
      cz = az + t * dz;
    }
    const sq = (cx - px) ** 2 + (cz - pz) ** 2;
    if (sq < best) best = sq;
  }
  return best;
}

/** Squared distance, so comparisons skip the square root. */
function distanceSq(a: Vec2, b: Vec2): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

/** The closest point on any edge. Non-finite points map to the first vertex. */
export function nearestPointOnPolygon(polygon: readonly Vec2[], p: Vec2): Vec2 {
  if (!isFiniteVec(p)) return polygon[0];
  let best = polygon[0];
  let bestSq = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const candidate = closestOnSegment(polygon[j], polygon[i], p);
    const sq = distanceSq(candidate, p);
    if (sq < bestSq) {
      best = candidate;
      bestSq = sq;
    }
  }
  return best;
}

/** Ray casting; points on an edge or vertex count as inside. */
export function pointInPolygon(polygon: readonly Vec2[], p: Vec2): boolean {
  if (!isFiniteVec(p)) return false;
  if (distanceSqToPolygon(polygon, p) <= EDGE_EPSILON ** 2) {
    return true;
  }
  const [x, z] = p;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i];
    const [xj, zj] = polygon[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * `p` when it is inside (or on the edge of) the walkable polygon, else the
 * nearest point on its edge.
 */
export function clampToWalkable(polygon: readonly Vec2[], p: Vec2): Vec2 {
  return pointInPolygon(polygon, p) ? p : nearestPointOnPolygon(polygon, p);
}

/** Moves at most `maxStep` towards `to`; bad input leaves you at `from`.
 * With `out`, the result is written into it and `out` is returned (no new pair;
 * `out` may be `from` or `to`); without it the result is `from`, `to` or a
 * fresh pair. */
export function stepTowards(
  from: Vec2,
  to: Vec2,
  maxStep: number,
  out?: [number, number],
): Vec2 {
  let target = from;
  if (
    isFiniteVec(from) &&
    isFiniteVec(to) &&
    Number.isFinite(maxStep) &&
    maxStep > 0
  ) {
    const distance = Math.sqrt(distanceSq(from, to));
    if (distance <= maxStep) target = to;
    else {
      const k = maxStep / distance;
      const x = from[0] + (to[0] - from[0]) * k;
      const z = from[1] + (to[1] - from[1]) * k;
      if (!out) return [x, z];
      out[0] = x;
      out[1] = z;
      return out;
    }
  }
  if (!out) return target;
  // read both before writing: `out` may alias `target`
  const x = target[0];
  const z = target[1];
  out[0] = x;
  out[1] = z;
  return out;
}

/** Yaw in (-pi, pi], 0 facing +z and pi/2 facing +x. */
export function yawTowards(from: Vec2, to: Vec2): number {
  if (!isFiniteVec(from) || !isFiniteVec(to)) return 0;
  const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
  // atan2 gives -pi for a -0 x offset; fold it onto pi.
  return yaw === -Math.PI ? Math.PI : yaw;
}
