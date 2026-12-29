// Translates the player's hair swatch to the color used by hair materials.
// Used by `HumanDoll.tsx` and `sourceHairDye.ts`.
import { Color, SRGBColorSpace } from "three";

/**
 * Hair-material color for a swatch. "original" maps to a near-black brown
 * (#1b1014). Lightness is floored at 0.05 so pure black keeps visible detail.
 */
export function hairDye(color: string): Color {
  const base = new Color(color === "original" ? "#1b1014" : color);
  const hsl = { h: 0, s: 0, l: 0 };
  // A small floor keeps detail in pure black. Measure it in the same color
  // space as the swatch so it doesn't lift Ink and other dark dyes.
  base.getHSL(hsl, SRGBColorSpace);
  if (hsl.l < 0.05) base.setHSL(hsl.h, hsl.s, 0.05, SRGBColorSpace);
  return base;
}
