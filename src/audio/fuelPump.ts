// Fuel pump audio controller: plays the nozzle start click, low pump motor
// loop while fuel flows, shutoff click on stop/drive-away/completion, and the
// existing cash-register cue on completed payment. All cues route through the
// shared SFX bus via soundFiles.ts so mute and volume apply globally.
import { playSoundFile, setLoop, type LoopId } from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";

/** Low gain so the pump motor sits gently under ambience and idling traffic. */
export const FUEL_PUMP_LOOP_GAIN = 0.28;
/** One-shot gains (0..1) for the nozzle click, shutoff click and receipt. */
export const FUEL_PUMP_START_GAIN = 0.7;
export const FUEL_PUMP_STOP_GAIN = 0.75;
export const FUEL_PUMP_RECEIPT_GAIN = 0.45;
export const FUEL_PUMP_LOOP_ID: LoopId = "fuel-pump-loop";

/** Playback seams so tests can run the controller without Web Audio. */
export type FuelPumpDeps = {
  playOneShot: (id: OneShotId, gain: number) => void;
  setLoop: (id: LoopId, level: number, rate?: number) => void;
};

/** Production wiring: the lazy file player in soundFiles.ts. */
const defaultDeps: FuelPumpDeps = {
  playOneShot(id, gain) {
    void playSoundFile(id, gain);
  },
  setLoop(id, level, rate) {
    setLoop(id, level, rate);
  },
};

export type FuelPumpAudio = {
  /** Whether the pump motor is currently active. */
  isActive: () => boolean;
  /** Starts the nozzle click and low pump motor loop; idempotent if active. */
  start: () => void;
  /** Stops the pump motor loop and plays the shutoff click; if `completed`,
   * also plays the checkout receipt chime. No-op when not active. */
  stop: (completed?: boolean) => void;
  /** Unmount/cleanup: silences the loop without firing a stray click. */
  dispose: () => void;
};

/** Creates a lifecycle-managed controller for a single gas pump session. */
export function createFuelPumpAudio(
  deps: FuelPumpDeps = defaultDeps,
): FuelPumpAudio {
  let active = false;

  return {
    isActive: () => active,
    start() {
      if (active) return;
      active = true;
      deps.playOneShot("fuel-pump-start", FUEL_PUMP_START_GAIN);
      deps.setLoop(FUEL_PUMP_LOOP_ID, FUEL_PUMP_LOOP_GAIN, 1);
    },
    stop(completed = false) {
      if (!active) return;
      active = false;
      deps.setLoop(FUEL_PUMP_LOOP_ID, 0);
      deps.playOneShot("fuel-pump-stop", FUEL_PUMP_STOP_GAIN);
      if (completed) {
        deps.playOneShot("shop-checkout", FUEL_PUMP_RECEIPT_GAIN);
      }
    },
    dispose() {
      if (!active) return;
      active = false;
      deps.setLoop(FUEL_PUMP_LOOP_ID, 0);
    },
  };
}
