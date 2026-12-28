// Player stamina and energy store: updated in memory by PlayerController and
// read by the HUD and jump handler. Listeners are throttled to visible steps
// and `tickStaminaFrame` allocates nothing inside `useFrame`.
import {
  freshStamina,
  restoreEnergy,
  spendJump,
  stepStaminaInPlace,
  type RunMode,
  type StaminaState,
} from "../../game/dance/stamina.ts";
import type { Needs } from "../../game/food/needs.ts";

export type StaminaSnapshot = StaminaState & {
  mode: RunMode;
};

const state: StaminaState = freshStamina();
let mode: RunMode = "walk";
let snapshot: StaminaSnapshot = { ...state, mode };
let shownLevel = Math.round(state.level * 100);
let shownEnergy = Math.round(state.energy * 100);
const listeners = new Set<() => void>();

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

export function getStaminaSnapshot(): StaminaSnapshot {
  return snapshot;
}

export function onStaminaChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Zero-allocation per-frame advance for `useFrame`; returns the active run mode. */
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

export function resetStamina(): void {
  const fresh = freshStamina();
  state.level = fresh.level;
  state.energy = fresh.energy;
  state.exhausted = fresh.exhausted;
  mode = "walk";
  publish(true);
}
