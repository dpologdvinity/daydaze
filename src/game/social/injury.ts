// Non-graphic injury recovery and hospital treatment, on the wall clock (ms
// since the epoch, so recovery continues across reloads). The injury is just an
// end time: while it is in the future the doll limps and can pay for treatment
// that shortens the wait. Pure; saved with the player (validateInjury reads it
// back). Used by the client hospital and movement code.
import { isRecord } from "../core/typed.ts";
import { spend } from "../economy/wallet.ts";

/** `endsAt` is the wall-clock ms the injury heals, or null when uninjured. */
export type Injury = { endsAt: number | null };
export const DEFAULT_INJURY: Injury = { endsAt: null };
/** Each injury adds this much recovery time (ms); repeats stack up to twice it. */
export const INJURY_MS = 180_000;
/** Treatment cuts the remaining time down to this (ms). */
export const TREATMENT_MS = 30_000;
/** Coins a treatment costs. */
export const TREATMENT_COST = 20;

/** Whether the injury has not healed yet at `now` (ms). */
export function isInjured(injury: Injury, now: number): boolean {
  return injury.endsAt !== null && injury.endsAt > now;
}

/** The limp: a gentle side-to-side sway in radians (at most 0.08), 0 unless
 * moving and injured; `calm` (reduced motion) turns it off. */
export function limpAngle(
  injury: Injury,
  now: number,
  moving: boolean,
  calm: boolean,
  seconds: number,
): number {
  return moving && !calm && isInjured(injury, now)
    ? 0.08 * Math.sin(seconds * 5)
    : 0;
}

/** The injury after another hurt at `now`: adds INJURY_MS to what is left,
 * capped at twice INJURY_MS from now. */
export function injure(injury: Injury, now: number): Injury {
  return {
    endsAt: Math.min(
      now + 2 * INJURY_MS,
      Math.max(now, injury.endsAt ?? now) + INJURY_MS,
    ),
  };
}

/** A paid treatment: the injury cut to TREATMENT_MS from now and the coins
 * left. Null when not injured, when no more than TREATMENT_MS remains, or
 * when the wallet cannot cover TREATMENT_COST. */
export function treatInjury(
  injury: Injury,
  now: number,
  coins: number,
): { injury: Injury; coins: number } | null {
  if (!isInjured(injury, now) || (injury.endsAt ?? now) <= now + TREATMENT_MS)
    return null;
  const left = spend(coins, TREATMENT_COST);
  if (left === null) return null;
  return {
    injury: { endsAt: Math.min(injury.endsAt ?? now, now + TREATMENT_MS) },
    coins: left,
  };
}

/** An injury read from storage; anything malformed becomes uninjured. */
export function validateInjury(value: unknown): Injury {
  if (!isRecord(value)) return DEFAULT_INJURY;
  return typeof value.endsAt === "number" && Number.isFinite(value.endsAt)
    ? { endsAt: value.endsAt }
    : DEFAULT_INJURY;
}
