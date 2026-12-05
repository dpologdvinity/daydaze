// Dancers doing the same dance near each other move as one: every doll that
// starts a dance clip takes its place in the loop from a shared clock, so a
// crowd's line dance (or two players who pick the same move) lands together.
// The clock is the club's beat clock when music plays (a loop turns over on
// the track's first beat) and the wall clock otherwise. Pure.

/** The playing track's grid: its tempo and the audio second its first beat fell on. */
export type Tempo = { bpm: number; startedAt: number };

/** Effective dance BPM: folds fast tempos (>160 BPM) to half-time. */
export function danceBpm(bpm: number): number {
  return bpm > 160 ? bpm / 2 : bpm;
}

/**
 * Playback rate that snaps a clip of `period` seconds to an integer number of
 * beats at `tempo.bpm`, so loops stay locked to the beat grid. Returns 1 when
 * no valid tempo is playing.
 */
export function danceRate(tempo: Tempo | null, period: number): number {
  if (
    !tempo ||
    !Number.isFinite(tempo.bpm) ||
    !(tempo.bpm > 0) ||
    !(period > 0)
  )
    return 1;
  const bpm = danceBpm(tempo.bpm);
  const beats = Math.max(1, Math.round((period * bpm) / 60));
  const targetPeriod = (beats * 60) / bpm;
  return period / targetPeriod;
}

/**
 * Beat-scaled time (in 120-BPM seconds, matching moves.ts and pose.ts) for
 * procedural dance poses. Falls back to `fallback` when no tempo is playing.
 */
export function danceTime(
  now: number,
  tempo: Tempo | null,
  fallback: number,
): number {
  if (!tempo || !Number.isFinite(tempo.bpm) || !(tempo.bpm > 0))
    return fallback;
  return (now - tempo.startedAt) * (danceBpm(tempo.bpm) / 120);
}

/** Seconds of the loop to start at, so every doll playing a clip of `period`
 * seconds at `now` (audio seconds with a tempo, wall seconds without) is at the
 * same place in it. With a tempo the loop's first frame falls on the track's
 * first beat and again every `period / rate`; always inside [0, period). */
export function syncOffset(
  now: number,
  tempo: Tempo | null,
  period: number,
  rate = 1,
): number {
  if (!(period > 0)) return 0;
  const phase = ((now - (tempo?.startedAt ?? 0)) * rate) % period;
  return phase < 0 ? phase + period : phase;
}
