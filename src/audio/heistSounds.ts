/**
 * Procedural Web Audio cues for venue backroom heists (#253): tumbler ticks,
 * lock clicks, missed slips, safe bolt opening, keycard swipe, silent alarm
 * pulse, and bouncer grapple thud. Routes through the shared SFX bus.
 */
import { getSharedAudioBus } from "./audioBus.ts";

/** Every synthesized heist cue. */
export type HeistSound =
  | "tumbler-tick"
  | "tumbler-hit"
  | "tumbler-miss"
  | "safe-open"
  | "keycard-lift"
  | "alarm"
  | "grapple";

/** Crisp brass click on the beat mark. */
function playTumblerTick(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1600, now);
  osc.frequency.exponentialRampToValueAtTime(900, now + 0.03);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(now);
  osc.stop(now + 0.04);
}

/** Heavy metallic latch clunk when a tumbler locks in. */
function playTumblerHit(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  for (const [freq, level, end] of [
    [520, 0.22, 0.11],
    [1180, 0.12, 0.14],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + end);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + end);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + end + 0.02);
  }
}

/** Dull slipping scrape on a mistimed press. */
function playTumblerMiss(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(180, now);
  osc.frequency.exponentialRampToValueAtTime(95, now + 0.16);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(now);
  osc.stop(now + 0.2);
}

/** Heavy bolt slide plus bright unlock chord. */
function playSafeOpen(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  for (const [delay, freq] of [
    [0, 523.25],
    [0.09, 659.25],
    [0.18, 783.99],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + delay);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.35);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now + delay);
    osc.stop(now + delay + 0.4);
  }
}

/** Quick soft zip/beep when lifting a keycard. */
function playKeycardLift(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(920, now);
  osc.frequency.exponentialRampToValueAtTime(1380, now + 0.12);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(now);
  osc.stop(now + 0.16);
}

/** Pulsing muffled security alarm klaxon. */
function playAlarm(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const start = now + i * 0.22;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(640, start);
    osc.frequency.exponentialRampToValueAtTime(420, start + 0.16);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1400, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + 0.2);
  }
}

/** Low thud when a bouncer intercepts the player. */
function playGrapple(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(150, now);
  osc.frequency.exponentialRampToValueAtTime(48, now + 0.26);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.28, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(now);
  osc.stop(now + 0.3);
}

const PLAYERS: Record<
  HeistSound,
  (ctx: AudioContext, dest: AudioNode) => void
> = {
  "tumbler-tick": playTumblerTick,
  "tumbler-hit": playTumblerHit,
  "tumbler-miss": playTumblerMiss,
  "safe-open": playSafeOpen,
  "keycard-lift": playKeycardLift,
  alarm: playAlarm,
  grapple: playGrapple,
};

/**
 * Play a procedural heist sound cue. Returns false (never throws) when Web
 * Audio is unavailable or fails. An explicit `ctx` bypasses the shared bus.
 */
export function playHeistSound(
  sound: HeistSound,
  ctx?: AudioContext | null,
): boolean {
  try {
    const bus = getSharedAudioBus();
    const audioCtx = ctx === undefined ? bus.getContext() : ctx;
    if (!audioCtx) return false;
    if (audioCtx.state === "suspended") {
      void audioCtx.resume().catch(() => {});
    }
    const dest = ctx ? ctx.destination : bus.getSfxDestination();
    if (!dest) return false;
    PLAYERS[sound](audioCtx, dest);
    return true;
  } catch {
    return false;
  }
}
