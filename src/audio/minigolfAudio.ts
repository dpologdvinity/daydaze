/**
 * Procedural Web Audio contact synthesis for mini-golf (Lagoon Links): putter
 * club strike, curb rail and obstacle bumper impacts, continuous soft green
 * roll loop, and cup drop rattle. All cues route through the shared SFX bus
 * via `sfx()` so global mute and volume apply automatically.
 */

import { burst, sfx } from "./worldSounds.ts";

/** Minimum ball speed (m/s) before the soft green roll loop is audible. */
export const MIN_ROLL_SPEED = 0.04;

/** Two seconds of white noise per context, built once and shared by cues. */
const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>();

/** The cached noise buffer for `ctx`, built on first use. */
function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    const length = ctx.sampleRate * 2;
    buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

/** Clamps to lo..hi; NaN and infinities fall to `lo`. */
function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.min(hi, Math.max(lo, v));
}

/** A pitch sweep f0 to f1 Hz (exponential, fixed when equal) with a decaying
 * envelope from `level`, starting `offset` seconds from now. */
function toneAt(
  ctx: AudioContext,
  dest: AudioNode,
  type: OscillatorType,
  f0: number,
  f1: number,
  level: number,
  duration: number,
  offset = 0,
): void {
  const start = ctx.currentTime + offset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, start);
  if (f1 !== f0) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(1, f1),
      start + duration,
    );
  }
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.setValueAtTime(level, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(dest);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/**
 * Putter face striking a golf ball: a crisp click transient over a solid
 * midrange "tock" and low head thump. `strength` (0..1) scales loudness and
 * brightness from a gentle tap to a full stroke.
 */
export function playPuttStrike(strength = 0.5): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const k = clamp(strength, 0.1, 1);

  burst(ctx, dest, "bandpass", 2400 + k * 900, 0.14 * k, 0.028, 0, 2.2);
  toneAt(ctx, dest, "triangle", 620 + k * 240, 190, 0.18 * k, 0.055);
  toneAt(ctx, dest, "sine", 180 + k * 45, 82, 0.12 * k, 0.065);
  return true;
}

/**
 * Ball bouncing off a wooden curb rail or stone/lighthouse bumper obstacle.
 * `speed` is the inward normal impact speed in m/s.
 */
export function playGolfImpact(
  kind: "rail" | "bumper",
  speed: number,
): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;
  const k = clamp((speed - 0.1) / 5.5, 0.12, 1);

  if (kind === "rail") {
    burst(ctx, dest, "bandpass", 1400 + k * 350, 0.11 * k, 0.035, 0, 1.8);
    toneAt(ctx, dest, "triangle", 360 + k * 80, 140, 0.15 * k, 0.07);
  } else {
    burst(ctx, dest, "bandpass", 2700 + k * 600, 0.13 * k, 0.03, 0, 2.8);
    toneAt(ctx, dest, "triangle", 880 + k * 220, 320, 0.14 * k, 0.055);
    toneAt(ctx, dest, "sine", 1620 + k * 260, 1180, 0.05 * k, 0.05);
  }
  return true;
}

/**
 * Ball dropping into the cup: a quick rim clink, two hollow plastic cup
 * bounces, a light rattle and a low bottom thud.
 */
export function playCupDrop(): boolean {
  const out = sfx();
  if (!out) return false;
  const { ctx, dest } = out;

  toneAt(ctx, dest, "sine", 1280, 1100, 0.08, 0.08, 0);
  toneAt(ctx, dest, "triangle", 480, 250, 0.12, 0.06, 0.055);
  toneAt(ctx, dest, "triangle", 410, 210, 0.09, 0.055, 0.115);
  toneAt(ctx, dest, "sine", 195, 92, 0.14, 0.12, 0.13);
  burst(ctx, dest, "bandpass", 1200, 0.07, 0.09, 0.05, 1.4);
  return true;
}

/** Handle for the live ball-roll loop; see createGolfRollLoop. */
export interface GolfRollLoop {
  /** Updates rolling noise gain/tone for the current ball speed (m/s). */
  setSpeed(speed: number): void;
  /** Stops and disconnects the loop immediately. Safe to call repeatedly. */
  stop(): void;
}

/**
 * Continuous soft brush of a golf ball rolling across putting turf. Uses a
 * single looping noise source whose gain and cutoff track ball speed with zero
 * per-frame allocations once running.
 */
export function createGolfRollLoop(): GolfRollLoop {
  let active: {
    ctx: AudioContext;
    source: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    gain: GainNode;
  } | null = null;

  // A hidden tab stops the loop and a revealed one waits for the next
  // setSpeed call to restart it, so nothing rolls unheard in the background.
  const onVisibilityChange = (): void => {
    if (typeof document !== "undefined" && document.hidden) stop();
  };

  const detachVisibility = (): void => {
    if (
      typeof document !== "undefined" &&
      typeof document.removeEventListener === "function"
    ) {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };

  const stop = (): void => {
    const cur = active;
    if (!cur) return;
    active = null;
    detachVisibility();
    const disconnectAll = (): void => {
      try {
        cur.source.disconnect();
        cur.filter.disconnect();
        cur.gain.disconnect();
      } catch {
        /* ignore */
      }
    };
    try {
      const now = cur.ctx.currentTime;
      cur.source.onended = disconnectAll;
      cur.gain.gain.setTargetAtTime(0.0001, now, 0.015);
      cur.source.stop(now + 0.02);
    } catch {
      /* ignore already-stopped nodes in test doubles */
      disconnectAll();
    }
  };

  return {
    setSpeed(speed: number): void {
      const s = Number.isFinite(speed) ? Math.max(0, speed) : 0;
      // below the threshold fade to near-silence but keep the nodes for reuse
      if (s < MIN_ROLL_SPEED) {
        if (active) {
          active.gain.gain.setTargetAtTime(
            0.0001,
            active.ctx.currentTime,
            0.03,
          );
        }
        return;
      }

      if (typeof document !== "undefined" && document.hidden) {
        if (active) stop();
        return;
      }

      if (!active) {
        const out = sfx();
        if (!out) return;
        const { ctx, dest } = out;
        try {
          const source = ctx.createBufferSource();
          source.buffer = getNoiseBuffer(ctx);
          source.loop = true;
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(340, ctx.currentTime);
          filter.Q.setValueAtTime(0.7, ctx.currentTime);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, ctx.currentTime);
          source.connect(filter).connect(gain).connect(dest);
          source.start(ctx.currentTime, Math.random() * 1.2);
          active = { ctx, source, filter, gain };
          if (
            typeof document !== "undefined" &&
            typeof document.addEventListener === "function"
          ) {
            document.addEventListener("visibilitychange", onVisibilityChange);
          }
        } catch {
          return;
        }
      }

      // 6 m/s counts as full speed: gain 0.012..0.087, cutoff 320..740 Hz
      const norm = clamp(s / 6, 0, 1);
      const now = active.ctx.currentTime;
      active.gain.gain.setTargetAtTime(0.012 + norm * 0.075, now, 0.035);
      active.filter.frequency.setTargetAtTime(320 + norm * 420, now, 0.04);
    },
    stop,
  };
}
