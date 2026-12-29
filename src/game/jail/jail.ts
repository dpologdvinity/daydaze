// Jail sentences and bail, saved as an end time on the wall clock so the
// countdown survives a reload. Pure; wanted.ts and police/arrest.ts start
// sentences, the jail HUD in src/client/ shows the countdown.
import { spend } from "../economy/wallet.ts";
import type { RoomId } from "../core/roomTypes.ts";
import { isRecord } from "../core/typed.ts";

/** Sentences run on the wall clock and are saved as an end time (epoch ms),
 * or null when free. */
export type JailSave = { endsAt: number | null };

/** Not in jail. */
export const DEFAULT_JAIL: JailSave = { endsAt: null };

const MINUTE_MS = 60_000;
/** Bail: 20 coins plus 10 for each minute (rounded up) left to serve. */
export const BAIL_BASE_COINS = 20;
export const BAIL_PER_MINUTE_COINS = 10;
/** Time (ms) one good-behavior win takes off the sentence. */
export const GOOD_BEHAVIOR_MS = 30_000;
/** Minimum wait between yard push-up sets so players cannot spam off a sentence. */
export const PUSHUP_COOLDOWN_MS = 60_000;

/** Whether the player may do another set of yard push-ups at `now`. */
export function canDoPushups(lastAt: number | null, now: number): boolean {
  return lastAt === null || now - lastAt >= PUSHUP_COOLDOWN_MS;
}

/** A sentence of `minutes` starting at `now` (epoch ms). */
export function sentence(now: number, minutes: number): JailSave {
  return { endsAt: now + minutes * MINUTE_MS };
}

/** Milliseconds left to serve at `now`; 0 when free or done. */
export function remainingMs(jail: JailSave, now: number): number {
  if (jail.endsAt === null) return 0;
  return Math.max(0, jail.endsAt - now);
}

/** Whether she is still serving at `now`. */
export function isJailed(jail: JailSave, now: number): boolean {
  return remainingMs(jail, now) > 0;
}

/** The cell block is the only available destination during a sentence. */
export function jailAllowsTravel(
  jail: JailSave,
  now: number,
  room: RoomId,
): boolean {
  return room === "jail" || !isJailed(jail, now);
}

/** Coins to buy out the rest of the sentence; 0 when not jailed. */
export function bailCost(jail: JailSave, now: number): number {
  const minutesLeft = Math.ceil(remainingMs(jail, now) / MINUTE_MS);
  if (minutesLeft === 0) return 0;
  return BAIL_BASE_COINS + minutesLeft * BAIL_PER_MINUTE_COINS;
}

/** Each good-behavior win (cards, push-ups) takes GOOD_BEHAVIOR_MS off; a
 * sentence that reaches zero is cleared (null). */
export function goodBehavior(jail: JailSave, now: number): JailSave {
  if (jail.endsAt === null) return jail;
  const endsAt = Math.max(now, jail.endsAt - GOOD_BEHAVIOR_MS);
  return { endsAt: endsAt === now ? null : endsAt };
}

/** A community service set graded S, A or B earns a minute off (two
 * good-behavior wins); a C or no grade earns nothing. */
export function rhythmService(
  jail: JailSave,
  now: number,
  grade: "S" | "A" | "B" | "C" | null,
): JailSave {
  if (grade === null || grade === "C") return jail;
  return goodBehavior(goodBehavior(jail, now), now);
}

/** Pays the bail from the wallet and frees her. Not jailed: unchanged. Null
 * when the player cannot afford it. */
export function bailOut(
  jail: JailSave,
  now: number,
  coins: number,
): { jail: JailSave; coins: number } | null {
  if (!isJailed(jail, now)) return { jail, coins };
  const left = spend(coins, bailCost(jail, now));
  return left === null ? null : { jail: { endsAt: null }, coins: left };
}

/** A sentence read from storage: untrusted, so anything that is not a finite
 * time is dropped (free). */
export function validateJail(value: unknown): JailSave {
  if (!isRecord(value)) return DEFAULT_JAIL;
  const endsAt = value.endsAt;
  return typeof endsAt === "number" && Number.isFinite(endsAt)
    ? { endsAt }
    : DEFAULT_JAIL;
}
