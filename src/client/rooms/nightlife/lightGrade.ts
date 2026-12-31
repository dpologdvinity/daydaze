// Night-grade support for lights a room animates every frame. NightGrade
// (NightSignature.tsx) dims each light once and records its factor in
// `userData.nightScale`; a room that rewrites `intensity` each frame would
// otherwise erase that dim, so it writes through `setGraded` instead.

import type * as THREE from "three";

/** Sets `light.intensity` to `base` times the night grade's dim factor (1 when no grade is active). */
export function setGraded(light: THREE.Light, base: number): void {
  const k: unknown = light.userData.nightScale;
  light.intensity = typeof k === "number" ? base * k : base;
}
