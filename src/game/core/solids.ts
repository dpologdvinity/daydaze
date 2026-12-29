// Pure 3D solid volumes: 8 m WeakMap-cached spatial grid, circle-vs-shape
// MTV push-out, support height queries, climb target selection, front-side
// auto-sit detection, and unstick recovery. No React or three.js.

import { BODY_RADIUS } from "./areaTypes.ts";
import { nearestPointOnPolygon, type Vec2 } from "./walk.ts";

/** Maximum height in meters the player steps up automatically. */
export const KNEE_HEIGHT = 0.5;
/** Maximum height in meters above feet the player can jump/climb onto. */
export const CLIMB_MAX_HEIGHT = 1.5;
/** Player capsule height in meters used for headroom and vertical overlaps. */
export const BODY_HEIGHT = 1.7;
/** Small downward snap distance in meters to keep feet grounded on curbs/steps. */
export const STEP_DOWN_SNAP = 0.2;
/** Seconds after leaving a seat before auto-sit can trigger on it again. */
export const SEAT_EXIT_GRACE = 0.65;
/** Minimum dot product with `seatFacing` for front-side auto-sit (~70° cone). */
export const SEAT_FRONT_DOT = 0.35;
/** Forward reach in meters beyond `radius` when checking climbable ledges. */
export const CLIMB_REACH = 0.75;
/** Minimum dot product with facing vector for climb target selection (~60° cone). */
export const CLIMB_CONE_DOT = 0.5;

/** Most (m) her feet may differ from a seat's base and still auto-sit on it. */
const SEAT_VERTICAL_TOLERANCE = 0.3;
/** Farthest (m) an unstick may push her; beyond it she is left where she is. */
const UNSTICK_MAX_DISTANCE = 2;
/** Push-out passes, so a corner between several solids settles. */
const UNSTICK_MAX_ITERS = 8;
/** Length tolerance (m) for degenerate directions and landing math. */
const EPS = 1e-6;
/** Squared-distance floor: below it a center counts as exactly on a point. */
const DIST_SQ_EPS = 1e-12;

/**
 * A solid's footprint on the ground plane: an oriented box (`yaw` as in
 * walk.ts, 0 faces +z), a polygon (a solid with a hole-free outline), or a
 * vertical cylinder (people and round props). Sizes are meters.
 */
export type SolidShape =
  | {
      readonly kind: "obb";
      readonly cx: number;
      readonly cz: number;
      readonly hx: number;
      readonly hz: number;
      readonly yaw: number;
    }
  | { readonly kind: "poly"; readonly points: readonly Vec2[] }
  | {
      readonly kind: "cylinder";
      readonly cx: number;
      readonly cz: number;
      readonly r: number;
    };

/** What a solid is: scenery, an auto-sit seat trigger, or a person's body. */
export type SolidRole = "solid" | "seat" | "person";

/** A footprint with a vertical extent: the one collision primitive of the 3D walk. */
export type SolidVolume = {
  readonly id: string;
  readonly shape: SolidShape;
  /** Bottom elevation of the volume in world meters. */
  readonly baseY: number;
  /** Top elevation of the volume in world meters (`Infinity` for full-height walls). */
  readonly topY: number;
  readonly role: SolidRole;
  /** True if a player can jump/climb onto `topY` when within reach. */
  readonly climbable: boolean;
  /** Optional seat metadata when `role === "seat"`. */
  readonly seatId?: string;
  /** Forward unit direction `[sin(yaw), cos(yaw)]` of the open seat face. */
  readonly seatFacing?: readonly [number, number];
};

/** Outward unit normal `(x, z)` and penetration `depth > 0`. */
export type MtvResult = {
  x: number;
  z: number;
  depth: number;
};

/** Highest supporting surface under a footprint. */
export type SupportResult = {
  y: number;
  id: string | null;
};

/** Climbable ledge and its landing `[x, y, z]` coordinate on top. */
export type ClimbCandidate = {
  solid: SolidVolume;
  landing: readonly [number, number, number];
};

// Static solids are bucketed on an 8 m grid, matching `src/game/area.ts`.
const BUCKET = 8;
/** The grid for one static list, built once and cached by list identity. */
type SolidIndex = {
  /** Bucket key to the indices of statics whose bounds touch that cell. */
  buckets: Map<number, number[]>;
  /** Per-solid last-query stamp: a solid spanning cells is returned once. */
  stamps: Int32Array;
  stamp: number;
};
const indexes = new WeakMap<readonly SolidVolume[], SolidIndex>();

