// A tiny deterministic random stream for the face painter (`faceCanvas.ts`).
// Kept in its own pure module so it is unit-tested without loading the canvas code.

/** A deterministic 0..1 stream (Lehmer LCG) so a face paints the same each time. */
export function seededRand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
