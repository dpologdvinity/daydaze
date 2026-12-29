// Surf Shack ride audio: pure phase transitions and hiss mix rules, a
// procedural board-on-water hiss loop routed through the shared SFX bus, and a
// cancellation-safe controller that pairs takeoff, wipeout, and dismount
// splashes with existing archived clips (`waterpark-splash`, `splash`).

import type { Surf } from "../game/minigames/surf.ts";
import { getSharedAudioBus } from "./audioBus.ts";
import {
  playControlledSoundFile,
  preloadSounds,
  type SoundPlayback,
} from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";

/** High-level audio phase derived from the surf session store. */
export type SurfPhase = "idle" | "riding" | "wiped" | "done";

/** Which one-shot a phase change triggers. */
export type SurfAudioCueKind = "takeoff" | "wipeout" | "dismount";

/** A one-shot to play: its kind, clip and gain. */
export type SurfAudioCue = {
  kind: SurfAudioCueKind;
  id: OneShotId;
  gain: number;
};

/** Board hiss loop target, mutated in place each frame. */
export type SurfHissMix = {
  /** Linear gain for the procedural board-on-water hiss loop (0 stops it). */
  level: number;
  /** Bandpass center frequency in Hz; rises with board speed and pocket grip. */
  freq: number;
};

/** Per-ride state carried by stepSurfAudio. */
export type SurfAudioState = {
  phase: SurfPhase;
  /** Reusable hiss output mutated in place so `useFrame` never allocates. */
  hiss: SurfHissMix;
  /** Cue emitted on the most recent `stepSurfAudio` call, or null. */
  cue: SurfAudioCue | null;
  /** Backing slot for `cue` so phase transitions never allocate. */
  cueSlot: SurfAudioCue;
};

/** Terminal speed is ACCEL / DRAG (~4.09) in `src/game/minigames/surf.ts`. */
const MAX_REF_SPEED = 4;
/** Hiss band center (Hz) at rest, before speed raises it. */
const IDLE_FREQ = 800;

/** Clips reused for surf ride transitions (already archived on main). */
export const SURF_SOUND_IDS = [
  "waterpark-splash",
  "splash",
] as const satisfies readonly OneShotId[];

/** One-shot gains (0..1): the wipeout splash is loudest, the dismount softest. */
export const SURF_TAKEOFF_GAIN = 0.55;
export const SURF_WIPEOUT_GAIN = 0.85;
export const SURF_DISMOUNT_GAIN = 0.42;

/** Maps the surf session store flags into a single ride audio phase. */
export function surfPhaseOf(on: boolean, rideState: Surf["state"]): SurfPhase {
  return on ? rideState : "idle";
}

/** Initial state before paddling out or after leaving the surf break. */
export function newSurfAudioState(): SurfAudioState {
  return {
    phase: "idle",
    hiss: { level: 0, freq: IDLE_FREQ },
    cue: null,
    cueSlot: { kind: "takeoff", id: "waterpark-splash", gain: 0 },
  };
}

/** Writes the board-on-water hiss gain and bandpass frequency into `out`.
 * Speed is normalized against MAX_REF_SPEED; riding in the wave pocket is
 * louder (0.055..0.14) and brighter (1.1..2.6 kHz) than off it (0.032..0.08,
 * 750..1650 Hz). */
export function writeSurfHissMix(
  speed: number,
  inPocket: boolean,
  out: SurfHissMix,
): SurfHissMix {
  const raw = Number.isFinite(speed) ? Math.abs(speed) : 0;
  const s = Math.min(1, raw / MAX_REF_SPEED);
  if (inPocket) {
    out.level = 0.055 + s * 0.085;
    out.freq = 1100 + s * 1500;
  } else {
    out.level = 0.032 + s * 0.048;
    out.freq = 750 + s * 900;
  }
  return out;
}

/** Resets state to silent idle without emitting a cue. */
export function resetSurfAudio(state: SurfAudioState): SurfAudioState {
  state.phase = "idle";
  state.cue = null;
  state.hiss.level = 0;
  state.hiss.freq = IDLE_FREQ;
  return state;
}

/**
 * Advances surf audio state for one frame in place (zero allocations).
 * - Entering `"riding"` emits a takeoff splash.
 * - While `"riding"`, the hiss follows board speed and pocket grip.
 * - Transitioning `"riding" -> "wiped"` emits a heavy wipeout splash.
 * - Transitioning `"riding" -> "done"` emits a softer dismount splash.
 * - Leaving/cancelling (`"riding" -> "idle"`) silences immediately with no cue.
 */
export function stepSurfAudio(
  state: SurfAudioState,
  on: boolean,
  rideState: Surf["state"],
  speed: number,
  inPocket: boolean,
): SurfAudioState {
  const prev = state.phase;
  const next = surfPhaseOf(on, rideState);
  state.phase = next;
  state.cue = null;

  if (next === "riding") {
    if (prev !== "riding") {
      state.cueSlot.kind = "takeoff";
      state.cueSlot.id = "waterpark-splash";
      state.cueSlot.gain = SURF_TAKEOFF_GAIN;
      state.cue = state.cueSlot;
    }
    writeSurfHissMix(speed, inPocket, state.hiss);
    return state;
  }

  state.hiss.level = 0;
  state.hiss.freq = IDLE_FREQ;

  if (prev === "riding" && next === "wiped") {
    state.cueSlot.kind = "wipeout";
    state.cueSlot.id = "splash";
    state.cueSlot.gain = SURF_WIPEOUT_GAIN;
    state.cue = state.cueSlot;
  } else if (prev === "riding" && next === "done") {
    state.cueSlot.kind = "dismount";
    state.cueSlot.id = "waterpark-splash";
    state.cueSlot.gain = SURF_DISMOUNT_GAIN;
    state.cue = state.cueSlot;
  }

  return state;
}

