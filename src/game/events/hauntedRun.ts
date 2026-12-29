// The haunted house as a game: find the way out. Every room has three doors
// and one leads deeper; the others hold something that jumps out at you
// (a scare, never gore) and costs nerve. Reach the exit eight rooms in
// before your nerve runs out. Pure and seeded.

/** Rooms to get through to escape. */
export const DEPTH = 8;
/** Scares a run can take before it ends (the starting nerve). */
export const NERVE = 3;
/** Points for each bit of nerve left, and for getting out at all. */
const NERVE_POINTS = 100;
const ESCAPE_POINTS = 200;

/** One run's state. Immutable: `open` returns a new one. */
export type Run = {
  /** Fixes which door is right in every room. */
  seed: number;
  /** Rooms cleared so far; escape at DEPTH. */
  depth: number;
  /** Scares left; the run ends at 0. */
  nerve: number;
  escaped: boolean;
};

/** A fresh run at the entrance with full nerve. */
export const newRun = (seed: number): Run => ({
  seed,
  depth: 0,
  nerve: NERVE,
  escaped: false,
});

/** Which door (0 left, 1 ahead, 2 right) leads on from room `depth`: a hash of
 * the seed and depth, so every player with the same seed finds the same path. */
export function rightDoor(seed: number, depth: number): number {
  const h = Math.imul((seed ^ (depth * 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0;
  return (h >>> 7) % 3;
}

/** Escaped or out of nerve. */
export const runOver = (r: Run) => r.escaped || r.nerve <= 0;

/** Opens `door`: the right one goes a room deeper (and out at DEPTH), a wrong
 * one scares her and costs one nerve. A finished run is returned unchanged. */
export function open(r: Run, door: number): { run: Run; scared: boolean } {
  if (runOver(r)) return { run: r, scared: false };
  if (door === rightDoor(r.seed, r.depth)) {
    const depth = r.depth + 1;
    return { run: { ...r, depth, escaped: depth >= DEPTH }, scared: false };
  }
  return { run: { ...r, nerve: r.nerve - 1 }, scared: true };
}

/** Points for a finished run: 100 per nerve left plus 200 for escaping; 0 if
 * she never got out. */
export const runScore = (r: Run) =>
  r.escaped ? r.nerve * NERVE_POINTS + ESCAPE_POINTS : 0;
