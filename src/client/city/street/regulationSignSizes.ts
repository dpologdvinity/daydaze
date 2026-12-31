// Plate sizes and atlas cell geometry for the street regulation signs, split
// out of `RegulationSigns.tsx` so the aspect math is testable without a canvas.

/** Atlas cell width and height in pixels (every sign gets one cell). */
export const CELL_W = 256;
export const CELL_H = 384;

/** Plate width and height in meters per sign index (same order as the atlas
 * cells; ONE WAY is a wide plate). */
export const SIZES: readonly (readonly [number, number])[] = [
  [0.3, 0.45],
  [0.3, 0.45],
  [0.9, 0.3],
  [0.45, 0.6],
  [0.3, 0.45],
  [0.3, 0.45],
];

/**
 * Height in pixels of a drawing frame that is `CELL_W` wide and has sign
 * `index`'s plate aspect. Each cell is stretched onto its plate, so art drawn
 * in this frame and scaled by `CELL_H / artFrameHeight(index)` shows undistorted.
 */
export function artFrameHeight(index: number): number {
  const [pw, ph] = SIZES[index] ?? [0.3, 0.45];
  return (CELL_W * ph) / pw;
}
