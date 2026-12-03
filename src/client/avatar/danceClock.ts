// The clock dancers share (game/dance/sync.ts): the club's beat clock while
// music plays, the wall clock otherwise. It never starts audio of its own.

import { peekSharedJukeboxController } from "../../audio/sharedJukebox.ts";
import type { Tempo } from "../../game/dance/sync.ts";

export type DanceClock = { now: number; tempo: Tempo | null };

/** Now, and the track's grid when its audio clock is running (else null). */
export function danceClock(): DanceClock {
  const jukebox = peekSharedJukeboxController();
  const audio = jukebox?.audioTime() ?? null;
  const tempo = jukebox?.currentTempo() ?? null;
  return audio !== null && tempo
    ? { now: audio, tempo: { bpm: tempo.bpm, startedAt: tempo.startedAt } }
    : { now: Date.now() / 1000, tempo: null };
}

/** Zero-allocation read into caller-owned buffers for useFrame loops. */
export function readDanceClock(out: DanceClock, tempoBuf: Tempo): DanceClock {
  const jukebox = peekSharedJukeboxController();
  const audio = jukebox?.audioTime() ?? null;
  const tempo = jukebox?.currentTempo() ?? null;
  if (audio !== null && tempo) {
    tempoBuf.bpm = tempo.bpm;
    tempoBuf.startedAt = tempo.startedAt;
    out.now = audio;
    out.tempo = tempoBuf;
  } else {
    out.now = Date.now() / 1000;
    out.tempo = null;
  }
  return out;
}
