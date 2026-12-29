// Stamina and energy for running (Shift), sprinting (tap Shift, then Shift +
// W/Up), and jumping (Space in any room when no minigame claims it). Pure
// logic, no React or three.js. Low energy, hunger and thirst reduce the
// stamina cap, slow recovery, and raise exertion cost, while never
// soft-locking normal walking. State lives in memory, like hunger and thirst.
import { freshNeeds, type Needs } from "../food/needs.ts";

/** How the player is moving: on foot, running (Shift) or sprinting (armed
 * double-Shift + forward). */
export type RunMode = "walk" | "run" | "sprint";

/** The player's stamina and energy; mutated in place by stepStaminaInPlace. */
export type StaminaState = {
  /** Current stamina, 0..maxStamina(energy, needs). */
  level: number;
  /** Energy reserve, 0..1 (1 = rested). Drains slowly over play and faster with exertion. */
  energy: number;
  /** True after hitting 0; stays exhausted until recovered past `RECOVER_AT`. */
  exhausted: boolean;
};

/** Tracks double-Shift timing and whether sprint mode is currently armed. */
export type ShiftSprintState = {
  /** Two quick Shift presses were seen and a Shift key is still held. */
  armed: boolean;
  /** Timestamp (ms) of the last distinct Shift keydown; 0 for none yet. */
  lastShiftAt: number;
};

/** What the stamina/energy HUD shows. */
export type StaminaHudView = {
  /** Hidden while stamina is full and energy is high. */
  visible: boolean;
  label: "Catching breath" | "Sprinting" | "Running" | "Stamina";
};

/** Ground speed when running with Shift held, m/s (versus WALK_SPEED = 2.6). */
export const RUN_SPEED = 4.2;
/** Ground speed when sprinting (double-tap Shift + W/Up), m/s. */
export const SPRINT_SPEED = 5.8;

/** Window (ms) between two Shift presses to arm the faster sprint mode. */
export const DOUBLE_SHIFT_MS = 600;

/** Stamina drained per second while running at full energy and fed (about 34
 * s from full to exhausted; the cost rises a little as energy drains). */
export const RUN_STAMINA_DRAIN_PER_SEC = 0.029;
/** Stamina drained per second while sprinting at full energy and fed (about 17
 * s from full to exhausted). */
export const SPRINT_STAMINA_DRAIN_PER_SEC = 0.058;
/** Stamina recovered per second while standing still. */
export const STAMINA_RECOVER_IDLE = 0.22;
/** Stamina recovered per second while walking (not running/sprinting). */
export const STAMINA_RECOVER_WALK = 0.11;
/** Energy drained per second while running. */
export const RUN_ENERGY_DRAIN_PER_SEC = 0.004;
/** Energy drained per second while sprinting. */
export const SPRINT_ENERGY_DRAIN_PER_SEC = 0.008;
/** Energy drained passively per second over play (~40 minutes full to empty). */
export const PASSIVE_ENERGY_DRAIN_PER_SEC = 1 / 2400;
/** Energy restored per second when resting (standing still). */
export const REST_ENERGY_RECOVER_PER_SEC = 0.008;

/** Stamina cost of a jump, before hunger/thirst/energy multiplier. */
export const JUMP_STAMINA_COST = 0.22;
/** Energy cost of a jump. */
export const JUMP_ENERGY_COST = 0.015;
/** Minimum stamina needed to start a jump (when not exhausted). */
export const JUMP_MIN_STAMINA = 0.12;

/** Once exhausted, stamina must recover to at least this fraction of cap before running or jumping again. */
export const RECOVER_AT = 0.25;
/** Energy level below which the HUD stays visible even when stamina is full. */
export const LOW_ENERGY_HUD_AT = 0.75;

/** Needs begin reducing stamina once hunger or thirst passes this mark. */
const NEED_IMPACT_FROM = 0.3;

// Clamps to [0, 1]; a non-finite value (NaN, Infinity) counts as 0.
const clamp01 = (v: number): number =>
  Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;

// The more pressing of hunger and thirst, 0..1.
function worstNeed(needs: Needs): number {
  const h = clamp01(needs.hunger);
  const t = clamp01(needs.thirst);
  return Math.max(h, t);
}

// 0 until the worst need passes NEED_IMPACT_FROM, then ramps linearly to 1 at
// a full need; the maxStamina, drain and recovery multipliers all key off it.
function needPenalty(needs: Needs): number {
  const worst = worstNeed(needs);
  if (worst <= NEED_IMPACT_FROM) return 0;
  return (worst - NEED_IMPACT_FROM) / (1 - NEED_IMPACT_FROM);
}

/** A rested, full-stamina state. */
export const freshStamina = (): StaminaState => ({
  level: 1,
  energy: 1,
  exhausted: false,
});

/** A fresh double-Shift tracker: nothing pressed, sprint not armed. */
export const createShiftSprintState = (): ShiftSprintState => ({
  armed: false,
  lastShiftAt: 0,
});

/** Records a Shift keydown; two distinct presses within `DOUBLE_SHIFT_MS` arm sprint. */
export function onShiftDown(
  s: ShiftSprintState,
  nowMs: number,
  repeat: boolean,
): void {
  if (repeat || !Number.isFinite(nowMs)) return;
  if (
    s.lastShiftAt > 0 &&
    nowMs >= s.lastShiftAt &&
    nowMs - s.lastShiftAt <= DOUBLE_SHIFT_MS
  ) {
    s.armed = true;
  }
  s.lastShiftAt = nowMs;
}

