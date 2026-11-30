// Planar oriented-box contacts and impact damage. Callers own and reuse bodies.

export type CrashBody = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  halfWidth: number;
  halfLength: number;
  mass: number;
};

const RESTITUTION = 0.2;

/** Separates overlapping boxes by inverse mass and returns impact energy in joules.
 * The impulse acts along the minimum translation axis and preserves linear momentum. */
export function resolveCrash(a: CrashBody, b: CrashBody): number {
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

/** Repair the active car at the dealership. Cost increases with accumulated damage. */
export function repairPrice(damage: number): number {
  return Math.ceil(damage * 200);
}
