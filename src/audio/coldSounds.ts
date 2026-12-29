// Cold sound effects: real recorded OGG clips, played at once if already
// decoded, else after loading. Procedural Web Audio synthesis is the fallback
// when a clip fails to load or play, and the only path with no `window`
// (headless/test). Routes through the shared SFX bus.

import { coldRoll } from "../game/health/cold.ts";
import {
  playCachedSound,
  playControlledSoundFile,
  preloadSounds,
  type OneShotId,
} from "./soundFiles.ts";
import { burst, sfx } from "./worldSounds.ts";

// Recorded clip ids grouped by voice (male/female) and severity; the combined
// lists feed preloading, the per-voice lists feed playback selection.
const SNEEZE_MALE_IDS = ["sneeze-a", "sneeze-b", "sneeze-c"] as const;
const SNEEZE_FEMALE_IDS = ["sneeze-f", "sneeze-f-b"] as const;
const SNEEZE_IDS = [...SNEEZE_MALE_IDS, ...SNEEZE_FEMALE_IDS] as const;
const COUGH_MILD_MALE_IDS = ["cough-mild", "cough-mild-b"] as const;
const COUGH_MILD_FEMALE_IDS = ["cough-mild-f"] as const;
const COUGH_SEVERE_MALE_IDS = [
  "cough-severe",
  "cough-severe-b",
  "cough-wet",
] as const;
const COUGH_SEVERE_FEMALE_IDS = ["cough-severe-f"] as const;
const COUGH_MILD_IDS = [
  ...COUGH_MILD_MALE_IDS,
  ...COUGH_MILD_FEMALE_IDS,
] as const;
const COUGH_SEVERE_IDS = [
  ...COUGH_SEVERE_MALE_IDS,
  ...COUGH_SEVERE_FEMALE_IDS,
] as const;

/** All recorded cold/flu one-shots to preload ahead of first playback. */
export const COLD_SOUND_IDS: readonly OneShotId[] = [
  ...SNEEZE_IDS,
  "sneeze-buildup",
  ...COUGH_MILD_IDS,
  ...COUGH_SEVERE_IDS,
  "sniffle",
  "nose-blow",
];

/** Preloads all recorded cold/flu audio clips so the real SFX play immediately. */
export function preloadColdSounds(): void {
  preloadSounds(COLD_SOUND_IDS);
}

/**
 * Plays a recorded clip immediately when decoded; in a browser, queues and
 * plays the real recording once loaded and only falls back to synthesis if
 * loading/decoding fails. Returns false in headless/Node environments.
 */
function playRecorded(
  id: OneShotId,
  gain: number,
  rate: number,
  onFallback: () => void,
): boolean {
  if (playCachedSound(id, gain, rate)) return true;
  if (typeof window !== "undefined") {
    void playControlledSoundFile(id, gain).then((played) => {
      if (!played) onFallback();
    });
    return true;
  }
  return false;
}

/** Gain multiplier for a listener `distance` meters away: 1 at 0, then
 * 1 / (1 + 0.4 d), a gentle falloff so a cough across a room is still heard.
 * Callers skip a cue below 0.05 (about 47 m away). */
function distanceScale(distance: number): number {
  if (!Number.isFinite(distance) || distance <= 0) return 1;
  return Math.max(0, 1 / (1 + distance * 0.4));
}

/** The synthesized fallback: a triangle-wave breath sweeping `startHz` to
 * `endHz` (floored at 60 Hz) over `seconds`, decaying from `level`. */
function voicedPuff(
  ctx: AudioContext,
  dest: AudioNode,
  startHz: number,
  endHz: number,
  level: number,
  seconds: number,
  offset = 0,
): void {
  const now = ctx.currentTime + offset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(startHz, now);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(60, endHz),
    now + seconds,
  );
  gain.gain.setValueAtTime(level, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(gain).connect(dest);
  osc.start(now);
  osc.stop(now + seconds + 0.02);
}

/** Plays a rising breath build-up before a big sneeze. */
export function playSneezeBuildUp(distance = 0): void {
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const fallback = () => {
    const audio = sfx();
    if (!audio) return;
    const { ctx, dest } = audio;
    burst(ctx, dest, "bandpass", 950, 0.08 * vol, 0.22, 0, 2.4);
    burst(ctx, dest, "bandpass", 1350, 0.12 * vol, 0.24, 0.34, 2.2);
  };
  if (
    playRecorded(
      "sneeze-buildup",
      0.7 * vol,
      0.96 + coldRoll() * 0.08,
      fallback,
    )
  ) {
    return;
  }
  fallback();
}

