// Updates city sign point lights from planned sign presence rather than prior
// intensity, so storms or dusk transitions light signs while stationary.

import { LIGHT_INTENSITY } from "../../game/city/tuning.ts";

/**
 * Updates each mounted sign light from `signs[i]` presence, not prior intensity.
 * `litNeon` (0..1) is how lit the neon is now; `power` (0..1) is a separate
 * multiplier (e.g. a blackout). `lightBase` receives the unscaled intensity so
 * callers can reapply flicker or other modulation later.
 */
export function updateSignLights(
  lights: readonly ({ intensity: number } | null)[],
  signs: readonly ({ color: string } | undefined)[],
  lightBase: number[],
  litNeon: number,
  power: number,
): void {
  for (let i = 0; i < lights.length; i++) {
    const light = lights[i];
    if (!light) continue;
    const base = signs[i] ? LIGHT_INTENSITY * litNeon : 0;
    lightBase[i] = base;
    light.intensity = base * power;
  }
}
