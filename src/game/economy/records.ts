// Records from Vinyl Vault: each of the jukebox's tracks on vinyl. Bought
// ones play on the record player at home. Pure.
import { spend } from "./wallet.ts";

/** The jukebox's tracks, by id (src/audio/proceduralJukebox.ts; its test
 * checks the two lists match). Kept here so the save, which the server
 * also reads, needs no browser audio code. */
export const RECORD_IDS = [
  "savanna-nightclub",
  "canopy-lofi",
  "waterhole-twilight",
  "carnival-calliope",
  "sugar-rush-pop",
  "warehouse-acid",
  "player-two-chiptune",
  "la-noche-salsa",
  "roller-disco",
] as const;
/** One record id (the same as a jukebox `TrackId`). */
export type RecordId = (typeof RECORD_IDS)[number];

/** Coins for one record. */
export const RECORD_PRICE = 30;

/** Whether a value (from a save or the network) is a known record id. */
export function isTrackId(id: unknown): id is RecordId {
  return RECORD_IDS.some((r) => r === id);
}

/** A saved crate: real tracks only, each once. */
export function cleanRecords(value: unknown): RecordId[] {
  const ids = Array.isArray(value) ? value.filter(isTrackId) : [];
  return [...new Set(ids)];
}

/** The outcome of a purchase: the new balance and crate, or why it failed. */
export type RecordSale =
  | { ok: true; coins: number; records: RecordId[] }
  | { ok: false; reason: "owned" | "unknown" | "coins" };

/** Buys record `id` for `RECORD_PRICE`; fails if unknown, already owned, or unaffordable. */
export function buyRecord(
  coins: number,
  records: readonly RecordId[],
  id: string,
): RecordSale {
  if (!isTrackId(id)) return { ok: false, reason: "unknown" };
  if (records.includes(id)) return { ok: false, reason: "owned" };
  const left = spend(coins, RECORD_PRICE);
  if (left === null) return { ok: false, reason: "coins" };
  return { ok: true, coins: left, records: [...records, id] };
}
