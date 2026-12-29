// Player stamina and energy store: updated in memory by PlayerController and
// read by the HUD and jump handler. Listeners fire only when a visible step
// (a whole percent, the exhausted flag or the run mode) changes, and the
// per-frame advance mutates `state` in place; a new snapshot object is built
// only on those changes, so most frames allocate nothing.
import {
  freshStamina,
  restoreEnergy,
  spendJump,
  stepStaminaInPlace,
  type RunMode,
  type StaminaState,
} from "../../game/dance/stamina.ts";
import type { Needs } from "../../game/food/needs.ts";

/** An immutable copy of the stamina state plus the run mode, for HUD renders. */
export type StaminaSnapshot = StaminaState & {
  mode: RunMode;
};

/** The live, mutable state (levels run 0 to 1; shown as whole percents). */
const state: StaminaState = freshStamina();
let mode: RunMode = "walk";
let snapshot: StaminaSnapshot = { ...state, mode };
// the whole percents last published, to throttle listeners
let shownLevel = Math.round(state.level * 100);
let shownEnergy = Math.round(state.energy * 100);
const listeners = new Set<() => void>();

/** Rebuilds the snapshot and notifies listeners, but only if something visible changed (or `force`). */
function publish(force = false): void {
  const nextLevel = Math.round(state.level * 100);
  const nextEnergy = Math.round(state.energy * 100);
  const changed =
    force ||
    nextLevel !== shownLevel ||
    nextEnergy !== shownEnergy ||
    state.exhausted !== snapshot.exhausted ||
    mode !== snapshot.mode;
  if (!changed) return;
  shownLevel = nextLevel;
  shownEnergy = nextEnergy;
  snapshot = { ...state, mode };
  for (const listen of listeners) listen();
}

/** The latest snapshot; stable between changes, so it suits useSyncExternalStore. */
export function getStaminaSnapshot(): StaminaSnapshot {
  return snapshot;
}

/** Subscribes to snapshot changes; returns the unsubscribe. */
export function onStaminaChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Per-frame advance for `useFrame`: mutates state in place (allocates only when a visible step changes); returns the active run mode. */
export function tickStaminaFrame(
  wantedMode: RunMode,
  moving: boolean,
  needs: Needs,
  seconds: number,
): RunMode {
  mode = stepStaminaInPlace(state, wantedMode, moving, needs, seconds);
  publish();
  return mode;
}

/** Advances stamina/energy for this frame; returns the active run mode. */
export function tickStamina(
  input: { mode: RunMode; moving: boolean; needs: Needs },
  seconds: number,
): RunMode {
  return tickStaminaFrame(input.mode, input.moving, input.needs, seconds);
}

/** Spends stamina and energy for a jump; returns false if too tired. */
export function spendJumpStamina(needs: Needs): boolean {
  const next = spendJump(state, needs);
  if (!next) return false;
  state.level = next.level;
  state.energy = next.energy;
  state.exhausted = next.exhausted;
  publish(true);
  return true;
}

/** Restores energy (called when eating or drinking). */
export function restorePlayerEnergy(amount: number, needs: Needs): void {
  const next = restoreEnergy(state, amount, needs);
  state.level = next.level;
  state.energy = next.energy;
  state.exhausted = next.exhausted;
  publish(true);
}

/** Back to a fresh, walking player (a new session). */
export function resetStamina(): void {
  const fresh = freshStamina();
  state.level = fresh.level;
  state.energy = fresh.energy;
  state.exhausted = fresh.exhausted;
  mode = "walk";
  publish(true);
}