/** Squared distance under which a point counts as on a polygon edge. */
const EDGE_EPS_SQ = 1e-18;

// Module-private scratch state so hot-path queries avoid allocations.
const _mtv: MtvResult = { x: 0, z: 0, depth: 0 };
const _pt: [number, number] = [0, 0];
let _bestX = 0;
let _bestZ = 0;
const _nearby: SolidVolume[] = [];
const _headroom: SolidVolume[] = [];
const _aabb = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };

/** Writes nearest point on `pts` into `_bestX`/`_bestZ` and returns whether `(px, pz)` is inside or on an edge. Zero allocations. */
function nearestAndInsidePolygon(
  pts: readonly Vec2[],
  px: number,
  pz: number,
): boolean {
  let bestX = pts[0][0];
  let bestZ = pts[0][1];
  let bestSq = Infinity;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j][0];
    const az = pts[j][1];
    const bx = pts[i][0];
    const bz = pts[i][1];

    const sdx = bx - ax;
    const sdz = bz - az;
    const lenSq = sdx * sdx + sdz * sdz;
    let cx = ax;
    let cz = az;
    if (lenSq > 0) {
      const t = clamp(((px - ax) * sdx + (pz - az) * sdz) / lenSq, 0, 1);
      cx = ax + t * sdx;
      cz = az + t * sdz;
    }
    const dx = cx - px;
    const dz = cz - pz;
    const sq = dx * dx + dz * dz;
    if (sq < bestSq) {
      bestSq = sq;
      bestX = cx;
      bestZ = cz;
    }

    if (bz > pz !== az > pz && px < ((ax - bx) * (pz - bz)) / (az - bz) + bx) {
      inside = !inside;
    }
  }
  _bestX = bestX;
  _bestZ = bestZ;
  return inside || bestSq <= EDGE_EPS_SQ;
}

/** Packs a grid cell into one Map key (distinct for |cell| < ~1e6). */
function bucketKey(ix: number, iz: number): number {
  return ix * 1_000_003 + iz;
}

/** Writes `shape`'s axis-aligned bounds into `_aabb`; false for an empty polygon. */
function writeAabb(shape: SolidShape): boolean {
  if (shape.kind === "cylinder") {
    _aabb.minX = shape.cx - shape.r;
    _aabb.maxX = shape.cx + shape.r;
    _aabb.minZ = shape.cz - shape.r;
    _aabb.maxZ = shape.cz + shape.r;
    return true;
  }
  if (shape.kind === "obb") {
    const c = Math.abs(Math.cos(shape.yaw));
    const s = Math.abs(Math.sin(shape.yaw));
    const hx = c * shape.hx + s * shape.hz;
    const hz = s * shape.hx + c * shape.hz;
    _aabb.minX = shape.cx - hx;
    _aabb.maxX = shape.cx + hx;
    _aabb.minZ = shape.cz - hz;
    _aabb.maxZ = shape.cz + hz;
    return true;
  }
  const pts = shape.points;
  if (pts.length === 0) return false;
  let minX = pts[0][0];
  let maxX = minX;
  let minZ = pts[0][1];
  let maxZ = minZ;
  for (let i = 1; i < pts.length; i++) {
    const x = pts[i][0];
    const z = pts[i][1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  _aabb.minX = minX;
  _aabb.maxX = maxX;
  _aabb.minZ = minZ;
  _aabb.maxZ = maxZ;
  return true;
}

/** The cached bucket grid for a static list (it must not be mutated after first use). */
function indexOf(statics: readonly SolidVolume[]): SolidIndex {
  const cached = indexes.get(statics);
  if (cached) return cached;
  const buckets = new Map<number, number[]>();
  for (let i = 0; i < statics.length; i++) {
    if (!writeAabb(statics[i].shape)) continue;
    const x0 = Math.floor(_aabb.minX / BUCKET);
    const x1 = Math.floor(_aabb.maxX / BUCKET);
    const z0 = Math.floor(_aabb.minZ / BUCKET);
    const z1 = Math.floor(_aabb.maxZ / BUCKET);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const key = bucketKey(ix, iz);
        const list = buckets.get(key);
        if (list) list.push(i);
        else buckets.set(key, [i]);
      }
    }
  }
  const index: SolidIndex = {
    buckets,
    stamps: new Int32Array(statics.length),
    stamp: 0,
  };
  indexes.set(statics, index);
  return index;
}

