// Pure geometry for the video store's poster-atlas skyline bars. Kept apart
// from build.ts (canvas drawing, not unit-testable) so it can be tested alone.

/**
 * Vertical extent of skyline bar `k` on poster `i` within a cell `h` tall:
 * the bar ends at the cell's bottom edge so it never bleeds into the poster below.
 */
export function skylineBar(i: number, k: number, h: number) {
  const top = 110 - ((k * 37 + i) % 40);
  return { top, height: Math.min(90, h - top) };
}
