// Boardwalk Arcade one-shot sound ids, Skee-Ball cue selection, and cooldown-
// gated playback through the shared SFX bus (soundFiles.ts).

import type { Ring } from "../game/minigames/skeeBall.ts";
import { playCachedSound, playSoundFile } from "./soundFiles.ts";
import { ARCADE_SOUND_IDS } from "./soundIds.ts";

export { ARCADE_SOUND_IDS };
export type ArcadeSoundId = (typeof ARCADE_SOUND_IDS)[number];

/** Score at or above which a Skee-Ball game earns the win fanfare. */
export const SKEE_WIN_SCORE = 150;

/** Minimum spacing between identical arcade cues so rapid taps never stack. */
export const ARCADE_COOLDOWNS: Readonly<Record<ArcadeSoundId, number>> = {
  "arcade-select": 60,
  "arcade-hit": 80,
  "arcade-coin": 120,
  "arcade-bonus": 180,
  "arcade-fail": 180,
  "arcade-win": 500,
  "arcade-gameover": 500,
};

const lastPlayed = new Map<ArcadeSoundId, number>();

/** Chooses the cue when a Skee-Ball hits a ring or drops in the gutter. */
export function skeeScoreSound(ring: Ring): ArcadeSoundId {
  if (ring === 0) return "arcade-fail";
  if (ring >= 50) return "arcade-bonus";
  return "arcade-coin";
}

/** Chooses the end-of-game cue for a finished Skee-Ball round. */
export function skeeEndSound(score: number): ArcadeSoundId {
  return score >= SKEE_WIN_SCORE ? "arcade-win" : "arcade-gameover";
}

/** Clears per-cue cooldown timestamps (used by tests). */
export function resetArcadeCooldowns(): void {
  lastPlayed.clear();
}

/**
 * Plays an arcade cue on the shared SFX bus unless it is still inside its
 * cooldown window. Returns true if playback was triggered.
 */
export function playArcadeSound(
  id: ArcadeSoundId,
  gain = 0.6,
  now = performance.now(),
): boolean {
  const previous = lastPlayed.get(id);
  if (previous !== undefined && now - previous < ARCADE_COOLDOWNS[id]) {
    return false;
  }
  lastPlayed.set(id, now);
  if (!playCachedSound(id, gain)) void playSoundFile(id, gain);
  return true;
}