/** `v` limited to [lo, hi]. */
function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Fills `out` with all static and dynamic solids whose AABB overlaps
 * `[x - pad, x + pad] x [z - pad, z + pad]`. Returns the number of solids.
 * Allocation-free when `out` is reused by the caller.
 */
export function queryNearbySolids(
  statics: readonly SolidVolume[],
  dynamics: readonly SolidVolume[],
  x: number,
  z: number,
  pad: number,
  out: SolidVolume[],
): number {
  out.length = 0;
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(pad)) {
    return 0;
  }
  const p = Math.max(0, pad);
  const qMinX = x - p;
  const qMaxX = x + p;
  const qMinZ = z - p;
  const qMaxZ = z + p;

  if (statics.length > 0) {
    const index = indexOf(statics);
    let stamp = index.stamp + 1;
    if (stamp > 2_000_000_000) {
      index.stamps.fill(0);
      stamp = 1;
    }
    index.stamp = stamp;

    const x0 = Math.floor(qMinX / BUCKET);
    const x1 = Math.floor(qMaxX / BUCKET);
    const z0 = Math.floor(qMinZ / BUCKET);
    const z1 = Math.floor(qMaxZ / BUCKET);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const list = index.buckets.get(bucketKey(ix, iz));
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const idx = list[k];
          if (index.stamps[idx] === stamp) continue;
          index.stamps[idx] = stamp;
          const solid = statics[idx];
          if (!writeAabb(solid.shape)) continue;
          if (
            _aabb.maxX < qMinX ||
            _aabb.minX > qMaxX ||
            _aabb.maxZ < qMinZ ||
            _aabb.minZ > qMaxZ
          ) {
            continue;
          }
          out.push(solid);
        }
      }
    }
  }

  for (let i = 0; i < dynamics.length; i++) {
    const solid = dynamics[i];
    if (!writeAabb(solid.shape)) continue;
    if (
      _aabb.maxX < qMinX ||
      _aabb.minX > qMaxX ||
      _aabb.maxZ < qMinZ ||
      _aabb.minZ > qMaxZ
    ) {
      continue;
    }
    out.push(solid);
  }

  return out.length;
}

/**
 * Tests circle `(cx, cz, r)` against `solid`. When overlapping, writes the
 * outward unit normal `(out.x, out.z)` and penetration `out.depth` so moving
 * the center by `(out.x * out.depth, out.z * out.depth)` clears to exact `r`.
 */
