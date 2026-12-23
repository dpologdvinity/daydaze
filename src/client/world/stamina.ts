// Player stamina and energy store: updated in memory by PlayerController and
// read by the HUD and jump handler. Listeners are throttled to visible steps
// so frame ticks stay cheap.
import {
  freshStamina,
  restoreEnergy,
  spendJump,
  stepStamina,
  type StaminaState,
} from "../../game/stamina.ts";
import type { Needs } from "../../game/food/needs.ts";

export type StaminaSnapshot = StaminaState & {
  sprinting: boolean;
};

let state: StaminaState = freshStamina();
let sprinting = false;
let snapshot: StaminaSnapshot = { ...state, sprinting };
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
    sprinting !== snapshot.sprinting;
  if (!changed) return;
  shownLevel = nextLevel;
  shownEnergy = nextEnergy;
  snapshot = { ...state, sprinting };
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

/** Advances stamina/energy for this frame; returns whether she is sprinting. */
export function tickStamina(
  input: { sprinting: boolean; moving: boolean; needs: Needs },
  seconds: number,
): boolean {
  const res = stepStamina(state, input, seconds);
  state = res.state;
  sprinting = res.sprinting;
  publish();
  return sprinting;
}

/** Spends stamina and energy for a jump; returns false if too tired. */
export function spendJumpStamina(needs: Needs): boolean {
  const next = spendJump(state, needs);
  if (!next) return false;
  state = next;
  publish(true);
  return true;
}

/** Restores energy (called when eating or drinking). */
export function restorePlayerEnergy(amount: number, needs: Needs): void {
  state = restoreEnergy(state, amount, needs);
  publish(true);
}

export function resetStamina(): void {
  state = freshStamina();
  sprinting = false;
  publish(true);
}
