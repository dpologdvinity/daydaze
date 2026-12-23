// Stamina and energy for running (Shift) and jumping (Q, /, or Space in the
// city). Pure logic, no React or three.js. Low energy, hunger and thirst
// reduce the stamina cap, slow recovery, and raise exertion cost, while never
// soft-locking normal walking. State lives in memory, like hunger and thirst.
import { freshNeeds, type Needs } from "./food/needs.ts";

export type StaminaState = {
  /** Current stamina, 0..maxStamina(energy, needs). */
  level: number;
  /** Energy reserve, 0..1 (1 = rested). Drains slowly over play and faster with exertion. */
  energy: number;
  /** True after hitting 0; stays exhausted until recovered past `RECOVER_AT`. */
  exhausted: boolean;
};

/** Ground speed when sprinting with Shift held, m/s (versus WALK_SPEED = 2.6). */
export const RUN_SPEED = 4.2;

/** Stamina drained per second while sprinting at full energy and fed. */
export const STAMINA_DRAIN_PER_SEC = 0.22;
/** Stamina recovered per second while standing still. */
export const STAMINA_RECOVER_IDLE = 0.28;
/** Stamina recovered per second while walking (not sprinting). */
export const STAMINA_RECOVER_WALK = 0.14;
/** Energy drained per second while sprinting. */
export const RUN_ENERGY_DRAIN_PER_SEC = 0.012;
/** Energy drained passively per second over play (~40 minutes full to empty). */
export const PASSIVE_ENERGY_DRAIN_PER_SEC = 1 / 2400;
/** Energy restored per second when resting (standing still, not exhausted-sprinting). */
export const REST_ENERGY_RECOVER_PER_SEC = 0.008;

/** Stamina cost of a jump, before hunger/thirst/energy multiplier. */
export const JUMP_STAMINA_COST = 0.22;
/** Energy cost of a jump. */
export const JUMP_ENERGY_COST = 0.015;
/** Minimum stamina needed to start a jump (when not exhausted). */
export const JUMP_MIN_STAMINA = 0.12;

/** Once exhausted, stamina must recover to at least this fraction of cap before running or jumping again. */
export const RECOVER_AT = 0.25;

/** Needs begin reducing stamina once hunger or thirst passes this mark. */
const NEED_IMPACT_FROM = 0.3;

const clamp01 = (v: number): number =>
  Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;

function worstNeed(needs: Needs): number {
  const h = clamp01(needs.hunger);
  const t = clamp01(needs.thirst);
  return Math.max(h, t);
}

function needPenalty(needs: Needs): number {
  const worst = worstNeed(needs);
  if (worst <= NEED_IMPACT_FROM) return 0;
  return (worst - NEED_IMPACT_FROM) / (1 - NEED_IMPACT_FROM);
}

export const freshStamina = (): StaminaState => ({
  level: 1,
  energy: 1,
  exhausted: false,
});

/** Maximum reachable stamina (0.25..1) given current energy and needs. */
export function maxStamina(
  energy: number,
  needs: Needs = freshNeeds(),
): number {
  const e = clamp01(energy);
  const penalty = needPenalty(needs);
  // Low energy trims up to 0.45 off the cap; high hunger/thirst up to 0.30.
  const cap = 1 - 0.45 * (1 - e) - 0.3 * penalty;
  return Math.max(0.25, Math.min(1, cap));
}

/** Exertion cost multiplier (1..1.5) from low energy and high hunger/thirst. */
export function drainMultiplier(
  energy: number,
  needs: Needs = freshNeeds(),
): number {
  const e = clamp01(energy);
  const penalty = needPenalty(needs);
  return 1 + 0.25 * (1 - e) + 0.25 * penalty;
}

/** Recovery rate multiplier (0.45..1) from low energy and high hunger/thirst. */
export function recoveryMultiplier(
  energy: number,
  needs: Needs = freshNeeds(),
): number {
  const e = clamp01(energy);
  const penalty = needPenalty(needs);
  return Math.max(0.45, 1 - 0.3 * (1 - e) - 0.25 * penalty);
}

/** Whether the player can start or keep sprinting right now. */
export function canSprint(
  state: StaminaState,
  needs: Needs = freshNeeds(),
): boolean {
  if (state.exhausted) return false;
  const cap = maxStamina(state.energy, needs);
  return state.level > 0 && cap >= 0.25;
}

/** Whether the player has enough stamina to jump right now. */
export function canJump(
  state: StaminaState,
  needs: Needs = freshNeeds(),
): boolean {
  if (state.exhausted) return false;
  const cap = maxStamina(state.energy, needs);
  return state.level >= Math.min(JUMP_MIN_STAMINA, cap * 0.5);
}

/**
 * Advances stamina and energy by `seconds`. Returns the updated state and
 * whether sprinting actually occurred this step.
 */
export function stepStamina(
  state: StaminaState,
  input: {
    sprinting: boolean;
    moving: boolean;
    needs: Needs;
  },
  seconds: number,
): { state: StaminaState; sprinting: boolean } {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return { state, sprinting: false };
  }
  const { needs } = input;
  let { energy, level, exhausted } = state;

  const activelySprinting =
    input.sprinting && input.moving && canSprint(state, needs);

  // Energy ticks down slowly with play, faster while sprinting, and recovers gently at rest.
  if (activelySprinting) {
    energy = clamp01(
      energy -
        seconds * (RUN_ENERGY_DRAIN_PER_SEC + PASSIVE_ENERGY_DRAIN_PER_SEC),
    );
  } else if (input.moving) {
    energy = clamp01(energy - seconds * PASSIVE_ENERGY_DRAIN_PER_SEC);
  } else {
    energy = clamp01(energy + seconds * REST_ENERGY_RECOVER_PER_SEC);
  }

  const cap = maxStamina(energy, needs);
  if (activelySprinting) {
    const cost =
      STAMINA_DRAIN_PER_SEC * drainMultiplier(energy, needs) * seconds;
    level = Math.max(0, level - cost);
    if (level === 0) exhausted = true;
  } else {
    const baseRate = input.moving ? STAMINA_RECOVER_WALK : STAMINA_RECOVER_IDLE;
    const gain = baseRate * recoveryMultiplier(energy, needs) * seconds;
    level = Math.min(cap, level + gain);
    if (exhausted && level >= cap * RECOVER_AT) exhausted = false;
  }

  // Clamp down cleanly if cap shrank due to hunger/thirst/energy.
  if (level > cap) level = cap;

  return {
    state: { level, energy, exhausted },
    sprinting: activelySprinting,
  };
}

/**
 * Attempts to spend stamina and energy for a jump. Returns `null` if the
 * player is too tired to jump.
 */
export function spendJump(
  state: StaminaState,
  needs: Needs = freshNeeds(),
): StaminaState | null {
  if (!canJump(state, needs)) return null;
  const energy = clamp01(state.energy - JUMP_ENERGY_COST);
  const cap = maxStamina(energy, needs);
  const cost = JUMP_STAMINA_COST * drainMultiplier(state.energy, needs);
  const level = Math.max(0, Math.min(cap, state.level - cost));
  const exhausted = level === 0 ? true : state.exhausted;
  return { level, energy, exhausted };
}

/** Restores energy (for example from eating food or drinking water). */
export function restoreEnergy(
  state: StaminaState,
  amount: number,
  needs: Needs = freshNeeds(),
): StaminaState {
  if (!Number.isFinite(amount) || amount <= 0) return state;
  const energy = clamp01(state.energy + amount);
  const cap = maxStamina(energy, needs);
  return {
    level: Math.min(cap, state.level),
    energy,
    exhausted: state.exhausted,
  };
}