/** Disarms sprint once neither Shift key remains held. */
export function onShiftUp(
  s: ShiftSprintState,
  held: ReadonlySet<string>,
): void {
  if (!held.has("ShiftLeft") && !held.has("ShiftRight")) {
    s.armed = false;
  }
}

/** Resets double-Shift tracking (e.g. on window blur). */
export function resetShiftSprint(s: ShiftSprintState): void {
  s.armed = false;
  s.lastShiftAt = 0;
}

/** Resolves desired run mode from currently held keys and carry state. */
export function resolveRunMode(
  held: ReadonlySet<string>,
  sprintArmed: boolean,
  carrying: boolean,
): RunMode {
  if (carrying) return "walk";
  const shiftHeld = held.has("ShiftLeft") || held.has("ShiftRight");
  if (!shiftHeld) return "walk";
  const forwardHeld = held.has("KeyW") || held.has("ArrowUp");
  return sprintArmed && forwardHeld ? "sprint" : "run";
}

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

/** Whether the player can start or keep running/sprinting right now. */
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
 * Mutates `state` in place with zero allocations (safe inside `useFrame`).
 * Returns the active movement mode (`walk`, `run`, or `sprint`) for this step.
 */
export function stepStaminaInPlace(
  state: StaminaState,
  mode: RunMode,
  moving: boolean,
  needs: Needs,
  seconds: number,
): RunMode {
  if (!Number.isFinite(seconds) || seconds <= 0) return "walk";

  const activeMode: RunMode =
    mode !== "walk" && moving && canSprint(state, needs) ? mode : "walk";

  // Energy ticks down slowly with play (the passive drain), faster while
  // running/sprinting (their own drain on top), and recovers gently at rest.
  let energy = state.energy;
  if (activeMode === "sprint") {
    energy = clamp01(
      energy -
        seconds * (SPRINT_ENERGY_DRAIN_PER_SEC + PASSIVE_ENERGY_DRAIN_PER_SEC),
    );
  } else if (activeMode === "run") {
    energy = clamp01(
      energy -
        seconds * (RUN_ENERGY_DRAIN_PER_SEC + PASSIVE_ENERGY_DRAIN_PER_SEC),
    );
  } else if (moving) {
    energy = clamp01(energy - seconds * PASSIVE_ENERGY_DRAIN_PER_SEC);
  } else {
    energy = clamp01(energy + seconds * REST_ENERGY_RECOVER_PER_SEC);
  }

  const cap = maxStamina(energy, needs);
  let level = state.level;
  let exhausted = state.exhausted;
  // Stamina: exertion drains it (hitting 0 flags exhaustion); walking or
  // standing recovers it, up to the cap, and exhaustion lifts once she has
  // recovered past RECOVER_AT of the cap.
  if (activeMode !== "walk") {
    const baseDrain =
      activeMode === "sprint"
        ? SPRINT_STAMINA_DRAIN_PER_SEC
        : RUN_STAMINA_DRAIN_PER_SEC;
    const cost = baseDrain * drainMultiplier(energy, needs) * seconds;
    level = Math.max(0, level - cost);
    if (level === 0) exhausted = true;
  } else {
    const baseRate = moving ? STAMINA_RECOVER_WALK : STAMINA_RECOVER_IDLE;
    const gain = baseRate * recoveryMultiplier(energy, needs) * seconds;
    level = Math.min(cap, level + gain);
    if (exhausted && level >= cap * RECOVER_AT) exhausted = false;
  }

  // Clamp down cleanly if cap shrank due to hunger/thirst/energy.
  if (level > cap) level = cap;

  state.level = level;
  state.energy = energy;
  state.exhausted = exhausted;
  return activeMode;
}

/**
 * Pure wrapper around `stepStaminaInPlace`. Advances stamina and energy by
 * `seconds`, returning the updated state and active movement mode.
 */
export function stepStamina(
  state: StaminaState,
  input: {
    mode: RunMode;
    moving: boolean;
    needs: Needs;
  },
  seconds: number,
): { state: StaminaState; mode: RunMode } {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return { state, mode: "walk" };
  }
  const next: StaminaState = {
    level: state.level,
    energy: state.energy,
    exhausted: state.exhausted,
  };
  const mode = stepStaminaInPlace(
    next,
    input.mode,
    input.moving,
    input.needs,
    seconds,
  );
  return { state: next, mode };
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

/** Computes whether the stamina/energy HUD should show and which heading to display. */
export function staminaHudView(
  snapshot: StaminaState & { mode: RunMode },
  needs: Needs,
): StaminaHudView {
  const cap = maxStamina(snapshot.energy, needs);
  const visible =
    snapshot.exhausted ||
    snapshot.level < cap - 0.01 ||
    snapshot.energy < LOW_ENERGY_HUD_AT;
  const label = snapshot.exhausted
    ? "Catching breath"
    : snapshot.mode === "sprint"
      ? "Sprinting"
      : snapshot.mode === "run"
        ? "Running"
        : "Stamina";
  return { visible, label };
}
