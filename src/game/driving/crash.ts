// Planar oriented-box contacts and impact damage. Callers own and reuse bodies.

export type CarFootprint = {
  x: number;
  z: number;
  yaw: number;
  halfWidth: number;
  halfLength: number;
};

export type CrashBody = CarFootprint & {
  vx: number;
  vz: number;
  mass: number;
};

const RESTITUTION = 0.2;

/** Minimum translation distance for overlapping vehicle footprints, or zero
 * for disjoint boxes. When supplied, normal points from a toward b. */
export function overlapDepth(
  a: CarFootprint,
  b: CarFootprint,
  normal?: { x: number; z: number },
): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const reach = a.halfWidth + a.halfLength + b.halfWidth + b.halfLength;
  if (dx * dx + dz * dz >= reach * reach) return 0;

  const ax = Math.sin(a.yaw);
  const az = Math.cos(a.yaw);
  const bx = Math.sin(b.yaw);
  const bz = Math.cos(b.yaw);
  let depth = Infinity;
  let nx = 0;
  let nz = 0;
  for (let axis = 0; axis < 4; axis++) {
    const fx = axis < 2 ? ax : bx;
    const fz = axis < 2 ? az : bz;
    const x = axis % 2 === 0 ? fx : fz;
    const z = axis % 2 === 0 ? fz : -fx;
    const distance = dx * x + dz * z;
    const overlap =
      a.halfLength * Math.abs(ax * x + az * z) +
      a.halfWidth * Math.abs(az * x - ax * z) +
      b.halfLength * Math.abs(bx * x + bz * z) +
      b.halfWidth * Math.abs(bz * x - bx * z) -
      Math.abs(distance);
    if (overlap <= 0) return 0;
    if (overlap < depth) {
      depth = overlap;
      nx = distance < 0 ? -x : x;
      nz = distance < 0 ? -z : z;
    }
  }

  if (normal) {
    normal.x = nx;
    normal.z = nz;
  }
  return depth;
}

const contactNormal = { x: 0, z: 0 };
const _ax = new Float64Array(4);
const _az = new Float64Array(4);
const _bx = new Float64Array(4);
const _bz = new Float64Array(4);
const _sep = { x: 0, z: 0 };
const _probe: CarFootprint = {
  x: 0,
  z: 0,
  yaw: 0,
  halfWidth: 0,
  halfLength: 0,
};

const CONTACT_EPS = 1e-4;
const MAX_SWEEP_ITERS = 32;

function writeCorners(
  box: CarFootprint,
  xs: Float64Array,
  zs: Float64Array,
): void {
  const fx = Math.sin(box.yaw);
  const fz = Math.cos(box.yaw);
  const rx = fz;
  const rz = -fx;
  const lx = fx * box.halfLength;
  const lz = fz * box.halfLength;
  const wx = rx * box.halfWidth;
  const wz = rz * box.halfWidth;
  xs[0] = box.x + lx + wx;
  zs[0] = box.z + lz + wz;
  xs[1] = box.x + lx - wx;
  zs[1] = box.z + lz - wz;
  xs[2] = box.x - lx - wx;
  zs[2] = box.z - lz - wz;
  xs[3] = box.x - lx + wx;
  zs[3] = box.z - lz + wz;
}

/**
 * Exact Euclidean distance between two oriented vehicle footprints, or zero
 * when overlapping. When supplied, `normal` points from `a` toward `b`.
 */
