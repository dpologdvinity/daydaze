// Physical sound cues for Museo ng Little Manila's interactive controls
// (exhibit plaques, display navigation buttons, and the paper field notebook).
// Reuses shipped CC0 clips routed through the shared SFX bus with per-cue
// cooldowns so rapid taps never stack. Browsing static exhibits, vitrines,
// and the community donation display case stays silent.
import {
  playCachedSound,
  preloadSounds,
} from "../../../../audio/soundFiles.ts";

/** Shipped CC0 one-shots reused for museum physical interactions. */
export const MUSEUM_SOUND_IDS = [
  "vending-button",
  "apartment-switch",
  "craft-paper",
] as const;

export type MuseumSoundId = (typeof MUSEUM_SOUND_IDS)[number];

/** Interactive museum cues; donations use `museum-donation` in
 * `useMuseumDonations`, not this table. */
export type MuseumCue =
  | "plaque"
  | "step"
  | "close"
  | "notebook-open"
  | "notebook-close"
  | "trail-start"
  | "note-collect";

/** Minimum gap (ms) before the same museum cue may trigger again. */
export const MUSEUM_CUE_COOLDOWN_MS = 140;

/** Quiet gallery-appropriate levels and slight pitch offsets per action. */
export const MUSEUM_CUE_CONFIG: Readonly<
  Record<MuseumCue, { id: MuseumSoundId; gain: number; rate: number }>
> = {
  plaque: { id: "vending-button", gain: 0.36, rate: 0.94 },
  step: { id: "apartment-switch", gain: 0.3, rate: 1.04 },
  close: { id: "apartment-switch", gain: 0.24, rate: 0.86 },
  "notebook-open": { id: "craft-paper", gain: 0.36, rate: 1.0 },
  "notebook-close": { id: "craft-paper", gain: 0.26, rate: 0.9 },
  "trail-start": { id: "craft-paper", gain: 0.42, rate: 1.06 },
  "note-collect": { id: "craft-paper", gain: 0.48, rate: 1.12 },
};

/** A cooldown-guarded player. `play` returns whether a sound started;
 * `reset` forgets every cooldown. */
export type MuseumSoundPlayer = {
  play: (cue: MuseumCue) => boolean;
  reset: () => void;
};

/** Creates a cooldown-guarded cue player bound to the provided sink (returns
 * true when a clip started) and clock (ms). Both default to the live audio bus
 * and `performance.now()`, and are injectable for tests. */
export function createMuseumSoundPlayer(
  play: (
    id: MuseumSoundId,
    gain: number,
    rate: number,
  ) => boolean = playCachedSound,
  now: () => number = () =>
    typeof performance !== "undefined" ? performance.now() : Date.now(),
): MuseumSoundPlayer {
  const lastPlayed = new Map<MuseumCue, number>();
  return {
    play(cue: MuseumCue): boolean {
      const t = now();
      const prev = lastPlayed.get(cue);
      if (prev !== undefined && t - prev < MUSEUM_CUE_COOLDOWN_MS) return false;
      const { id, gain, rate } = MUSEUM_CUE_CONFIG[cue];
      // Record the timestamp only when playback succeeds so a muted or locked
      // audio bus does not swallow the first unlocked cue.
      const played = play(id, gain, rate);
      if (played) lastPlayed.set(cue, t);
      return played;
    },
    reset(): void {
      lastPlayed.clear();
    },
  };
}

// One shared player so every panel throttles against the same timestamps.
const defaultPlayer = createMuseumSoundPlayer();

/** Plays a physical museum interaction cue through the shared SFX bus. */
export function playMuseumCue(cue: MuseumCue): boolean {
  return defaultPlayer.play(cue);
}

/** Preloads the museum's interactive cue clips when the audio bus is running. */
export function preloadMuseumSounds(
  preloadFn: typeof preloadSounds = preloadSounds,
): void {
  preloadFn(MUSEUM_SOUND_IDS);
}
