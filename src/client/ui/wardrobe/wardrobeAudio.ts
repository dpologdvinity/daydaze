// Wardrobe sound playback with short cooldowns so rapid picks do not stack.
// Both cues play through the shared SFX bus (respecting mute and volume).
// Callers: the pickers in this folder (equip) and `SavedLooks.tsx` (save and
// load); the sound files are listed in `src/audio/soundIds.ts`.
import { playSoundFile, preloadSounds } from "../../../audio/soundFiles.ts";
import type { OneShotId } from "../../../audio/soundIds.ts";

/** One-shot sound ids fetched when the dressing room first opens. */
export const WARDROBE_SOUND_IDS: readonly OneShotId[] = [
  "wardrobe-equip",
  "wardrobe-save",
];

/** Quiet fabric rustle gain so dressing stays subtle under room ambience. */
export const WARDROBE_EQUIP_GAIN = 0.35;
/** Soft confirmation gain when saving a look or outfit. */
export const WARDROBE_SAVE_GAIN = 0.45;
/** Minimum spacing between equip cues during rapid tile selection (ms). */
export const EQUIP_COOLDOWN_MS = 120;
/** Minimum spacing between save confirmation cues (ms). */
export const SAVE_COOLDOWN_MS = 200;

/** A sound player; injectable so tests can observe calls without audio. */
type PlayFn = (id: OneShotId, gain: number) => void | Promise<void>;

// performance.now() of the last cue played of each kind, for the cooldowns.
let lastEquipAt = -Infinity;
let lastSaveAt = -Infinity;

// The real player: the shared one-shot sound loader.
const defaultPlay: PlayFn = (id, gain) => playSoundFile(id, gain);

/** Preloads both wardrobe cues through the shared audio loader. */
export function preloadWardrobeSounds(
  preload: (ids: readonly OneShotId[]) => void = preloadSounds,
): void {
  preload(WARDROBE_SOUND_IDS);
}

/**
 * Plays a quiet fabric rustle after a successful equip change.
 * Returns true if the cue was triggered, or false if throttled.
 */
export function playWardrobeEquip(
  now = performance.now(),
  play: PlayFn = defaultPlay,
): boolean {
  if (now - lastEquipAt < EQUIP_COOLDOWN_MS) return false;
  lastEquipAt = now;
  void play("wardrobe-equip", WARDROBE_EQUIP_GAIN);
  return true;
}

/**
 * Plays a short confirmation cue after saving a look or outfit.
 * Returns true if the cue was triggered, or false if throttled.
 */
export function playWardrobeSave(
  now = performance.now(),
  play: PlayFn = defaultPlay,
): boolean {
  if (now - lastSaveAt < SAVE_COOLDOWN_MS) return false;
  lastSaveAt = now;
  void play("wardrobe-save", WARDROBE_SAVE_GAIN);
  return true;
}

/** Resets cooldown timestamps (for tests). */
export function resetWardrobeAudioCooldown(): void {
  lastEquipAt = -Infinity;
  lastSaveAt = -Infinity;
}
