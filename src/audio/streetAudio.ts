// Spatial levels and door transitions for recorded street audio. The callers
// sample these on their existing UI/audio timers, outside the render loop.

/** Gain for a source `distance` meters away: `volume` at the source, falling
 * with a squared curve to 0 at `range`. Inactive or non-finite is silent. */
export function streetAudioLevel(
  active: boolean,
  distance: number,
  range: number,
  volume: number,
): number {
  if (!active || !Number.isFinite(distance) || distance >= range) return 0;
  return volume * (1 - Math.max(0, distance) / range) ** 2;
}

/** Remembered between frames: the last stop index seen, null when the bus is
 * not active. Mutated by busAudioFrame. */
export type BusAudioState = { stop: number | null };

/** One frame of city-bus audio. `stop` >= 0 means parked at that stop (idle
 * engine, door sounds); negative means driving between stops. `cue` is
 * "arrive" or "depart" only on the frame the stop value changes while active.
 * A rider hears the bus at distance 0. Ranges: engine 30 m, door 22 m. */
export function busAudioFrame(
  state: BusAudioState,
  active: boolean,
  stop: number,
  distance: number,
  riding: boolean,
) {
  const previous = state.stop;
  state.stop = active ? stop : null;
  const cue =
    !active || previous === null || previous === stop
      ? null
      : stop >= 0
        ? "arrive"
        : "depart";
  const engine = streetAudioLevel(active, riding ? 0 : distance, 30, 0.2);
  return {
    idle: stop >= 0 ? engine : 0,
    moving: stop < 0 ? engine : 0,
    cue,
    door: streetAudioLevel(active, riding ? 0 : distance, 22, 0.65),
  };
}

/** Night-market levels: crowd murmur within 45 m of the market, stall sizzle
 * within 9 m of the nearest stove. Silent while closed. */
export function marketAudioLevels(
  open: boolean,
  distance: number,
  stoveDistance: number,
) {
  return {
    crowd: streetAudioLevel(open, distance, 45, 0.22),
    sizzle: streetAudioLevel(open, stoveDistance, 9, 0.18),
  };
}