export function boxDistance(
  a: CarFootprint,
  b: CarFootprint,
  normal?: { x: number; z: number },
): number {
  if (overlapDepth(a, b, normal) > 0) return 0;
  writeCorners(a, _ax, _az);
  writeCorners(b, _bx, _bz);

  let bestSq = Infinity;
  let bestDx = 0;
  let bestDz = 0;

  // Corners of A against edges of B (closest - corner points from A to B).
  for (let i = 0; i < 4; i++) {
    const px = _ax[i];
    const pz = _az[i];
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) & 3;
      const sx = _bx[j];
      const sz = _bz[j];
      const ex = _bx[k] - sx;
      const ez = _bz[k] - sz;
      const lenSq = ex * ex + ez * ez;
      const t =
        lenSq > 0
          ? Math.max(0, Math.min(1, ((px - sx) * ex + (pz - sz) * ez) / lenSq))
          : 0;
      const dx = sx + ex * t - px;
      const dz = sz + ez * t - pz;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        bestDx = dx;
        bestDz = dz;
      }
    }
  }

  // Corners of B against edges of A (corner - closest points from A to B).
  for (let i = 0; i < 4; i++) {
    const px = _bx[i];
    const pz = _bz[i];
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) & 3;
      const sx = _ax[j];
      const sz = _az[j];
      const ex = _ax[k] - sx;
      const ez = _az[k] - sz;
      const lenSq = ex * ex + ez * ez;
      const t =
        lenSq > 0
          ? Math.max(0, Math.min(1, ((px - sx) * ex + (pz - sz) * ez) / lenSq))
          : 0;
      const dx = px - (sx + ex * t);
      const dz = pz - (sz + ez * t);
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        bestDx = dx;
        bestDz = dz;
      }
    }
  }

  const dist = Math.sqrt(bestSq);
  if (normal && dist > 0) {
    normal.x = bestDx / dist;
    normal.z = bestDz / dist;
  }
  return dist;
}

/**
 * Continuous swept collision test (conservative advancement) for a disjoint
 * footprint moving by `(dx, dz)` and rotating by `yawDelta` against static
 * `obstacle`. Zero allocations; writes outward normal from moving box toward
 * `obstacle` on contact.
 */
export function sweepBoxHits(
  from: CarFootprint,
  dx: number,
  dz: number,
  yawDelta: number,
  obstacle: CarFootprint,
  normal?: { x: number; z: number },
): boolean {
  const radius = Math.hypot(from.halfWidth, from.halfLength);
  const maxRotSpeed = radius * Math.abs(yawDelta);
  _probe.halfWidth = from.halfWidth;
  _probe.halfLength = from.halfLength;

  let t = 0;
  for (let iter = 0; iter < MAX_SWEEP_ITERS; iter++) {
    _probe.x = from.x + dx * t;
    _probe.z = from.z + dz * t;
    _probe.yaw = from.yaw + yawDelta * t;
    const dist = boxDistance(_probe, obstacle, _sep);
    const closing = Math.max(0, dx * _sep.x + dz * _sep.z) + maxRotSpeed;
    if (closing <= 1e-12) return false;
    if (dist <= CONTACT_EPS) {
      if (normal) {
        normal.x = _sep.x;
        normal.z = _sep.z;
      }
      return true;
    }
    const dt = dist / closing;
    if (t + dt > 1) return false;
    t += dt;
  }

  // Fallback check at the endpoint if asymptotic grazing exhausts iterations.
  _probe.x = from.x + dx;
  _probe.z = from.z + dz;
  _probe.yaw = from.yaw + yawDelta;
  return boxDistance(_probe, obstacle, normal) <= CONTACT_EPS;
}

/** Separates overlapping boxes by inverse mass and returns impact energy in joules.
 * The impulse acts along the minimum translation axis and preserves linear momentum. */
export function resolveCrash(a: CrashBody, b: CrashBody): number {
  const depth = overlapDepth(a, b, contactNormal);
  if (depth === 0) return 0;
  const { x: nx, z: nz } = contactNormal;
  const inverseA = 1 / a.mass;
  const inverseB = 1 / b.mass;
  const reduced = 1 / (inverseA + inverseB);
  const separation = (depth + 1e-6) * reduced;
  a.x -= separation * inverseA * nx;
  a.z -= separation * inverseA * nz;
  b.x += separation * inverseB * nx;
  b.z += separation * inverseB * nz;

  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (closing <= 0) return 0;
  const impulse = (1 + RESTITUTION) * reduced * closing;
  a.vx -= impulse * inverseA * nx;
  a.vz -= impulse * inverseA * nz;
  b.vx += impulse * inverseB * nx;
  b.vz += impulse * inverseB * nz;
  return 0.5 * reduced * closing * closing;
}

export function impactDamage(damage: number, joules: number): number {
  return Math.min(1, damage + Math.max(0, joules - 500) / 80000);
}

/** 0 clean, 1 scuffed, 2 dented, 3 smoking. */
export function damageStage(damage: number): 0 | 1 | 2 | 3 {
  if (damage >= 0.65) return 3;
  if (damage >= 0.25) return 2;
  return damage >= 0.05 ? 1 : 0;
}
