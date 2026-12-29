// Eye-adaptation (auto-exposure) math for the Realistic tier. Pure, so the
// luminance-to-exposure curve and adaptation speeds are unit-tested and shared
// with the GPU post-processing pass.

/** Tuning for the auto-exposure curve; `exposureForLuminance` and
 * `adaptLuminance` read these, and the post-processing pass shares them. */
export const EXPOSURE_DEFAULTS = {
  /** Middle-gray key value in linear luminance. */
  key: 0.18,
  /** Floor on measured scene luminance so pitch-black rooms don't blow out. */
  minLuminance: 0.02,
  /** Minimum exposure multiplier (prevents overly dark bright exteriors). */
  minExposure: 0.55,
  /** Maximum exposure multiplier (lifts dark interiors without washing out). */
  maxExposure: 2.2,
  /** Adaptation rate (1/s) when stepping into brighter light (faster). */
  speedUp: 2.4,
  /** Adaptation rate (1/s) when stepping into darker rooms (slower). */
  speedDown: 1.2,
} as const;

/** Target exposure multiplier for a scene's average linear luminance. */
export function exposureForLuminance(avgLum: number): number {
  if (!Number.isFinite(avgLum)) return 1;
  const clampedLum = Math.max(EXPOSURE_DEFAULTS.minLuminance, avgLum);
  const raw = EXPOSURE_DEFAULTS.key / clampedLum;
  return Math.min(
    EXPOSURE_DEFAULTS.maxExposure,
    Math.max(EXPOSURE_DEFAULTS.minExposure, raw),
  );
}

/** Smoothly ease `current` luminance toward `target` over `dt` seconds. */
export function adaptLuminance(
  current: number,
  target: number,
  dt: number,
): number {
  if (!Number.isFinite(dt) || dt <= 0) return current;
  if (!Number.isFinite(current)) return target;
  if (!Number.isFinite(target)) return current;
  const speed =
    target > current ? EXPOSURE_DEFAULTS.speedUp : EXPOSURE_DEFAULTS.speedDown;
  const alpha = 1 - Math.exp(-speed * dt);
  return current + (target - current) * alpha;
}
