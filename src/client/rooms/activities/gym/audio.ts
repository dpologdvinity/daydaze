// Gym routine audio controller: plays recorded landing, stumble, and crowd
// cues through the shared SFX bus and stops active or pending playback on cancel.

import {
  playControlledSoundFile,
  type SoundPlayback,
} from "../../../../audio/soundFiles.ts";
import type { OneShotId } from "../../../../audio/soundIds.ts";
import type { Mark } from "../../../../game/minigames/gymnastics.ts";

/** Injectable controlled SFX player so unit tests can verify cues and cancel cleanup. */
export type GymSoundPlayer = (
  id: OneShotId,
  gain: number,
) => Promise<SoundPlayback | undefined>;

/** Creates lifecycle hooks for Flip City's floor routine audio. */
export function createGymAudioController(
  play: GymSoundPlayer = playControlledSoundFile,
) {
  /** Playbacks to stop on cancel. Entries are only removed by `stopAll`, so finished clips stay until then. */
  const active = new Set<SoundPlayback>();
  /** Bumped on every start and leave; a decode that resolves under an older value is stale and is stopped. */
  let generation = 0;

  const stopAll = () => {
    generation += 1;
    for (const playback of active) {
      try {
        playback.stop();
      } catch {
        /* already stopped */
      }
    }
    active.clear();
  };

  /** Plays one cue at `gain` (0 to 1); a rejected or missing playback is ignored. */
  const trigger = (id: OneShotId, gain: number) => {
    const token = generation;
    void play(id, gain)
      .then((playback) => {
        if (!playback) return;
        // Stop immediately if the routine was cancelled or restarted during decode.
        if (token !== generation) {
          try {
            playback.stop();
          } catch {
            /* already stopped */
          }
          return;
        }
        active.add(playback);
      })
      .catch(() => undefined);
  };

  return {
    onStart() {
      stopAll();
      trigger("gym-mat-land", 0.4);
    },
    /** Landing thump by how well the element was stuck; a miss is a stumble, quieter when the cue just timed out. */
    onMark(mark: Mark, _element: number, source: "press" | "timeout") {
      if (mark === "stuck") trigger("gym-mat-land", 0.72);
      else if (mark === "near") trigger("gym-mat-land", 0.48);
      else trigger("gym-stumble", source === "timeout" ? 0.42 : 0.6);
    },
    /** The crowd cheers harder for a judges' score of 9 or more. */
    onOver(judges: number) {
      trigger("fight-cheer", judges >= 9 ? 0.55 : 0.35);
    },
    onLeave: stopAll,
    /** Number of currently tracked playback handles (for tests). */
    activeCount: () => active.size,
  };
}
