// Shared state for the local player's smoke wisp and lighter flicker effects
// when smoking (an outdoor smoking spot, a pouch dose, a passed joint). Written
// by `triggerSmoke`; read once a frame by `../city/street/SmokeWisps.tsx`.

import { createStore } from "../rooms/shared/store.ts";
import type { WeedDose } from "../../game/economy/inventory.ts";

/** How long one smoke effect lasts, in seconds. */
const SMOKE_SECONDS = 5;

export type SmokeState = {
  /** The dose type currently in smoke effect ("joint" or "vape"), or null */
  dose: WeedDose | null;
  /** When the action started, in wall-clock seconds (`Date.now() / 1000`), the clock SmokeWisps compares against */
  startedAt: number;
  /** How many seconds the smoke and flicker last after `startedAt` */
  duration: number;
};

/** The one smoke effect; a new trigger replaces a running one. Idle when `dose` is null. */
export const smokeStore = createStore<SmokeState>({
  dose: null,
  startedAt: 0,
  duration: SMOKE_SECONDS,
});

/**
 * Starts the smoke and lighter visuals for `dose`, replacing any running ones.
 * `now` is wall-clock seconds and defaults to the current time; tests pass it.
 */
export function triggerSmoke(dose: WeedDose, now = Date.now() / 1000): void {
  smokeStore.set({
    dose,
    startedAt: now,
    duration: SMOKE_SECONDS,
  });
}
