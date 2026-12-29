// The Speedway's neon colors, part of `activities/speedway`: shared by the
// track glow strips, the grandstand, the garage and the signs so the whole
// venue uses one palette.
import * as THREE from "three";

/**
 * The palette. Channels run above 1 (linear RGB) so the glow passes the bloom
 * threshold on the high tier; use them only with unlit, un-tone-mapped
 * materials, where values above 1 are meaningful. `Color` instances are
 * shared, so do not mutate them.
 */
export const NEON = {
  pink: new THREE.Color(3.2, 0.35, 2.2),
  cyan: new THREE.Color(0.35, 2.4, 3.0),
  red: new THREE.Color(2.6, 0.2, 0.3),
  white: new THREE.Color(2.2, 2.2, 2.2),
  gold: new THREE.Color(3.0, 2.1, 0.4),
} as const;

/** Alternates cyan (even `i`) and pink (odd `i`) along a run of strips. */
export function neonCycle(i: number): THREE.Color {
  return i % 2 ? NEON.pink : NEON.cyan;
}
