// The clock dancers share (game/dance/sync.ts): the club's beat clock while
// music plays, the wall clock otherwise. It never starts audio of its own.

import { peekSharedJukeboxController } from "../../audio/sharedJukebox.ts";
import type { Tempo } from "../../game/dance/sync.ts";

/** `now` in seconds (audio time or wall time); `tempo` null off the beat clock. */
export type DanceClock = { now: number; tempo: Tempo | null };

/** Zero-allocation read of the shared dance clock into caller-owned buffers. */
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
