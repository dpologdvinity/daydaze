// Localized Beachside bonfire crackle and occasional wood-pop audio.
// Pure distance falloff and overlapping-fire capping live here alongside a
// procedural looping crackle bed routed through the shared SFX bus so master
// and SFX mute/volume always apply. Zero per-frame allocations in steady state.
import { getSharedAudioBus } from "./audioBus.ts";

/** Maximum hearing distance (meters) from a bonfire. */
export const BONFIRE_RANGE = 24;
/** Peak linear gain for the bonfire crackle bed before bus volume. */
export const BONFIRE_PEAK_GAIN = 0.08;
/** Minimum and maximum delay (seconds) between occasional wood pops. */
export const BONFIRE_POP_MIN_SECONDS = 0.45;
export const BONFIRE_POP_MAX_SECONDS = 2.05;

/** Length of the looping crackle bed; long enough that the repeat is unnoticed. */
const CRACKLE_LOOP_SECONDS = 3;
/** Length of one wood-pop transient. */
const POP_SECONDS = 0.032;
/** Hysteresis thresholds around the audible cutoff to avoid start/stop chatter. */
const START_THRESHOLD = 0.0006;
const STOP_THRESHOLD = 0.0002;
/** Time constant (seconds) for easing the bed gain as the player moves. */
const GAIN_SMOOTH_SECONDS = 0.14;
/** Level changes smaller than this are not worth a gain update. */
const LEVEL_EPSILON = 0.0005;

/** The two synthesized sources, built once per context. */
interface BonfireBuffers {
  crackle: AudioBuffer;
  pop: AudioBuffer;
}

/** Nodes of a wood pop in flight, kept so they can be cut off on stop. */
interface ActivePop {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

/** Per-AudioContext cache so crackle/pop buffers are synthesized only once. */
const BUFFER_CACHE = new WeakMap<AudioContext, BonfireBuffers>();

/** Returns cached procedural buffers for `ctx`, synthesizing them on first use. */
function getBonfireBuffers(ctx: AudioContext): BonfireBuffers {
  const cached = BUFFER_CACHE.get(ctx);
  if (cached) return cached;
  const buffers: BonfireBuffers = {
    crackle: buildCrackleBuffer(ctx),
    pop: buildPopBuffer(ctx),
  };
  BUFFER_CACHE.set(ctx, buffers);
  return buffers;
}

/** Safely disconnects an AudioNode, ignoring already-disconnected nodes. */
function safeDisconnect(node: AudioNode | null): void {
  try {
    node?.disconnect();
  } catch {
    /* already disconnected */
  }
}

/** Safely stops and disconnects a pop node trio, ignoring already-stopped nodes. */
function disposePop(pop: ActivePop): void {
  pop.source.onended = null;
  try {
    pop.source.stop();
  } catch {
    /* already stopped */
  }
  safeDisconnect(pop.source);
  safeDisconnect(pop.filter);
  safeDisconnect(pop.gain);
}

/** Deterministic PRNG (Mulberry32) so the crackle loop texture is stable. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth quadratic distance falloff clamped to `[0, peakGain]`. */
export function bonfireDistanceGain(
  distance: number,
  maxRange = BONFIRE_RANGE,
  peakGain = BONFIRE_PEAK_GAIN,
): number {
  if (
    !Number.isFinite(distance) ||
    distance < 0 ||
    !Number.isFinite(maxRange) ||
    maxRange <= 0 ||
    !Number.isFinite(peakGain) ||
    peakGain <= 0
  ) {
    return 0;
  }
  if (distance >= maxRange) return 0;
  const t = 1 - distance / maxRange;
  return peakGain * t * t;
}

/**
 * Combined crackle gain across all bonfires using energy summation, capped at
 * `peakGain` so overlapping fires never stack louder than a single close fire.
 * Performs no allocations so it is safe to call inside `useFrame`.
 */
export function bonfireMixLevel(
  listenerX: number,
  listenerZ: number,
  fires: readonly (readonly [number, number])[],
  maxRange = BONFIRE_RANGE,
  peakGain = BONFIRE_PEAK_GAIN,
): number {
  if (
    !Number.isFinite(listenerX) ||
    !Number.isFinite(listenerZ) ||
    !Number.isFinite(maxRange) ||
    maxRange <= 0 ||
    !Number.isFinite(peakGain) ||
    peakGain <= 0 ||
    fires.length === 0
  ) {
    return 0;
  }
  let sumSq = 0;
  for (let i = 0; i < fires.length; i++) {
    const fire = fires[i];
    const dist = Math.hypot(listenerX - fire[0], listenerZ - fire[1]);
    const g = bonfireDistanceGain(dist, maxRange, peakGain);
    if (g > 0) sumSq += g * g;
  }
  if (sumSq <= 0) return 0;
  return Math.min(peakGain, Math.sqrt(sumSq));
}

/** Synthesizes a subtle looping ember rumble with fine dry-wood crackles. */
function buildCrackleBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * CRACKLE_LOOP_SECONDS));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  const rand = mulberry32(0xb07f1e);

  let brown = 0;
  let burst = 0;
  for (let i = 0; i < length; i++) {
    const white = rand() * 2 - 1;
    // Soft low-frequency ember bed.
    brown = (brown + 0.04 * white) / 1.04;
    // Sparse crisp micro-crackle impulses that decay quickly.
    if (rand() < 0.0022) {
      burst = (0.35 + rand() * 0.65) * (rand() < 0.5 ? -1 : 1);
    }
    const sample = brown * 0.55 + burst * 0.48 + white * 0.012;
    data[i] = Math.max(-1, Math.min(1, sample));
    burst *= 0.91;
  }
  return buffer;
}