export function circleVsSolidMtv(
  cx: number,
  cz: number,
  r: number,
  solid: SolidVolume,
  out: MtvResult,
): boolean {
  if (
    !Number.isFinite(cx) ||
    !Number.isFinite(cz) ||
    !Number.isFinite(r) ||
    r <= 0
  ) {
    return false;
  }
  const shape = solid.shape;
  if (shape.kind === "cylinder") {
    const dx = cx - shape.cx;
    const dz = cz - shape.cz;
    const distSq = dx * dx + dz * dz;
    const minDist = shape.r + r;
    if (distSq >= minDist * minDist) return false;
    if (distSq < DIST_SQ_EPS) {
      out.x = 1;
      out.z = 0;
      out.depth = minDist;
      return true;
    }
    const dist = Math.sqrt(distSq);
    out.x = dx / dist;
    out.z = dz / dist;
    out.depth = minDist - dist;
    return true;
  }

  if (shape.kind === "obb") {
    // Yaw convention matches `walk.ts`: 0 faces +z, PI/2 faces +x.
    // Inverse rotation maps world delta `(dx, dz)` into local `(lx, lz)`.
    const cos = Math.cos(shape.yaw);
    const sin = Math.sin(shape.yaw);
    const dx = cx - shape.cx;
    const dz = cz - shape.cz;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;

    const clx = clamp(lx, -shape.hx, shape.hx);
    const clz = clamp(lz, -shape.hz, shape.hz);
    const dlx = lx - clx;
    const dlz = lz - clz;

    let nlx: number;
    let nlz: number;
    let depth: number;

    if (dlx !== 0 || dlz !== 0) {
      const distSq = dlx * dlx + dlz * dlz;
      if (distSq >= r * r) return false;
      const dist = Math.sqrt(distSq);
      nlx = dlx / dist;
      nlz = dlz / dist;
      depth = r - dist;
    } else {
      const penX = shape.hx - Math.abs(lx);
      const penZ = shape.hz - Math.abs(lz);
      if (penX <= penZ) {
        nlx = lx >= 0 ? 1 : -1;
        nlz = 0;
        depth = penX + r;
      } else {
        nlx = 0;
        nlz = lz >= 0 ? 1 : -1;
        depth = penZ + r;
      }
    }

    // Rotate local normal back to world space.
    out.x = nlx * cos + nlz * sin;
    out.z = -nlx * sin + nlz * cos;
    out.depth = depth;
    return true;
  }

  const pts = shape.points;
  if (pts.length === 0) return false;
  const inside = nearestAndInsidePolygon(pts, cx, cz);
  const dx = cx - _bestX;
  const dz = cz - _bestZ;
  const distSq = dx * dx + dz * dz;
  if (!inside && distSq >= r * r) return false;
  if (distSq < DIST_SQ_EPS) {
    out.x = 1;
    out.z = 0;
    out.depth = r;
    return true;
  }
  const dist = Math.sqrt(distSq);
  if (inside) {
    out.x = -dx / dist;
    out.z = -dz / dist;
    out.depth = dist + r;
  } else {
    out.x = dx / dist;
    out.z = dz / dist;
    out.depth = r - dist;
  }
  return true;
}

/**
 * Writes the highest supporting surface under `(x, z, radius)` with
 * `topY <= feetY + KNEE_HEIGHT` into `out` (zero allocations).
 */
export function supportAtInto(
  statics: readonly SolidVolume[],
  dynamics: readonly SolidVolume[],
  x: number,
  z: number,
  feetY: number,
  groundY: number,
  radius: number,
  out: SupportResult,
): SupportResult {
  let bestY = groundY;
  let bestId: string | null = null;
  const maxTop = feetY + KNEE_HEIGHT;
  const count = queryNearbySolids(statics, dynamics, x, z, radius, _nearby);
  for (let i = 0; i < count; i++) {
    const solid = _nearby[i];
    if (solid.role === "person" || !Number.isFinite(solid.topY)) continue;
    if (solid.topY <= bestY || solid.topY > maxTop) continue;
    if (solid.baseY > solid.topY) continue;
    if (circleVsSolidMtv(x, z, radius, solid, _mtv)) {
      bestY = solid.topY;
      bestId = solid.id;
    }
  }
  out.y = bestY;
  out.id = bestId;
  return out;
}

/**
 * Highest supporting surface under `(x, z, radius)` with
 * `topY <= feetY + KNEE_HEIGHT`, falling back to `groundY`.
 */
export function supportAt(
  statics: readonly SolidVolume[],
  dynamics: readonly SolidVolume[],
  x: number,
  z: number,
  feetY: number,
  groundY: number,
  radius: number = BODY_RADIUS,
): SupportResult {
  const out: SupportResult = { y: groundY, id: null };
  return supportAtInto(statics, dynamics, x, z, feetY, groundY, radius, out);
}

/** A shape's center: its stored center, or a polygon's vertex average. */
function shapeCenter(shape: SolidShape): readonly [number, number] {
  if (shape.kind === "obb" || shape.kind === "cylinder") {
    return [shape.cx, shape.cz];
  }
  const pts = shape.points;
  if (pts.length === 0) return [0, 0];
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < pts.length; i++) {
    sx += pts[i][0];
    sz += pts[i][1];
  }
  return [sx / pts.length, sz / pts.length];
}

/**
 * Where she lands on top of `solid` when climbing from (x, z): the point on
 * its top nearest her, pulled in by half her radius so she is not on the edge.
 */
