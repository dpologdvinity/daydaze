// Audio cues and cancellation-safe playback for Espresso Lab's barista station.
// Reuses existing CC0 café/cup clips alongside espresso-clink.ogg through the
// shared SFX bus so mute and volume controls apply automatically.

import { playControlledSoundFile, type SoundPlayback } from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";

/** A recorded clip and its gain (0..1). */
export type EspressoCue = {
  readonly id: OneShotId;
  readonly gain: number;
};

/** Maps an Espresso Lab ingredient id to the cue played when added. */
export function espressoIngredientCue(
  ingredientId: string,
): EspressoCue | null {
  switch (ingredientId) {
    case "espresso":
      return { id: "street-coffee", gain: 0.55 };
    case "whole":
    case "oat":
    case "foam":
      return { id: "street-coffee", gain: 0.45 };
    case "ice":
      return { id: "street-ice", gain: 0.5 };
    case "caramel":
    case "vanilla":
    case "ube":
      return { id: "street-pour", gain: 0.45 };
    case "cinnamon":
      return { id: "espresso-clink", gain: 0.45 };
    default:
      return null;
  }
}

/** Cue played when handing over an order at the espresso counter: `over`
 * (this serve ended the shift) is the checkout ding, `right` a ceramic clink, else a
 * dull wrong-order clink. */
export function espressoServeCue(result: {
  right: boolean;
  over: boolean;
}): EspressoCue {
  if (result.over) return { id: "shop-checkout", gain: 0.65 };
  return result.right
    ? { id: "craft-ceramic", gain: 0.6 }
    : { id: "espresso-clink", gain: 0.4 };
}

/** Cue played when a shift starts and a fresh cup hits the counter. */
export const ESPRESSO_START_CUE: EspressoCue = {
  id: "craft-ceramic",
  gain: 0.45,
};

/** Plays a clip with a gain read live (so a stale one can be silenced mid-
 * decode) and resolves to a stoppable handle, or undefined if it cannot play. */
type ControlledPlayer = (
  id: OneShotId,
  gain: number | (() => number),
) => Promise<SoundPlayback | undefined>;

/**
 * Tracks the latest active Espresso Lab playback so dumping the cup, serving,
 * clocking out, or closing the panel stops long steam/pour clips and cancels
 * any sound still decoding.
 */
export function createEspressoAudioController(
  play: ControlledPlayer = playControlledSoundFile,
) {
  // Bumped on every stop/trigger; a playback from an older generation is stale.
  let generation = 0;
  let active: SoundPlayback | null = null;

  const stop = () => {
    generation += 1;
    const current = active;
    active = null;
    current?.stop();
  };

  const trigger = (cue: EspressoCue | null) => {
    stop();
    if (!cue) return;
    const mine = generation;
    // gain reads 0 once superseded, covering the gap before decode finishes
    void play(cue.id, () => (mine === generation ? cue.gain : 0)).then(
      (playback) => {
        if (!playback) return;
        if (mine !== generation) {
          playback.stop();
          return;
        }
        active = playback;
      },
    );
  };

  return {
    onStart: () => trigger(ESPRESSO_START_CUE),
    onAdd: (ingredientId: string) =>
      trigger(espressoIngredientCue(ingredientId)),
    onEmpty: stop,
    onServe: (result: { right: boolean; over: boolean }) =>
      trigger(espressoServeCue(result)),
    onLeave: stop,
    stop,
  };
}
