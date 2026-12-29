// Reef wall bounds and fish swim path for the Aquarium room.
// Kept separate from Aquarium.tsx so Node tests can verify the reef stays
// clear of the seal show pool (#2071) without loading React or Three.js.
import type { CreaturePose } from "../../../creatures/Creature.tsx";

/** The reef wall runs along the right side of the hall and stops short of the
 * seal show pool (z 1.6..5) so fish, coral and rock piles never overlap it. */
export const REEF_Z = { z0: -5.5, z1: 1.3 } as const;

/** A fixed pseudo-random value in 0..1 per index, so the reef never reshuffles. */
export function rand(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Reef fish loop in a long thin oval along the right wall, stopping short of
 * the seal show pool. */
export function reef(pose: CreaturePose, t: number, i: number) {
  const lane = rand(i, 10);
  const a = t * (0.4 + rand(i, 11) * 0.5) + i * 1.7;
  const zc = (REEF_Z.z0 + REEF_Z.z1) / 2;
  const rz = (REEF_Z.z1 - REEF_Z.z0) / 2;
  pose.x = 6.5 + lane * 0.5 + Math.cos(a) * 0.35;
  pose.y = 0.7 + rand(i, 12) * 2.6 + Math.sin(a * 2) * 0.1;
  pose.z = zc + Math.sin(a) * rz;
  pose.yaw = Math.atan2(-Math.sin(a) * 0.35, Math.cos(a) * rz);
}
