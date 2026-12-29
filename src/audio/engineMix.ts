// How loud and how fast the recorded engine and tire loops play for a car at
// `speed` (0..1 of its top speed). Pure: soundFiles.ts applies it.

/** Loop gains (0..1 of the SFX bus) and the engine loop's playback rate
 * (1 = recorded pitch). */
export type EngineMix = {
  engine: { level: number; rate: number };
  tire: { level: number };
};

/** Clamps to 0..1; NaN and infinities count as standing still. */
const clamp01 = (x: number) =>
  Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;

/** The idle burble at a standstill; the engine climbs in pitch and the tires
 * hum up with speed. Engine level 0.12..0.32 and rate 0.8x..1.7x are linear
 * in speed; tire level is quadratic (0..0.3) so it is inaudible at a crawl. */
export function engineMix(speed: number): EngineMix {
  const s = clamp01(speed);
  return {
    engine: { level: 0.12 + 0.2 * s, rate: 0.8 + 0.9 * s },
    tire: { level: 0.3 * s * s },
  };
}
