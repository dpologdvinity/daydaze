// Vending machine SFX player: routes button, payment, dispense and error cues
// through the shared SFX bus with per-cue cooldowns to prevent spam stacking.
import { playSoundFile, type OneShotId } from "./soundFiles.ts";
import type { VENDING_SOUND_IDS } from "./soundIds.ts";

/** The four things a vending machine can sound. */
export type VendingCue = "button" | "payment" | "dispense" | "error";

/** Cue to recorded file id. */
const CUE_FILES: Readonly<
  Record<VendingCue, (typeof VENDING_SOUND_IDS)[number]>
> = {
  button: "vending-button",
  payment: "vending-payment",
  dispense: "vending-dispense",
  error: "vending-error",
};

/** Per-cue gain (0..1); the error buzz is quietest so it is not grating. */
const CUE_GAINS: Readonly<Record<VendingCue, number>> = {
  button: 0.7,
  payment: 0.8,
  dispense: 0.85,
  error: 0.55,
};

/** Minimum spacing (ms) between repeats of the same vending cue. */
export const VENDING_COOLDOWN_MS: Readonly<Record<VendingCue, number>> = {
  button: 120,
  payment: 250,
  dispense: 250,
  error: 180,
};

/** Short delay (ms) between accepted payment and item drop clunk. */
export const VENDING_DISPENSE_DELAY_MS = 220;

/** Plays one recorded one-shot; injectable so tests need no audio. */
export type VendingPlayFn = (id: OneShotId, gain: number) => void;

export interface VendingSoundPlayer {
  /** Plays `cue` unless its cooldown has not elapsed; true if it played. */
  play(cue: VendingCue): boolean;
  /** Play accepted payment now and schedule the dispense clunk shortly after. */
  purchase(): void;
  /** Cancel any pending dispense clunk (e.g. menu unmounts). */
  cancel(): void;
}

/** Builds a player. `now` (ms clock) and `schedule` (returns a canceller) are
 * injectable so tests can drive time by hand. */
export function createVendingSoundPlayer({
  play = (id, gain) => {
    void playSoundFile(id, gain);
  },
  now = () => Date.now(),
  schedule = (fn, ms) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
}: {
  play?: VendingPlayFn;
  now?: () => number;
  schedule?: (fn: () => void, ms: number) => () => void;
} = {}): VendingSoundPlayer {
  // `now()` of each cue's last accepted play, for the cooldown check
  const lastPlayed = new Map<VendingCue, number>();
  // cancellers for scheduled dispense clunks still waiting to fire
  const pendingCancels = new Set<() => void>();

  const playCue = (cue: VendingCue): boolean => {
    const t = now();
    const prev = lastPlayed.get(cue);
    if (prev !== undefined && t - prev < VENDING_COOLDOWN_MS[cue]) return false;
    lastPlayed.set(cue, t);
    play(CUE_FILES[cue], CUE_GAINS[cue]);
    return true;
  };

  return {
    play: playCue,
    purchase() {
      // Only queue the item drop clunk when the payment cue actually plays.
      if (!playCue("payment")) return;
      let cancel: () => void = () => undefined;
      cancel = schedule(() => {
        pendingCancels.delete(cancel);
        playCue("dispense");
      }, VENDING_DISPENSE_DELAY_MS);
      pendingCancels.add(cancel);
    },
    cancel() {
      for (const cancel of pendingCancels) cancel();
      pendingCancels.clear();
    },
  };
}

/** The page-wide player, so cooldowns hold across every vending machine. */
const shared = createVendingSoundPlayer();

/** Plays a cue on the shared player; false while it is cooling down. */
export function playVendingCue(cue: VendingCue): boolean {
  return shared.play(cue);
}

/** Payment sound now, dispense clunk shortly after. */
export function playVendingPurchase(): void {
  shared.purchase();
}

/** Drops any dispense clunk not yet played (call on unmount). */
export function cancelVendingSounds(): void {
  shared.cancel();
}
