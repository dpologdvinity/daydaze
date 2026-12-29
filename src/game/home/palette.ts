// The furniture looks: recolors a model's material color toward a house
// palette while keeping its light and dark (so folds, legs and trim still
// read). Pure; the client feeds it each material's HSL. Used by the apartment
// room when it draws furniture (see decor.ts for the pieces themselves).

/** A color as hue, saturation and lightness, each 0..1 (hue is a turn fraction). */
export type Hsl = { h: number; s: number; l: number };

// Indexed by variant: 1 pink velvet, 2 cream, 3 teal (variant 0 keeps the
// model's own). `h`/`s` are the target hue and saturation (0..1); `lift` is the
// share of the gap to white that lightness closes.
const LOOKS: readonly { h: number; s: number; lift: number }[] = [
  { h: 0, s: 0, lift: 0 },
  { h: 0.93, s: 0.7, lift: 0.18 },
  { h: 0.1, s: 0.38, lift: 0.4 },
  { h: 0.5, s: 0.55, lift: 0.14 },
];

/**
 * The material color a look gives: the look's hue and saturation (grays stay
 * mostly gray), the original lightness lifted a little toward white. An
 * unknown variant or 0 returns `color` unchanged.
 */
export function tintHsl(color: Hsl, variant: number): Hsl {
  const look = LOOKS[variant];
  if (!look || variant === 0) return color;
  const lift = color.l + (1 - color.l) * look.lift;
  return {
    h: look.h,
    // Scale by the original saturation (35% minimum) so grays and trim keep a
    // muted version of the look, while saturated parts take it fully.
    s: look.s * Math.min(1, 0.35 + color.s * 2),
    // Clamp so the result is never pure black or white and still shows folds.
    l: Math.min(0.92, Math.max(0.1, lift)),
  };
}

/** How many looks tintHsl knows (including the original). */
export const TINT_COUNT = LOOKS.length;
