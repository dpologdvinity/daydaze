// WCAG contrast math for the design tokens: composites a translucent color
// over a backdrop and computes the contrast ratio. Pure; used by contrast.test.ts.

/** An opaque sRGB color as 0-255 red, green, blue channels. */
export type Rgb = readonly [number, number, number];

/** Parses `#rrggbb` into 0-255 channels. */
export function parseHex(hex: string): Rgb {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`not a #rrggbb color: ${hex}`);
  return [
    parseInt(m[1] ?? "", 16),
    parseInt(m[2] ?? "", 16),
    parseInt(m[3] ?? "", 16),
  ];
}

/** Source-over composite of `fg` at `alpha` (0-1) on an opaque `bg`. */
export function composite(fg: Rgb, alpha: number, bg: Rgb): Rgb {
  const mix = (i: 0 | 1 | 2) => fg[i] * alpha + bg[i] * (1 - alpha);
  return [mix(0), mix(1), mix(2)];
}

/** WCAG relative luminance of an sRGB color. */
export function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio (1 to 21) between two opaque colors. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}
