// Tracks mini-golf putt playback against the current frame index and triggers
// club strike, rail/bumper impacts, soft green rolling loop and cup drop
// without allocating inside `useFrame`.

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

export interface GolfAudioSink {
  playStrike(strength: number): boolean;
  playImpact(kind: PuttHit["kind"], speed: number): boolean;
  playCupDrop(): boolean;
  createRollLoop(): GolfRollLoop;
}

const DEFAULT_SINK: GolfAudioSink = {
  playStrike: playPuttStrike,
  playImpact: playGolfImpact,
  playCupDrop,
  createRollLoop: createGolfRollLoop,
};

export interface GolfAudioTracker {
  /** Advances sound playback to `frameIndex` of `putt` (or stops if null). */
  update(putt: PuttResult | null, frameIndex: number): void;
  /** Stops any active roll loop and resets tracking (hole reset or exit). */
  reset(): void;
}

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
 * sounds from a `PuttResult` playback stream.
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
