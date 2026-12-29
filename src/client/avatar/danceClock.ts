// The clock dancers share (game/dance/sync.ts): the club's beat clock while
// music plays, the wall clock otherwise. It never starts audio of its own:
// it only peeks at the shared jukebox if one already exists. Read each frame by
// the dolls' dance code (`pose.ts`, `human/anims.ts`).

import { peekSharedJukeboxController } from "../../audio/sharedJukebox.ts";
import type { Tempo } from "../../game/dance/sync.ts";

/** `now` in seconds (the audio clock when music plays, else wall-clock seconds);
 * `tempo` is the beat (bpm and start time on that same clock), or null off the beat clock. */
export type DanceClock = { now: number; tempo: Tempo | null };

/** Reads the shared dance clock into the caller's `out` and `tempoBuf` (this
 * function creates no objects of its own) and returns `out`. `out.tempo` is
 * `tempoBuf` while music plays and null otherwise. */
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
