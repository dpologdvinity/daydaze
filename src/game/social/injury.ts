// Non-graphic injury recovery and hospital treatment, on the wall clock.
import { isRecord } from "../core/typed.ts";
import { spend } from "../economy/wallet.ts";

export type Injury = { endsAt: number | null };
export const DEFAULT_INJURY: Injury = { endsAt: null };
export const INJURY_MS = 180_000;
export const TREATMENT_MS = 30_000;
export const TREATMENT_COST = 20;

export function isInjured(injury: Injury, now: number): boolean {
  return injury.endsAt !== null && injury.endsAt > now;
}

/** Gentle side-to-side motion is disabled for reduced motion. */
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

export function injure(injury: Injury, now: number): Injury {
  return {
    endsAt: Math.min(
      now + 2 * INJURY_MS,
      Math.max(now, injury.endsAt ?? now) + INJURY_MS,
    ),
  };
}

/** A paid treatment update, or null when no treatment can be applied. */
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

export function validateInjury(value: unknown): Injury {
  if (!isRecord(value)) return DEFAULT_INJURY;
  return typeof value.endsAt === "number" && Number.isFinite(value.endsAt)
    ? { endsAt: value.endsAt }
    : DEFAULT_INJURY;
}
