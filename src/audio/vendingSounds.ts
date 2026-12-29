// Vending machine SFX player: routes button, payment, dispense and error cues
// through the shared SFX bus with per-cue cooldowns to prevent spam stacking.
import { playSoundFile, type OneShotId } from "./soundFiles.ts";
import type { VENDING_SOUND_IDS } from "./soundIds.ts";

export type VendingCue = "button" | "payment" | "dispense" | "error";

const CUE_FILES: Readonly<
  Record<VendingCue, (typeof VENDING_SOUND_IDS)[number]>
> = {
  button: "vending-button",
  payment: "vending-payment",
  dispense: "vending-dispense",
  error: "vending-error",
};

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

export type VendingPlayFn = (id: OneShotId, gain: number) => void;

export interface VendingSoundPlayer {
  play(cue: VendingCue): boolean;
  /** Play accepted payment now and schedule the dispense clunk shortly after. */
  purchase(): void;
  /** Cancel any pending dispense clunk (e.g. menu unmounts). */
  cancel(): void;
}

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
  const lastPlayed = new Map<VendingCue, number>();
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

const shared = createVendingSoundPlayer();

export function playVendingCue(cue: VendingCue): boolean {
  return shared.play(cue);
}

export function playVendingPurchase(): void {
  shared.purchase();
}

export function cancelVendingSounds(): void {
  shared.cancel();
}
