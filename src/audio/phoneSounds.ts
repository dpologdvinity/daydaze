// In-game phone, delivery notification, and chat cues routed through the
// shared SFX bus. Incoming cues only play while the tab is in the foreground,
// respect per-cue cooldowns, and skip duplicate events within a short window
// so remounts, history loads, or message bursts do not spam the player.
import { playSoundFile, preloadSounds, type OneShotId } from "./soundFiles.ts";
import { PHONE_SOUND_IDS } from "./soundIds.ts";

export { PHONE_SOUND_IDS };

/** Supported phone and message sound cues. */
export type PhoneCue =
  "order" | "message-sent" | "message-received" | "notification";

/** Per-cue tuning: the clip, its gain (0..1), the minimum ms between plays,
 * and whether it announces something from someone else (`incoming`). */
type CueConfig = {
  id: OneShotId;
  gain: number;
  cooldownMs: number;
  incoming: boolean;
};

/** Quiet UI levels and cooldowns per cue. Incoming cues are gated on foreground visibility. */
export const PHONE_CUE_CONFIG: Record<PhoneCue, CueConfig> = {
  order: {
    id: "phone-message-pop",
    gain: 0.35,
    cooldownMs: 150,
    incoming: false,
  },
  "message-sent": {
    id: "phone-message-sent",
    gain: 0.35,
    cooldownMs: 150,
    incoming: false,
  },
  "message-received": {
    id: "phone-message-received",
    gain: 0.32,
    cooldownMs: 400,
    incoming: true,
  },
  notification: {
    id: "phone-notification",
    gain: 0.3,
    cooldownMs: 400,
    incoming: true,
  },
};

/** How long a dedupKey suppresses repeats of the same incoming cue. */
const DEDUP_WINDOW_MS = 2000;

export type PhoneCueOptions = {
  /** Optional key to suppress duplicate events within DEDUP_WINDOW_MS. */
  dedupKey?: string;
  /** Play hook (defaults to the shared SFX bus). */
  play?: typeof playSoundFile;
  /** Clock hook in ms (defaults to Date.now). */
  now?: () => number;
  /** Foreground check (defaults to document.hidden when available). */
  isHidden?: () => boolean;
};

/** `playCue` returns true if the cue played; `preload` warms the clips;
 * `reset` forgets cooldown and dedup history (used by tests). */
export type PhoneAudioController = {
  playCue: (cue: PhoneCue, options?: PhoneCueOptions) => boolean;
  preload: (preloadFn?: typeof preloadSounds) => void;
  reset: () => void;
};

/** True when the tab is in the background; false in Node (no document). */
const defaultIsHidden = (): boolean =>
  typeof document !== "undefined" && document.hidden;

/** Creates an isolated cue controller with per-cue cooldown and dedup state. */
export function createPhoneAudioController(): PhoneAudioController {
  const lastPlayedAt = new Map<PhoneCue, number>();
  const recentKeys = new Map<string, number>();

  const pruneKeys = (nowMs: number) => {
    for (const [key, seenAt] of recentKeys) {
      if (nowMs - seenAt >= DEDUP_WINDOW_MS) recentKeys.delete(key);
    }
  };

  return {
    playCue(cue, options = {}) {
      const cfg = PHONE_CUE_CONFIG[cue];
      const nowMs = (options.now ?? Date.now)();
      const hidden = (options.isHidden ?? defaultIsHidden)();

      // Incoming notifications stay silent when the tab is backgrounded.
      if (cfg.incoming && hidden) return false;

      // forget expired dedup keys; the key is recorded below even if the
      // cooldown then rejects the cue, so a burst of the same event stays quiet
      pruneKeys(nowMs);
      if (options.dedupKey !== undefined) {
        const scopedKey = `${cue}:${options.dedupKey}`;
        const prev = recentKeys.get(scopedKey);
        if (prev !== undefined && nowMs - prev < DEDUP_WINDOW_MS) return false;
        recentKeys.set(scopedKey, nowMs);
      }

      const last = lastPlayedAt.get(cue);
      if (last !== undefined && nowMs - last < cfg.cooldownMs) return false;

      lastPlayedAt.set(cue, nowMs);
      const play = options.play ?? playSoundFile;
      void play(cfg.id, cfg.gain);
      return true;
    },
    preload(preloadFn = preloadSounds) {
      preloadFn(PHONE_SOUND_IDS);
    },
    reset() {
      lastPlayedAt.clear();
      recentKeys.clear();
    },
  };
}

/** The page-wide controller behind the exported helpers below. */
const sharedController = createPhoneAudioController();

/** Plays a phone or message cue through the shared SFX bus with cooldown/dedup/foreground guards. */
export function playPhoneCue(
  cue: PhoneCue,
  options?: PhoneCueOptions,
): boolean {
  return sharedController.playCue(cue, options);
}

/** Preloads phone and message cue files when the audio context is unlocked. */
export function preloadPhoneSounds(preloadFn?: typeof preloadSounds): void {
  sharedController.preload(preloadFn);
}

/**
 * Pure helper to detect whether a toast id represents a newly arrived
 * notification relative to the previously seen id (preventing replays on
 * remounts or re-renders).
 */
export function isNewToast(
  toast: string | null,
  toastId: number,
  lastSeenId: number,
): boolean {
  return toast !== null && toastId > lastSeenId;
}
