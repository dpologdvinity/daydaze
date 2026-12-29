// Mechanical sound for the boardwalk Ferris wheel and amusement park rides.
// Pure distance falloff and ride-state helpers live here alongside a
// procedural Ferris motor hum and start/stop mechanical cues routed through
// the shared SFX bus so master/SFX mute and volume always apply.
import type { RideId, RideState } from "../game/venues/water/amusementPark.ts";
import { getSharedAudioBus } from "./audioBus.ts";

/** The ride state machine's phases (e.g. waiting, riding). */
type RidePhase = RideState["phase"];

/** Maximum hearing distance (meters) for the boardwalk Ferris wheel motor. */
export const BOARDWALK_FERRIS_RANGE = 45;
/** Maximum hearing distance (meters) for the park Ferris wheel motor. */
export const PARK_FERRIS_RANGE = 26;
/** Maximum hearing distance (meters) for park coaster track noise. */
export const COASTER_RANGE = 32;

/** Peak linear gain for each mechanical loop before bus volume. */
export const FERRIS_PEAK_GAIN = 0.09;
/** Coaster is louder than a Ferris wheel: it is a rumbling track, not a motor. */
export const COASTER_PEAK_GAIN = 0.24;

/** Smooth quadratic distance falloff clamped to `[0, peakGain]`. */
export function rideGain(
  distance: number,
  maxRange: number,
  peakGain: number,
): number {
  if (!Number.isFinite(distance) || distance < 0 || maxRange <= 0) return 0;
  if (distance >= maxRange) return 0;
  const t = 1 - distance / maxRange;
  return peakGain * t * t;
}

/** Whether a ride phase transition should fire a mechanical start or stop cue. */
export function rideCueFor(
  prev: RidePhase,
  next: RidePhase,
): "start" | "stop" | null {
  if (prev === next) return null;
  if (next === "riding") return "start";
  if (prev === "riding") return "stop";
  return null;
}

/** Computes coaster track loop level and playback rate. Riding a coaster
 * plays its loop at full level (the Starlight slightly louder and faster);
 * otherwise the nearer of the two coasters within COASTER_RANGE sets it, with
 * the Starlight preferred on a tie. `calm` (a gentler ride mode) slows the
 * loop. Writes into `out` to avoid allocating per frame. */
export function coasterLoopParams(
  cometDist: number,
  starlightDist: number,
  ridingRide: RideId | null,
  calm: boolean,
  out: { level: number; rate: number } = { level: 0, rate: 1 },
): { level: number; rate: number } {
  if (ridingRide === "starlight") {
    out.level = COASTER_PEAK_GAIN * 1.15;
    out.rate = calm ? 0.85 : 1.18;
    return out;
  }
  if (ridingRide === "coaster") {
    out.level = COASTER_PEAK_GAIN;
    out.rate = calm ? 0.8 : 1.0;
    return out;
  }
  const cometLevel = rideGain(
    cometDist,
    COASTER_RANGE,
    COASTER_PEAK_GAIN * 0.75,
  );
  const starLevel = rideGain(
    starlightDist,
    COASTER_RANGE,
    COASTER_PEAK_GAIN * 0.9,
  );
  if (starLevel >= cometLevel && starLevel > 0) {
    out.level = starLevel;
    out.rate = calm ? 0.82 : 1.1;
    return out;
  }
  if (cometLevel > 0) {
    out.level = cometLevel;
    out.rate = calm ? 0.78 : 0.96;
    return out;
  }
  out.level = 0;
  out.rate = 1;
  return out;
}

/** Computes Ferris wheel motor level and pitch (Hz, 52..88) from distance and
 * motion state. Silent when inactive or stopped; a rider hears it at 1.2x
 * peak regardless of distance. `speedScale` (clamped 0..2) raises the pitch. */
export function ferrisMotorParams(
  distance: number,
  maxRange: number,
  riding: boolean,
  active: boolean,
  speedScale = 1,
  out: { level: number; freq: number } = { level: 0, freq: 58 },
): { level: number; freq: number } {
  if (!active || speedScale <= 0) {
    out.level = 0;
    out.freq = 58;
    return out;
  }
  out.level = riding
    ? FERRIS_PEAK_GAIN * 1.2
    : rideGain(distance, maxRange, FERRIS_PEAK_GAIN);
  out.freq = 52 + Math.min(2, Math.max(0, speedScale)) * 18;
  return out;
}

/**
 * Plays a short mechanical cue when a ride starts (latch clunk + motor engage)
 * or stops (air brake hiss + latch release) through the shared SFX bus.
 */
export function playRideCue(cue: "start" | "stop"): void {
  const bus = getSharedAudioBus();
  const ctx = bus.getContext();
  const dest = bus.getSfxDestination();
  if (!ctx || !dest || ctx.state !== "running") return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = cue === "start" ? "triangle" : "sawtooth";
  if (cue === "start") {
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(164, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
  } else {
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.22);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  }
  osc.connect(gain).connect(dest);
  osc.start(now);
  osc.stop(now + 0.32);

  // Brief filtered noise burst for the latch clunk / air brake release.
  const samples = Math.max(1, Math.floor(ctx.sampleRate * 0.12));
  const buffer = ctx.createBuffer(1, samples, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = cue === "start" ? "bandpass" : "highpass";
  filter.frequency.value = cue === "start" ? 640 : 1900;
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(cue === "start" ? 0.06 : 0.05, now);
  nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  noise.connect(filter).connect(nGain).connect(dest);
  noise.start(now);
}

/**
 * Continuous Ferris wheel motor hum + gentle rhythmic pulse routed through the
 * shared SFX bus. Safe to call repeatedly with `update()`; `stop()` tears down
 * and disconnects every node.
 */
export class FerrisMotorLoop {
  private gain: GainNode | null = null;
  private hum: OscillatorNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;

  private ensure(): {
    ctx: AudioContext;
    gain: GainNode;
    hum: OscillatorNode;
  } | null {
    const bus = getSharedAudioBus();
    const ctx = bus.getContext();
    const dest = bus.getSfxDestination();
    if (!ctx || !dest || ctx.state !== "running") return null;
    if (!this.gain || !this.hum) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const hum = ctx.createOscillator();
      hum.type = "triangle";
      hum.frequency.value = 60;
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 1.6;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 4;
      lfo.connect(lfoGain).connect(hum.frequency);
      hum.connect(gain).connect(dest);
      hum.start();
      lfo.start();
      this.gain = gain;
      this.hum = hum;
      this.lfo = lfo;
      this.lfoGain = lfoGain;
    }
    return { ctx, gain: this.gain, hum: this.hum };
  }

  update(level: number, freq: number): void {
    if (level <= 0) {
      if (this.gain) this.stop();
      return;
    }
    const audio = this.ensure();
    if (!audio) return;
    audio.gain.gain.setTargetAtTime(level, audio.ctx.currentTime, 0.12);
    audio.hum.frequency.setTargetAtTime(freq, audio.ctx.currentTime, 0.12);
  }

  stop(): void {
    const stopNode = (node: OscillatorNode | null) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
      try {
        node.disconnect();
      } catch {
        /* already disconnected */
      }
    };
    stopNode(this.hum);
    stopNode(this.lfo);
    try {
      this.lfoGain?.disconnect();
      this.gain?.disconnect();
    } catch {
      /* already disconnected */
    }
    this.hum = null;
    this.lfo = null;
    this.lfoGain = null;
    this.gain = null;
  }
}
