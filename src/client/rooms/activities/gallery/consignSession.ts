// Shared consignment desk state for Gallery 44: the module-level store read
// by `ConsignPanel.tsx`, `Gallery.tsx`, and the apartment `PotteryShelf`
// reminder card. App owns persistence (it installs `commit`).
import {
  collectConsigned,
  consignPot,
  type ConsignedSave,
  type Consignment,
} from "../../../../game/economy/consign.ts";
import type { FiredPot } from "../../../../game/minigames/pottery.ts";
import { createStore } from "../../shared/store.ts";

/** State persisted by App and read by the gallery plinths, panel, and apartment shelf. */
export type GalleryConsignCommit = {
  pots: FiredPot[];
  consigned: ConsignedSave;
  coins: number;
};

type Session = {
  /** Player's shelf pots (`save.pots`). */
  pots: FiredPot[];
  /** Consigned pieces and daily collection ledger (`save.consigned`). */
  consigned: ConsignedSave;
  /** Current wallet balance (`save.coins`). */
  coins: number;
  /** Optional dev-only clock offset in ms (used to test/preview sales). */
  nowOffsetMs: number;
  /** Installed by App: atomically persists pots, consigned state, and coins. */
  commit: ((next: GalleryConsignCommit) => void) | null;
};

/** The Gallery 44 consignment desk store. */
export const galleryConsign = createStore<Session>({
  pots: [],
  consigned: { pieces: [], day: 0, collected: 0 },
  coins: 0,
  nowOffsetMs: 0,
  commit: null,
});

/** Current effective timestamp for consignment sale checks. */
export function consignNow(): number {
  return Date.now() + galleryConsign.get().nowOffsetMs;
}

/** Moves `pots[potIndex]` onto a free consignment plinth and commits atomically. */
export function listPotForConsignment(
  potIndex: number,
  now: number = consignNow(),
): Consignment | null {
  const state = galleryConsign.get();
  const next = consignPot(state.pots, state.consigned, potIndex, now);
  if (!next) return null;
  galleryConsign.set({ pots: next.pots, consigned: next.consigned });
  state.commit?.({
    pots: next.pots,
    consigned: next.consigned,
    coins: state.coins,
  });
  return next.piece;
}

/** Collects all sold pieces that fit under `MAX_COINS` and commits coins + ledger atomically. */
export function collectSoldConsignments(now: number = consignNow()): {
  coinsEarned: number;
  collected: Consignment[];
} {
  const state = galleryConsign.get();
  const result = collectConsigned(state.consigned, state.coins, now);
  if (result.collected.length === 0) {
    return { coinsEarned: 0, collected: [] };
  }
  const nextCoins = state.coins + result.coinsEarned;
  galleryConsign.set({ consigned: result.consigned, coins: nextCoins });
  state.commit?.({
    pots: state.pots,
    consigned: result.consigned,
    coins: nextCoins,
  });
  return { coinsEarned: result.coinsEarned, collected: result.collected };
}
