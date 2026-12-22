// Gallery 44 pottery consignment save types and validator. Pure.
import { cleanPot, type FiredPot } from "./pottery.ts";

/** Most pieces on consignment at Gallery 44 at once. */
export const CONSIGN_SLOTS = 3;

export type Consignment = {
  pot: FiredPot;
  /** Epoch ms when the piece was listed. Validated as finite non-negative integer; never clamped. */
  listedAt: number;
  price: number;
};

/** Plain object (never an array with extra properties) so JSON.stringify preserves the ledger. */
export type ConsignedSave = {
  pieces: Consignment[];
  day: number;
  collected: number;
};

export const NO_CONSIGNED: ConsignedSave = { pieces: [], day: 0, collected: 0 };

function nonNegInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Validates stored consignment state. Timestamps are never clamped; derived fields are dropped. */
export function cleanConsigned(value: unknown): ConsignedSave {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { pieces: [], day: 0, collected: 0 };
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