/** Interface for the continuous board-on-water hiss loop (mockable in tests). */
export interface SurfHissPlayer {
  update(level: number, freq: number): void;
  stop(): void;
}

/**
 * Procedural filtered white-noise loop for water rushing under the surfboard.
 * Connects to the shared SFX destination so global mute and volume always apply.
 */
export class SurfHissLoop implements SurfHissPlayer {
  private source: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private gain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeCtx: AudioContext | null = null;

  /** Builds the noise > band-pass > gain graph on first use (and again if the
   * shared context was replaced); false while audio is unavailable. The
   * source starts silent (gain 0) and `update` brings it up. */
  private ensure(): boolean {
    const bus = getSharedAudioBus();
    const ctx = bus.getContext();
    const dest = bus.getSfxDestination();
    if (!ctx || !dest || ctx.state !== "running") return false;

    if (this.activeCtx && this.activeCtx !== ctx) this.stop();

    if (!this.source || !this.filter || !this.gain) {
      if (!this.noiseBuffer || this.activeCtx !== ctx) {
        const samples = Math.max(1, Math.floor(ctx.sampleRate * 2));
        const buf = ctx.createBuffer(1, samples, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      }
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 0.85;
      filter.frequency.value = IDLE_FREQ;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      source.connect(filter).connect(gain).connect(dest);
      source.start();

      this.source = source;
      this.filter = filter;
      this.gain = gain;
      this.activeCtx = ctx;
    }

    return true;
  }

  update(level: number, freq: number): void {
    if (level <= 0) {
      if (this.source) this.stop();
      return;
    }
    if (!this.ensure() || !this.activeCtx || !this.filter || !this.gain) return;
    const now = this.activeCtx.currentTime;
    this.gain.gain.setTargetAtTime(level, now, 0.08);
    this.filter.frequency.setTargetAtTime(freq, now, 0.08);
  }

  stop(): void {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        /* already stopped */
      }
      try {
        this.source.disconnect();
      } catch {
        /* already disconnected */
      }
    }
    try {
      this.filter?.disconnect();
      this.gain?.disconnect();
    } catch {
      /* already disconnected */
    }
    this.source = null;
    this.filter = null;
    this.gain = null;
    this.activeCtx = null;
  }
}

/** Plays a clip with live-adjustable gain; resolves to a stop handle. */
type ControlledPlayer = (
  id: OneShotId,
  gain: number | (() => number),
) => Promise<SoundPlayback | undefined>;

/** Injection seams for tests; each defaults to the real implementation. */
export type SurfAudioDeps = {
  play?: ControlledPlayer;
  hiss?: SurfHissPlayer;
  preload?: (ids: readonly OneShotId[]) => void;
};

/**
 * Lifecycle-managed audio controller for Surf Shack's `Break` component.
 * Call `update()` once per frame with zero allocations; call `dispose()` on
 * unmount to stop the hiss loop and cancel any in-flight splash playback.
 */
export function createSurfAudioController(deps: SurfAudioDeps = {}) {
  const play = deps.play ?? playControlledSoundFile;
  const hiss = deps.hiss ?? new SurfHissLoop();
  const preload = deps.preload ?? preloadSounds;
  const state = newSurfAudioState();

  // Bumped whenever a cue is cancelled or replaced so late decodes self-stop.
  let generation = 0;
  let active: SoundPlayback | null = null;

  const stopCue = () => {
    generation += 1;
    const current = active;
    active = null;
    current?.stop();
  };

  const triggerCue = (cue: SurfAudioCue) => {
    stopCue();
    const mine = generation;
    const gain = cue.gain;
    void play(cue.id, () => (mine === generation ? gain : 0)).then(
      (playback) => {
        if (!playback) return;
        if (mine !== generation) {
          playback.stop();
          return;
        }
        active = playback;
      },
    );
  };

  const dispose = () => {
    stopCue();
    hiss.stop();
    resetSurfAudio(state);
  };

  return {
    preload: () => preload(SURF_SOUND_IDS),
    update(
      on: boolean,
      rideState: Surf["state"],
      speed: number,
      inPocket: boolean,
    ) {
      const prevPhase = state.phase;
      stepSurfAudio(state, on, rideState, speed, inPocket);
      hiss.update(state.hiss.level, state.hiss.freq);
      if (state.cue) {
        triggerCue(state.cue);
      } else if (prevPhase !== "idle" && state.phase === "idle") {
        // Left the session from riding, wiped, or done: cut active and pending splashes.
        stopCue();
      }
    },
    dispose,
    getState: () => state,
  };
}
