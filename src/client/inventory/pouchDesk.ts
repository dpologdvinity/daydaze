// The pouch's shared state and actions. The save holds the pouch, the gift day
// and the coins; App mirrors them into `pouchDesk` and installs `commit`, which
// writes a new set back into the save (the same pattern as the garden desk).
// Actions read the desk, not a render snapshot, so a fast double click can't
// spend or use the same thing twice. Everything is 18+ only: at 13+ nothing
// here does anything.

import { activeTier, allows } from "../../game/age.ts";
import {
  emptyGrow,
  growAction,
  type GrowAction,
  type GrowSave,
  type GrowWallet,
} from "../../game/home/grow.ts";
import { homeVisit } from "../net/home.ts";
import { dayOf } from "../../game/challenges.ts";
import {
  buyItem,
  claimGift,
  itemOf,
  removeItem,
  type Inventory,
  type ItemId,
  type Shop,
} from "../../game/inventory.ts";
import { take } from "../effects/high.ts";
import { triggerSmoke } from "../effects/smokeEffect.ts";
import { createStore } from "../rooms/shared/store.ts";

export type PouchSave = {
  inventory: Inventory;
  giftDay: number;
  coins: number;
};

const NONE: Inventory = {};

export const pouchDesk = createStore<
  PouchSave & {
    grow: GrowSave;
    atOwnHome: boolean;
    note: string;
    commit: ((next: PouchSave) => void) | null;
    commitGrow:
      ((change: (current: GrowWallet) => GrowWallet | null) => void) | null;
  }
>({
  inventory: NONE,
  grow: emptyGrow(),
  atOwnHome: false,
  giftDay: 0,
  coins: 0,
  /** What just happened, for the pouch panel's status line. */
  note: "",
  commit: null,
  commitGrow: null,
});

const commit = (next: PouchSave, note: string) => {
  pouchDesk.set({ ...next, note });
  pouchDesk.get().commit?.(next);
};

const open = () => allows(activeTier(), "drugs");

/** Buys `id` at `shop` into the pouch. Returns whether it was bought. */
export function buy(shop: Shop, id: ItemId): boolean {
  const d = pouchDesk.get();
  const bought = open()
    ? buyItem(shop, d.coins, d.inventory, id, dayOf(Date.now()))
    : null;
  if (!bought) return false;
  commit(
    { inventory: bought.inventory, giftDay: d.giftDay, coins: bought.coins },
    `Bought a ${itemOf(id)?.name ?? "thing"}`,
  );
  return true;
}

/** Uses one `id` from the pouch (the dose starts only if it is taken).
 * Returns whether it was used. */
export function takeFromPouch(id: ItemId): boolean {
  const d = pouchDesk.get();
  const item = itemOf(id);
  const left = open() ? removeItem(d.inventory, id) : null;
  if (!item || !left || !take(item.dose, item.strain)) return false;
  if (item.dose === "joint" || item.dose === "vape") {
    triggerSmoke(item.dose);
  }
  commit({ inventory: left, giftDay: d.giftDay, coins: d.coins }, "");
  return true;
}

/** The friend's free item for today, if there is one and there's room.
 * Returns what she got, or null. */
export function takeGift(now = Date.now()): ItemId | null {
  const d = pouchDesk.get();
  if (!open()) return null;
  const today = dayOf(now);
  const got = claimGift(d.inventory, d.giftDay, today);
  if (!got) {
    // nothing taken: say why (the pouch panel shows it when she carries something)
    pouchDesk.set({
      note: d.giftDay >= today ? "Come back tomorrow" : "Your pouch is full",
    });
    return null;
  }
  commit(
    { inventory: got.inventory, giftDay: got.giftDay, coins: d.coins },
    `Your friend gave you a ${itemOf(got.item)?.name ?? "gift"}`,
  );
  return got.item;
}

/** Applies a home-garden action through the same desk as every pouch change. */
export function tendGrow(action: GrowAction, now = Date.now()): boolean {
  const d = pouchDesk.get();
  if (!d.atOwnHome || homeVisit.get().owner !== null || !d.commitGrow)
    return false;
  const tier = activeTier();
  // Optimistically update the desk to guard against repeat clicks. The queued
  // save update reruns the same action on its current wallet, pouch and plots.
  const change = (current: GrowWallet) =>
    growAction(tier, current, action, now);
  const next = change({ grow: d.grow, coins: d.coins, inventory: d.inventory });
  if (!next) return false;
  pouchDesk.set({
    ...next,
    note: action.kind === "harvest" ? "Harvest added to your pouch" : d.note,
  });
  d.commitGrow(change);
  return true;
}
