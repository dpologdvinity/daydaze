// Tracks mini-golf putt playback against the current frame index and triggers
// club strike, rail/bumper impacts, soft green rolling loop and cup drop
// without allocating inside `useFrame`. `../MiniGolf.tsx` calls `update` every
// frame with the putt being replayed and the frame index it has reached
// (`SAMPLE_RATE` frames per second); the synthesis is `src/audio/minigolfAudio.ts`.

import {
  createGolfRollLoop,
  playCupDrop,
  playGolfImpact,
  playPuttStrike,
  type GolfRollLoop,
} from "../../../../audio/minigolfAudio.ts";
import {
  PUTT_SPEED,
  SAMPLE_RATE,
  type PuttHit,
  type PuttResult,
} from "../../../../game/minigames/minigolf.ts";

/** Where the tracker sends its sounds (swappable, so tests can record them).
 * Each play method returns whether a sound actually started. */
export interface GolfAudioSink {
  playStrike(strength: number): boolean;
  playImpact(kind: PuttHit["kind"], speed: number): boolean;
  playCupDrop(): boolean;
  createRollLoop(): GolfRollLoop;
}

/** The real Web Audio sink. */
const DEFAULT_SINK: GolfAudioSink = {
  playStrike: playPuttStrike,
  playImpact: playGolfImpact,
  playCupDrop,
  createRollLoop: createGolfRollLoop,
};

/** Drives putt sounds from playback progress. */
export interface GolfAudioTracker {
  /** Advances sound playback to `frameIndex` of `putt` (or stops if null). */
  update(putt: PuttResult | null, frameIndex: number): void;
  /** Stops any active roll loop and resets tracking (hole reset or exit). */
  reset(): void;
}

/** The club strike's loudness 0.1..1 from the ball's first-frame speed, mapped
 * across the rules' `PUTT_SPEED` range (0.5 if there is no motion to measure). */
function initialStrength(putt: PuttResult): number {
  if (putt.frames.length < 2) return 0.5;
  const a = putt.frames[0];
  const b = putt.frames[1];
  const speed = Math.hypot(b[0] - a[0], b[1] - a[1]) * SAMPLE_RATE;
  const span = PUTT_SPEED[1] - PUTT_SPEED[0];
  return Math.min(1, Math.max(0.1, (speed - PUTT_SPEED[0]) / span));
}

/**
 * Creates a zero-allocation per-frame tracker that drives mini-golf contact
 * sounds from a `PuttResult` playback stream: one strike when a new putt
 * appears, an impact per recorded hit as the frame index passes it, a roll
 * loop whose pitch follows the ball's speed, and a cup drop once if the putt
 * is holed. Passing a null putt resets it.
 */
export function createGolfAudioTracker(
  sink: GolfAudioSink = DEFAULT_SINK,
): GolfAudioTracker {
  const rollLoop = sink.createRollLoop();
  let activePutt: PuttResult | null = null;
  let nextHitIndex = 0;
  let playedDrop = false;

  const reset = (): void => {
    rollLoop.stop();
    activePutt = null;
    nextHitIndex = 0;
    playedDrop = false;
  };

  return {
    update(putt: PuttResult | null, frameIndex: number): void {
      if (!putt) {
        if (activePutt !== null) reset();
        return;
      }

      if (activePutt !== putt) {
        rollLoop.stop();
        activePutt = putt;
        nextHitIndex = 0;
        playedDrop = false;
        sink.playStrike(initialStrength(putt));
      }

      const hits = putt.hits;
      while (
        nextHitIndex < hits.length &&
        hits[nextHitIndex].frame <= frameIndex
      ) {
        const hit = hits[nextHitIndex];
        nextHitIndex += 1;
        sink.playImpact(hit.kind, hit.speed);
      }

      const lastFrame = putt.frames.length - 1;
      if (lastFrame < 0 || frameIndex >= lastFrame) {
        rollLoop.stop();
        if (putt.holed && !playedDrop) {
          playedDrop = true;
          sink.playCupDrop();
        }
        return;
      }

      const cur = putt.frames[Math.max(0, frameIndex)];
      const next = putt.frames[Math.max(0, frameIndex) + 1];
      const speed =
        Math.hypot(next[0] - cur[0], next[1] - cur[1]) * SAMPLE_RATE;
      rollLoop.setSpeed(speed);
    },
    reset,
  };
}
