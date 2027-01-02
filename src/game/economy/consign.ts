// Gallery 44 pottery consignment save types, validator, pricing, sale timing,
// and daily-allowance collection rules. Pure.
import {
  cleanPot,
  type FiredPot,
  type PotTarget,
} from "../minigames/pottery.ts";
import { MAX_COINS } from "./wallet.ts";

/** Most pieces on consignment at Gallery 44 at once. */
export const CONSIGN_SLOTS = 3;
/** First pieces collected per UTC day pay full asking price; later ones pay half. */
export const CONSIGN_FULL_PAY_SALES = 6;
/** Earliest time a consigned piece can sell after listing (30 min). */
export const MIN_SALE_MS = 30 * 60_000;
/** Extra random-looking deterministic window after `MIN_SALE_MS` (60 min -> 30–90 min total). */
export const SALE_SPAN_MS = 60 * 60_000;
/** Re-exported wallet cap so callers can share the exact ceiling. */
export { MAX_COINS };

const MS_PER_DAY = 86_400_000;

/** Base asking price per pot target (coins). */
const PRICE_BASE: Record<PotTarget, number> = {
  mug: 10,
  bowl: 15,
  vase: 20,
};

/** Score multiplier added on top of `PRICE_BASE` (coins per score point). */
const PRICE_SCALE: Record<PotTarget, number> = {
  mug: 0.3,
  bowl: 0.45,
  vase: 0.6,
};

export type Consignment = {
  /** The listed piece. */
  pot: FiredPot;
  /** Epoch ms when the piece was listed. Validated as finite non-negative integer; never clamped. */
  listedAt: number;
  /** Asking price in coins. */
  price: number;
};

/** Plain object (never an array with extra properties) so JSON.stringify preserves the ledger. */
export type ConsignedSave = {
  /** Up to `CONSIGN_SLOTS` listed pieces. */
  pieces: Consignment[];
  /** The daily collection ledger: the UTC day index (`Math.floor(ms / 86_400_000)`) it covers... */
  day: number;
  /** ...and the number of full/half-price pieces collected on that day. */
  collected: number;
};

/** The empty record; `cleanConsigned` returns a copy with a fresh array. */
const NO_CONSIGNED: ConsignedSave = { pieces: [], day: 0, collected: 0 };

/** A whole number, zero or more. */
function nonNegInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Inlined UTC day number (avoids importing `challenges.ts`). */
function dayIndex(ms: number): number {
  return Math.floor(ms / MS_PER_DAY);
}

/** Deterministic fraction in `[0, 1)` derived purely from `listedAt`. */
function saleFraction(listedAt: number): number {
  let x = (Math.trunc(listedAt) ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 0x1_0000_0000;
}

/** Asking price for a fired pot based on its target shape and score (glaze does not affect price). */
export function askingPrice(pot: FiredPot): number {
  return (
    PRICE_BASE[pot.target] + Math.round(pot.score * PRICE_SCALE[pot.target])
  );
}

/** Deterministic epoch ms when a consigned piece sells (30–90 min after listing).
 * Reads a future `listedAt` as `now` without mutating the saved record. */
export function sellsAt(piece: Consignment, now: number): number {
  const effectiveListedAt = Math.min(piece.listedAt, now);
  return (
    effectiveListedAt +
    MIN_SALE_MS +
    Math.floor(saleFraction(piece.listedAt) * SALE_SPAN_MS)
  );
}

/** Whether a consigned piece is ready to collect at `now`. */
export function isSold(piece: Consignment, now: number): boolean {
  return now >= sellsAt(piece, now);
}

/** Number of consigned pieces currently sold and waiting to be collected. */
export function soldCount(consigned: ConsignedSave, now: number): number {
  let count = 0;
  for (const piece of consigned.pieces) {
    if (isSold(piece, now)) count += 1;
  }
  return count;
}

/** Moves `pots[potIndex]` onto a free consignment plinth. Returns `null` when
 * all `CONSIGN_SLOTS` are full or `potIndex` is invalid. */
export function consignPot(
  pots: readonly FiredPot[],
  consigned: ConsignedSave,
  potIndex: number,
  now: number,
): { pots: FiredPot[]; consigned: ConsignedSave; piece: Consignment } | null {
  if (consigned.pieces.length >= CONSIGN_SLOTS) return null;
  if (!Number.isInteger(potIndex) || potIndex < 0 || potIndex >= pots.length) {
    return null;
  }
  const pot = pots[potIndex];
  const piece: Consignment = {
    pot,
    listedAt: now,
    price: askingPrice(pot),
  };
  return {
    pots: [...pots.slice(0, potIndex), ...pots.slice(potIndex + 1)],
    consigned: {
      ...consigned,
      pieces: [...consigned.pieces, piece],
    },
    piece,
  };
}

/** Collects sold pieces oldest-first (`listedAt` ascending).
 * Resets the daily counter on a new UTC day. The first `CONSIGN_FULL_PAY_SALES`
 * pieces collected in a day pay full `price`; later ones pay `Math.floor(price / 2)`.
 * A piece whose payout would exceed `MAX_COINS` stays sold and uncollected,
 * does not consume the allowance, and the walk continues to subsequent sold pieces. */
export function collectConsigned(
  consigned: ConsignedSave,
  coins: number,
  now: number,
): {
  consigned: ConsignedSave;
  coinsEarned: number;
  collected: Consignment[];
  kept: Consignment[];
} {
  const today = dayIndex(now);
  let collectedToday = consigned.day === today ? consigned.collected : 0;
  let balance = coins;
  let coinsEarned = 0;
  const collected: Consignment[] = [];
  const kept: Consignment[] = [];

  const soldSorted = consigned.pieces
    .filter((piece) => isSold(piece, now))
    .sort((a, b) => a.listedAt - b.listedAt);
  const unsold = consigned.pieces.filter((piece) => !isSold(piece, now));

  for (const piece of soldSorted) {
    const payout =
      collectedToday < CONSIGN_FULL_PAY_SALES
        ? piece.price
        : Math.floor(piece.price / 2);
    if (balance + payout <= MAX_COINS) {
      balance += payout;
      coinsEarned += payout;
      collectedToday += 1;
      collected.push(piece);
    } else {
      kept.push(piece);
    }
  }
  kept.push(...unsold);

  return {
    consigned: {
      pieces: kept,
      day: today,
      collected: collectedToday,
    },
    coinsEarned,
    collected,
    kept,
  };
}

/** Validates stored consignment state. Timestamps are never clamped; derived fields are dropped. */
export function cleanConsigned(value: unknown): ConsignedSave {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...NO_CONSIGNED, pieces: [] };
  }
  const rawPieces: unknown = Reflect.get(value, "pieces");
  const rawDay: unknown = Reflect.get(value, "day");
  const rawCollected: unknown = Reflect.get(value, "collected");
  const pieces: Consignment[] = [];
  if (Array.isArray(rawPieces)) {
    for (const item of rawPieces) {
      if (pieces.length >= CONSIGN_SLOTS) break;
      if (typeof item !== "object" || item === null) continue;
      const pot = cleanPot(Reflect.get(item, "pot"));
      const listedAt: unknown = Reflect.get(item, "listedAt");
      const price: unknown = Reflect.get(item, "price");
      if (pot && nonNegInt(listedAt) && nonNegInt(price)) {
        pieces.push({ pot, listedAt, price });
      }
    }
  }
  return {
    pieces,
    day: nonNegInt(rawDay) ? rawDay : 0,
    collected: nonNegInt(rawCollected) ? rawCollected : 0,
  };
}
