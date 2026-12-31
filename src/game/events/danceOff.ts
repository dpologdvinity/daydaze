// Pulse's dance-off: every few minutes the DJ calls one, and for half a
// minute the floor scores whoever keeps dancing. Same clock for everyone, so
// it is a pure function of the time (DanceOffHud and DanceOffSign in
// src/client/rooms/nightlife/pulse/ read it).

/** Seconds from the start of one dance-off to the start of the next. */
export const DANCE_OFF_EVERY = 300;
/** How long each dance-off runs, seconds. */
export const DANCE_OFF_SECONDS = 30;

/** `left`: seconds until it ends; `startsIn`: seconds until the next one. */
export type DanceOffState =
  { on: true; left: number } | { on: false; startsIn: number };

/** Whether a dance-off is on at `t` seconds; allocation-free, for per-frame callers. */
export function danceOffOn(t: number): boolean {
  return (
    ((t % DANCE_OFF_EVERY) + DANCE_OFF_EVERY) % DANCE_OFF_EVERY <
    DANCE_OFF_SECONDS
  );
}

/** Where the dance-off clock stands at `t` seconds. */
export function danceOffAt(t: number): DanceOffState {
  const into = ((t % DANCE_OFF_EVERY) + DANCE_OFF_EVERY) % DANCE_OFF_EVERY;
  return into < DANCE_OFF_SECONDS
    ? { on: true, left: DANCE_OFF_SECONDS - into }
    : { on: false, startsIn: DANCE_OFF_EVERY - into };
}

/** Which dance-off `t` falls in (or follows; counts from 0 at t = 0), to tell one from the next. */
export function danceOffIndex(t: number): number {
  return Math.floor(t / DANCE_OFF_EVERY);
}