function computeLanding(
  solid: SolidVolume,
  x: number,
  z: number,
  radius: number,
): readonly [number, number, number] {
  const shape = solid.shape;
  if (shape.kind === "obb") {
    const cos = Math.cos(shape.yaw);
    const sin = Math.sin(shape.yaw);
    const dx = x - shape.cx;
    const dz = z - shape.cz;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const insetX = Math.min(radius * 0.5, shape.hx * 0.5);
    const insetZ = Math.min(radius * 0.5, shape.hz * 0.5);
    const tx = clamp(lx, -shape.hx + insetX, shape.hx - insetX);
    const tz = clamp(lz, -shape.hz + insetZ, shape.hz - insetZ);
    return [
      shape.cx + tx * cos + tz * sin,
      solid.topY,
      shape.cz - tx * sin + tz * cos,
    ];
  }
  if (shape.kind === "cylinder") {
    const dx = x - shape.cx;
    const dz = z - shape.cz;
    const dist = Math.hypot(dx, dz);
    const maxOff = Math.max(0, shape.r - Math.min(radius * 0.5, shape.r * 0.5));
    if (dist <= maxOff || dist < EPS) return [x, solid.topY, z];
    const k = maxOff / dist;
    return [shape.cx + dx * k, solid.topY, shape.cz + dz * k];
  }
  const [cx, cz] = shapeCenter(shape);
  _pt[0] = x;
  _pt[1] = z;
  const nearest = nearestPointOnPolygon(shape.points, _pt);
  const dx = cx - nearest[0];
  const dz = cz - nearest[1];
  const dist = Math.hypot(dx, dz);
  if (dist < EPS) return [cx, solid.topY, cz];
  const inset = Math.min(radius * 0.5, dist * 0.5);
  return [
    nearest[0] + (dx / dist) * inset,
    solid.topY,
    nearest[1] + (dz / dist) * inset,
  ];
}

/** Whether a body-height column at the landing is clear of every other solid. */
function hasHeadroom(
  statics: readonly SolidVolume[],
  dynamics: readonly SolidVolume[],
  solidId: string,
  lx: number,
  topY: number,
  lz: number,
  radius: number,
): boolean {
  const count = queryNearbySolids(statics, dynamics, lx, lz, radius, _headroom);
  const bandMin = topY + EPS;
  const bandMax = topY + BODY_HEIGHT - EPS;
  for (let i = 0; i < count; i++) {
    const other = _headroom[i];
    if (other.id === solidId) continue;
    if (other.topY <= bandMin || other.baseY >= bandMax) continue;
    if (circleVsSolidMtv(lx, lz, radius, other, _mtv)) {
      return false;
    }
  }
  return true;
}

/**
 * Finds the nearest climbable solid within `CLIMB_REACH` and the forward cone
 * whose `topY` is in `(feetY + KNEE_HEIGHT, feetY + CLIMB_MAX_HEIGHT]` and
 * whose landing spot has `BODY_HEIGHT` headroom.
 */
export function climbTarget(
  statics: readonly SolidVolume[],
  dynamics: readonly SolidVolume[],
  x: number,
  z: number,
  yaw: number,
  feetY: number,
  radius: number = BODY_RADIUS,
): ClimbCandidate | null {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const reachRadius = radius + CLIMB_REACH;
  const minTop = feetY + KNEE_HEIGHT;
  const maxTop = feetY + CLIMB_MAX_HEIGHT;
  const count = queryNearbySolids(
    statics,
    dynamics,
    x,
    z,
    reachRadius,
    _nearby,
  );

  let best: ClimbCandidate | null = null;
  let bestGap = Infinity;

  for (let i = 0; i < count; i++) {
    const solid = _nearby[i];
    if (!solid.climbable || !Number.isFinite(solid.topY)) continue;
    if (solid.topY <= minTop || solid.topY > maxTop) continue;
    if (!circleVsSolidMtv(x, z, reachRadius, solid, _mtv)) continue;

    // MTV normal points away from the solid toward the player.
    let dirX = -_mtv.x;
    let dirZ = -_mtv.z;
    const gap = reachRadius - _mtv.depth;
    if (gap < 0) {
      // Player center is inside the shape; fall back to direction toward center.
      const [cx, cz] = shapeCenter(solid.shape);
      const dx = cx - x;
      const dz = cz - z;
      const d = Math.hypot(dx, dz);
      if (d > EPS) {
        dirX = dx / d;
        dirZ = dz / d;
      }
    }
    if (dirX * fx + dirZ * fz < CLIMB_CONE_DOT) continue;
    if (gap >= bestGap) continue;

    const landing = computeLanding(solid, x, z, radius);
    if (
      !hasHeadroom(
        statics,
        dynamics,
        solid.id,
        landing[0],
        landing[1],
        landing[2],
        radius,
      )
    ) {
      continue;
    }

    bestGap = gap;
    best = { solid, landing };
  }

  return best;
}

