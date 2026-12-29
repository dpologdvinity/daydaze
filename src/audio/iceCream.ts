// Distance attenuation for the ice cream truck's recorded music-box jingle.
// Pure; the caller applies the level to the loop in soundFiles.ts.

/** Jingle gain for a truck `distance` meters away: 0.35 at the truck, easing
 * quadratically to silence at 60 m. Non-finite or negative distances are
 * silent. */
export function jingleLevel(distance: number): number {
  return Number.isFinite(distance) && distance >= 0 && distance < 60
    ? 0.35 * (1 - distance / 60) ** 2
    : 0;
}