/** Plays a sneeze (varied recorded clip matched to voice pool once decoded, else synthesized). */
export function playSneeze(distance = 0, female?: boolean): void {
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const pool =
    female === true
      ? SNEEZE_FEMALE_IDS
      : female === false
        ? SNEEZE_MALE_IDS
        : SNEEZE_IDS;
  const id = pool[Math.floor(coldRoll() * pool.length)] ?? "sneeze-a";
  const fallback = () => {
    const audio = sfx();
    if (!audio) return;
    const { ctx, dest } = audio;
    burst(ctx, dest, "bandpass", 1450, 0.1 * vol, 0.14, 0, 2.2);
    voicedPuff(ctx, dest, 620, 260, 0.09 * vol, 0.16, 0.15);
    burst(ctx, dest, "bandpass", 2100, 0.36 * vol, 0.24, 0.15, 1.2);
    burst(ctx, dest, "highpass", 3400, 0.22 * vol, 0.34, 0.17, 0.75);
  };
  if (playRecorded(id, 0.85 * vol, 0.94 + coldRoll() * 0.12, fallback)) return;
  fallback();
}

/** Plays a cough (voice-matched mild or severe recorded clip once decoded, else synthesized). */
export function playCough(
  severe = false,
  distance = 0,
  female?: boolean,
): void {
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const pool = severe
    ? female === true
      ? COUGH_SEVERE_FEMALE_IDS
      : female === false
        ? COUGH_SEVERE_MALE_IDS
        : ([...COUGH_SEVERE_MALE_IDS, ...COUGH_SEVERE_FEMALE_IDS] as const)
    : female === true
      ? COUGH_MILD_FEMALE_IDS
      : female === false
        ? COUGH_MILD_MALE_IDS
        : ([...COUGH_MILD_MALE_IDS, ...COUGH_MILD_FEMALE_IDS] as const);
  const id = pool[Math.floor(coldRoll() * pool.length)] ?? pool[0];
  const fallback = () => {
    const audio = sfx();
    if (!audio) return;
    const { ctx, dest } = audio;
    const hits = severe ? [0, 0.25, 0.52] : [0];
    const level = (severe ? 0.3 : 0.2) * vol;
    for (let i = 0; i < hits.length; i++) {
      const offset = hits[i];
      const pitch = severe ? 210 - i * 18 : 240;
      voicedPuff(ctx, dest, pitch, pitch * 0.65, level * 0.32, 0.12, offset);
      burst(
        ctx,
        dest,
        "bandpass",
        severe ? 580 : 720,
        level,
        0.17,
        offset,
        2.1,
      );
      burst(
        ctx,
        dest,
        "bandpass",
        1550,
        level * 0.5,
        0.12,
        offset + 0.02,
        1.35,
      );
    }
  };
  if (
    playRecorded(
      id,
      (severe ? 0.85 : 0.65) * vol,
      0.95 + coldRoll() * 0.1,
      fallback,
    )
  ) {
    return;
  }
  fallback();
}

/** Plays a brief nasal sniffle (recorded clip once decoded, else synthesized). */
export function playSniffle(distance = 0): void {
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const fallback = () => {
    const audio = sfx();
    if (!audio) return;
    const { ctx, dest } = audio;
    burst(ctx, dest, "bandpass", 2600, 0.08 * vol, 0.1, 0, 3.0);
    burst(ctx, dest, "bandpass", 3100, 0.11 * vol, 0.14, 0.09, 3.4);
  };
  if (playRecorded("sniffle", 0.6 * vol, 0.94 + coldRoll() * 0.12, fallback)) {
    return;
  }
  fallback();
}

/** Plays a nose blow into a tissue (recorded clip once decoded, else synthesized). */
export function playNoseBlow(distance = 0): void {
  const vol = distanceScale(distance);
  if (vol < 0.05) return;
  const fallback = () => {
    const audio = sfx();
    if (!audio) return;
    const { ctx, dest } = audio;
    burst(ctx, dest, "bandpass", 1200, 0.2 * vol, 0.35, 0, 1.5);
    burst(ctx, dest, "highpass", 2400, 0.1 * vol, 0.28, 0.05, 0.9);
  };
  if (playRecorded("nose-blow", 0.7 * vol, 0.95 + coldRoll() * 0.1, fallback)) {
    return;
  }
  fallback();
}
