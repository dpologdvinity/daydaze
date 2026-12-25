// Spatial levels and door transitions for recorded street audio. The callers
// sample these on their existing UI/audio timers, outside the render loop.
export function streetAudioLevel(
  active: boolean,
  distance: number,
  range: number,
  volume: number,
): number {
  if (!active || !Number.isFinite(distance) || distance >= range) return 0;
  return volume * (1 - Math.max(0, distance) / range) ** 2;
}

export type BusAudioState = { stop: number | null };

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
