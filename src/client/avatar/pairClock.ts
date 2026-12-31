// The clock a pair's timed moves run on (moves.ts `synced`: the kisses): wall
// seconds, one clock for every doll on this screen, so both partners lean in
// together where each doll's own clock would drift them apart. (Another
// screen may be a moment ahead or behind; its two dolls agree with each
// other.) The doll lab pins it to shoot one exact moment.

// Seconds the clock is held at, or null to follow the wall clock.
let pinned: number | null = null;

/** Seconds on the pair clock: the pinned time, else wall-clock seconds. */
export const pairNow = (): number => pinned ?? Date.now() / 1000;

/** Holds the pair clock at `seconds` for good (the doll lab's `?at=` flag; there is no unpin). */
export function pinPairClock(seconds: number): void {
  pinned = seconds;
}