/**
 * Returns a `role: "seat"` solid if `(x, z, radius)` overlaps it from its open
 * `seatFacing` side (dot > `SEAT_FRONT_DOT`) at `|feetY - baseY| <= 0.30`,
 * skipping seats in exit grace or `occupied`.
 */
export function autoSitCandidate(
  solids: readonly SolidVolume[],
  x: number,
  z: number,
  feetY: number,
  radius: number,
  lastSeatId: string | null,
  exitCooldown: number,
  occupied?: ReadonlySet<string>,
): SolidVolume | null {
  // Suppress all auto-sit triggers briefly after standing so multi-slot
  // benches/sofas cannot immediately snap the player into an adjacent seat.
  if (lastSeatId !== null && exitCooldown > 0) return null;
  let best: SolidVolume | null = null;
  let bestDepth = -1;

  for (let i = 0; i < solids.length; i++) {
    const solid = solids[i];
    if (solid.role !== "seat") continue;
    if (!solid.seatId || !solid.seatFacing) continue;
    if (occupied?.has(solid.seatId)) continue;
    if (Math.abs(feetY - solid.baseY) > SEAT_VERTICAL_TOLERANCE) continue;
    if (!circleVsSolidMtv(x, z, radius, solid, _mtv)) continue;

    // Use the outward contact normal so long benches/sofas still match near either end.
    const dot = _mtv.x * solid.seatFacing[0] + _mtv.z * solid.seatFacing[1];
    if (dot <= SEAT_FRONT_DOT) continue;

    if (_mtv.depth > bestDepth) {
      bestDepth = _mtv.depth;
      best = solid;
    }
  }

  return best;
}

/**
 * Writes unstick recovery coordinates into caller-owned `out` (`x`, `z`) with
 * zero allocations. Leaves `(x, z)` unchanged when clear or past 2 m.
 */
export function unstickFromSolidsInto(
  statics: readonly SolidVolume[],
  dynamics: readonly SolidVolume[],
  x: number,
  z: number,
  feetY: number,
  radius: number,
  out: { x: number; z: number },
): boolean {
  const bandMin = feetY + KNEE_HEIGHT;
  const bandMax = feetY + BODY_HEIGHT;
  let px = x;
  let pz = z;

  const count = queryNearbySolids(
    statics,
    dynamics,
    x,
    z,
    radius + UNSTICK_MAX_DISTANCE,
    _nearby,
  );
  if (count === 0) {
    out.x = x;
    out.z = z;
    return false;
  }

  for (let iter = 0; iter < UNSTICK_MAX_ITERS; iter++) {
    let moved = false;
    for (let i = 0; i < count; i++) {
      const solid = _nearby[i];
      if (solid.topY <= bandMin || solid.baseY >= bandMax) continue;
      if (circleVsSolidMtv(px, pz, radius, solid, _mtv)) {
        px += _mtv.x * _mtv.depth;
        pz += _mtv.z * _mtv.depth;
        moved = true;
      }
    }
    if (!moved) break;
  }

  if (
    Math.hypot(px - x, pz - z) > UNSTICK_MAX_DISTANCE ||
    (px === x && pz === z)
  ) {
    out.x = x;
    out.z = z;
    return false;
  }
  out.x = px;
  out.z = pz;
  return true;
}

/**
 * Pushes a circle overlapping solid geometry in the vertical band
 * `[feetY + KNEE_HEIGHT, feetY + BODY_HEIGHT]` out to the nearest clear spot
 * within `2 m`. Returns the original `[x, z]` if no clear spot is found.
 */
export function unstickFromSolids(
  statics: readonly SolidVolume[],
  dynamics: readonly SolidVolume[],
  x: number,
  z: number,
  feetY: number,
  radius: number = BODY_RADIUS,
): Vec2 {
  const out = { x, z };
  unstickFromSolidsInto(statics, dynamics, x, z, feetY, radius, out);
  return out.x === x && out.z === z ? [x, z] : [out.x, out.z];
}
