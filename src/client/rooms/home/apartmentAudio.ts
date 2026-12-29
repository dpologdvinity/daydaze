// Short sound cues for apartment furnishing and home uses, routed through
// the shared SFX bus with per-cue cooldowns so rapid taps never stack harshly.
// The sound files are listed in `src/audio/soundIds.ts` (APARTMENT_SOUND_IDS);
// `HomeUses.tsx` and the carry logic call `playApartmentCue`.
import { playCachedSound } from "../../../audio/soundFiles.ts";
import type { APARTMENT_SOUND_IDS } from "../../../audio/soundIds.ts";

export type ApartmentSoundId = (typeof APARTMENT_SOUND_IDS)[number];
/** A cue the apartment can play: furnishing (place, move, remove, rotate,
 * cancel) and use sounds (switch, fridge, oven). */
export type ApartmentCue =
  | "place"
  | "move"
  | "remove"
  | "rotate"
  | "switch"
  | "cancel"
  | "fridge"
  | "oven";

/** Minimum gap (ms) before the same apartment cue may trigger again. */
export const APARTMENT_CUE_COOLDOWN_MS = 120;

/** Which sound each cue plays and how loud (gain) and at what speed (rate);
 * the removal and cancel cues reuse a sound at a lower pitch and volume. */
const CUE_CONFIG: Readonly<
  Record<ApartmentCue, { id: ApartmentSoundId; gain: number; rate: number }>
> = {
  place: { id: "apartment-place", gain: 0.72, rate: 1 },
  move: { id: "apartment-move", gain: 0.68, rate: 1 },
  remove: { id: "apartment-move", gain: 0.6, rate: 0.88 },
  rotate: { id: "apartment-place", gain: 0.55, rate: 1.12 },
  switch: { id: "apartment-switch", gain: 0.68, rate: 1 },
  cancel: { id: "apartment-switch", gain: 0.42, rate: 0.85 },
  fridge: { id: "apartment-fridge", gain: 0.75, rate: 1 },
  oven: { id: "apartment-oven", gain: 0.75, rate: 1 },
};

/** Creates a cooldown-guarded cue player bound to the provided sink and clock
 * (defaults: the shared sound bus and `performance.now()`). `play` returns
 * whether the sound actually played; `reset` forgets the cooldowns. */
export function createApartmentSoundPlayer(
  play: (
    id: ApartmentSoundId,
    gain: number,
    rate: number,
  ) => boolean = playCachedSound,
  now: () => number = () =>
    typeof performance !== "undefined" ? performance.now() : Date.now(),
) {
  const lastPlayed = new Map<ApartmentCue, number>();
  return {
    play(cue: ApartmentCue): boolean {
      const t = now();
      const prev = lastPlayed.get(cue);
      if (prev !== undefined && t - prev < APARTMENT_CUE_COOLDOWN_MS)
        return false;
      const { id, gain, rate } = CUE_CONFIG[cue];
      // Record the timestamp only when playback succeeds or the cooldown gate
      // passed, so a muted/locked bus doesn't swallow the first unlocked cue.
      const played = play(id, gain, rate);
      if (played) lastPlayed.set(cue, t);
      return played;
    },
    reset(): void {
      lastPlayed.clear();
    },
  };
}

const defaultPlayer = createApartmentSoundPlayer();

/** Plays an apartment furnishing or appliance cue on the shared SFX bus. */
export function playApartmentCue(cue: ApartmentCue): boolean {
  return defaultPlayer.play(cue);
}
