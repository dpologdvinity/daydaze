// Non-graphic injury recovery and hospital treatment, on the wall clock.
import { isRecord } from "./typed.ts";
import { spend } from "./wallet.ts";

export type Injury = { endsAt: number | null };
export const DEFAULT_INJURY: Injury = { endsAt: null };
export const INJURY_MS = 180_000;
export const TREATMENT_MS = 30_000;
export const TREATMENT_COST = 20;

export function isInjured(injury: Injury, now: number): boolean {
  return injury.endsAt !== null && injury.endsAt > now;
}

export function injure(injury: Injury, now: number): Injury {
  return {
    endsAt: Math.min(
      now + 2 * INJURY_MS,
      Math.max(now, injury.endsAt ?? now) + INJURY_MS,
    ),
  };
}

export function treatInjury(
  injury: Injury,
  now: number,
  coins: number,
): { injury: Injury; coins: number } | null {
  if (!isInjured(injury, now) || (injury.endsAt ?? now) <= now + TREATMENT_MS)
    return { injury, coins };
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