/** Pre-synthesizes a single short noise burst reused for occasional wood pops. */
function buildPopBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * POP_SECONDS));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  const rand = mulberry32(0xc9a01e);

  for (let i = 0; i < length; i++) {
    const env = Math.pow(1 - i / length, 3.2);
    data[i] = (rand() * 2 - 1) * env;
  }
  return buffer;
}

/**
 * Continuous localized bonfire crackle + occasional wood pops routed through
 * the shared SFX bus. Safe to call every frame via `update(level, delta)`;
 * `stop()` tears down and disconnects every node immediately.
 */
export class BonfireCrackleLoop {
  private ctx: AudioContext | null = null;
  private dest: AudioNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;
  private popBuffer: AudioBuffer | null = null;
  private readonly activePops = new Set<ActivePop>();
  /** Seconds until the next wood pop; counts down by `dt` in `update`. */
  private nextPopIn = 0;
  /** Last gain target applied, so tiny changes skip a scheduler call. */
  private lastLevel = 0;
  /** Random source for pop timing and pitch; injectable for tests. */
  private readonly rand: () => number;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
    this.scheduleNextPop();
  }

  /** Whether the looping crackle graph is currently active. */
  isActive(): boolean {
    return this.source !== null;
  }

  /** Picks the next pop delay uniformly between the min and max. */
  private scheduleNextPop(): void {
    const span = BONFIRE_POP_MAX_SECONDS - BONFIRE_POP_MIN_SECONDS;
    this.nextPopIn = BONFIRE_POP_MIN_SECONDS + this.rand() * span;
  }

  /**
   * Ensures stored audio nodes are initialized for the current running shared
   * context and destination. Returns a boolean to avoid per-frame allocations.
   */
  private ensure(): boolean {
    const bus = getSharedAudioBus();
    const ctx = bus.getContext();
    const dest = bus.getSfxDestination();
    if (!ctx || !dest || ctx.state !== "running") return false;

    if (this.source && (this.ctx !== ctx || this.dest !== dest)) {
      this.stop();
    }

    if (!this.source || !this.gain || !this.filter) {
      const buffers = getBonfireBuffers(ctx);
      const source = ctx.createBufferSource();
      source.buffer = buffers.crackle;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 2600;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      source.connect(filter).connect(gain).connect(dest);
      source.start();

      this.ctx = ctx;
      this.dest = dest;
      this.source = source;
      this.filter = filter;
      this.gain = gain;
      this.popBuffer = buffers.pop;
      this.lastLevel = 0;
      this.scheduleNextPop();
    }
    return true;
  }

  /** One short band-passed noise pop, louder with `level` (capped at 1.4x the
   * peak bed gain), freeing its nodes when it ends. */
  private playPop(ctx: AudioContext, dest: AudioNode, level: number): void {
    const buffer = this.popBuffer;
    if (!buffer) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1400 + this.rand() * 1800;
    filter.Q.value = 3.2;

    const peak = Math.min(
      BONFIRE_PEAK_GAIN * 1.4,
      level * (0.9 + this.rand() * 0.5),
    );
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0001, peak), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + POP_SECONDS);

    source.connect(filter).connect(gain).connect(dest);
    const pop: ActivePop = { source, filter, gain };
    this.activePops.add(pop);
    source.onended = () => {
      if (this.activePops.delete(pop)) {
        disposePop(pop);
      }
    };
    source.start(now);
    source.stop(now + POP_SECONDS + 0.01);
  }

  /** Updates crackle volume with cutoff hysteresis and advances the wood-pop timer. */
  update(level: number, dt = 0): void {
    if (!Number.isFinite(level) || level <= STOP_THRESHOLD) {
      if (this.source) this.stop();
      return;
    }
    // Hysteresis: do not start below START_THRESHOLD, but let an already-active
    // loop fade gently down between STOP_THRESHOLD and START_THRESHOLD.
    if (!this.source && level <= START_THRESHOLD) {
      return;
    }
    const clamped = Math.min(BONFIRE_PEAK_GAIN, level);
    if (!this.ensure() || !this.ctx || !this.dest || !this.gain) return;

    const targetGain = clamped <= START_THRESHOLD ? 0 : clamped;
    if (
      Math.abs(targetGain - this.lastLevel) > LEVEL_EPSILON ||
      (targetGain === 0 && this.lastLevel !== 0)
    ) {
      this.gain.gain.setTargetAtTime(
        targetGain,
        this.ctx.currentTime,
        GAIN_SMOOTH_SECONDS,
      );
      this.lastLevel = targetGain;
    }

    if (targetGain > 0 && Number.isFinite(dt) && dt > 0) {
      this.nextPopIn -= dt;
      if (this.nextPopIn <= 0) {
        this.playPop(this.ctx, this.dest, clamped);
        this.scheduleNextPop();
      }
    }
  }

  /** Stops playback and disconnects all continuous and active pop audio nodes cleanly. */
  stop(): void {
    for (const pop of this.activePops) {
      disposePop(pop);
    }
    this.activePops.clear();

    if (this.source) {
      try {
        this.source.stop();
      } catch {
        /* already stopped */
      }
    }
    safeDisconnect(this.source);
    safeDisconnect(this.filter);
    safeDisconnect(this.gain);
    this.ctx = null;
    this.dest = null;
    this.source = null;
    this.filter = null;
    this.gain = null;
    this.popBuffer = null;
    this.lastLevel = 0;
  }
}
