// Fixed-timestep clock for the driving physics: turns variable frame times into
// whole ticks at TICK_HZ, with a cap so a long pause does not run a burst of
// catch-up ticks. Every driving session (speedway/session.ts) and the city
// traffic step through this.

/** Physics ticks per second for every car. */
export const TICK_HZ = 50;
/** Most ticks one frame may run (a quarter second's worth, so a slow device
 * at 4 fps still runs in real time); time beyond that is dropped. */
export const MAX_TICKS_PER_FRAME = 12;

/** Seconds per tick. */
const TICK = 1 / TICK_HZ;

/** Leftover time in seconds, carried between frames; start at 0. */
export type StepClock = { accumulator: number };

/**
 * Runs `step` once per whole fixed tick of `dtSeconds` (a NaN or negative dt
 * counts as 0) and returns the interpolation alpha in [0, 1): how far the
 * leftover time is into the next tick. After a long pause (a backgrounded tab)
 * at most MAX_TICKS_PER_FRAME run and the rest is dropped.
 */
export function advance(
  clock: StepClock,
  dtSeconds: number,
  step: () => void,
): number {
  const dt = Number.isNaN(dtSeconds) || dtSeconds < 0 ? 0 : dtSeconds;
  clock.accumulator = Math.min(
    clock.accumulator + dt,
    TICK * (MAX_TICKS_PER_FRAME + 1),
  );
  let ticks = 0;
  while (clock.accumulator >= TICK && ticks < MAX_TICKS_PER_FRAME) {
    step();
    clock.accumulator -= TICK;
    ticks++;
  }
  if (clock.accumulator >= TICK) clock.accumulator %= TICK;
  return clock.accumulator / TICK;
}
