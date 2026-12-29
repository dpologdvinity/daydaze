// The pouch's shared state and actions. The save holds the pouch, collection, gift day
// and the coins; App mirrors them into `pouchDesk` and installs `commit`, which
// writes a new set back into the save (the same pattern as the garden desk).
// Actions read the desk, not a render snapshot, so a fast double click can't
// spend or use the same thing twice. Everything is 18+ only: at 13+ nothing
// here does anything.

import { playSoundFile } from "../../audio/soundFiles.ts";
import { activeTier, allows } from "../../game/core/age.ts";
import {
  emptyGrow,
  growAction,
  type GrowAction,
  type GrowSave,
  type GrowWallet,
} from "../../game/home/grow.ts";
import { homeVisit } from "../net/home.ts";
import { dayOf } from "../../game/economy/challenges.ts";
import {
  buyItem,
  claimGift,
  discoverStrain,
  itemOf,
  removeItem,
  type Inventory,
  type ItemId,
  type Shop,
  type StrainCollection,
} from "../../game/economy/inventory.ts";
import { take } from "../effects/high.ts";
import { triggerSmoke } from "../effects/smokeEffect.ts";
import { createStore } from "../rooms/shared/store.ts";

/** The part of the save the pouch changes, written back through `commit`. */
export type PouchSave = {
  inventory: Inventory;
  /** Named strains she has found; kept for good. */
  strainCollection: StrainCollection;
  /** The day number (`dayOf`) she last took the friend's free item. */
  giftDay: number;
  /** The wallet, shared with the other counters. */
  coins: number;
};

// Shared empty pouch for the desk's initial value (never mutated).
const NONE: Inventory = {};

/** The desk: the pouch, the garden and the plumbing back to the save. `grow`,
 * `atOwnHome` and `commitGrow` serve the home garden; `growPending` locks the
 * desk while a garden action is being saved; `note` is the last result line;
 * `commit` is installed by App (null until then, so actions only update the
 * desk). */
export const pouchDesk = createStore<
  PouchSave & {
    grow: GrowSave;
    atOwnHome: boolean;
    growPending: boolean;
    note: string;
    commit: ((next: PouchSave) => void) | null;
    commitGrow:
      | ((
          change: (current: GrowWallet) => GrowWallet | null,
        ) => Promise<boolean>)
      | null;
  }
>({
  inventory: NONE,
  strainCollection: [],
  grow: emptyGrow(),
  atOwnHome: false,
  growPending: false,
  giftDay: 0,
  coins: 0,
  /** What just happened, for the pouch panel's status line. */
  note: "",
  commit: null,
  commitGrow: null,
});

/** Publishes `next` and `note` on the desk, then asks App to save it. */
const commit = (next: PouchSave, note: string) => {
  pouchDesk.set({ ...next, note });
  pouchDesk.get().commit?.(next);
};

/** Whether pouch actions may run now: not mid-garden-save, and 18+ only. */
const open = () =>
  !pouchDesk.get().growPending && allows(activeTier(), "drugs");

/** Buys `id` at `shop` into the pouch. Returns whether it was bought. */
export function buy(shop: Shop, id: ItemId): boolean {
  const d = pouchDesk.get();
  const bought = open()
    ? buyItem(shop, d.coins, d.inventory, id, dayOf(Date.now()))
    : null;
  if (!bought) return false;
  const strainCollection = discoverStrain(d.strainCollection, id);
  const discovered = strainCollection.length > d.strainCollection.length;
  commit(
    {
      inventory: bought.inventory,
      strainCollection,
      giftDay: d.giftDay,
      coins: bought.coins,
    },
    `Bought a ${itemOf(id)?.name ?? "thing"}${discovered ? " · New strain discovered" : ""}`,
  );
  if (discovered) void playSoundFile("strain-discovery", 0.85);
  else void playSoundFile("strain-purchase", 0.45);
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
  commit(
    {
      inventory: left,
      strainCollection: d.strainCollection,
      giftDay: d.giftDay,
      coins: d.coins,
    },
    `Used ${item.name}`,
  );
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
    {
      inventory: got.inventory,
      strainCollection: d.strainCollection,
      giftDay: got.giftDay,
      coins: d.coins,
    },
    `Your friend gave you a ${itemOf(got.item)?.name ?? "gift"}`,
  );
  void playSoundFile("strain-gift", 0.75);
  return got.item;
}

/** Applies a home-garden action through the same desk as every pouch change. */
export async function tendGrow(
  action: GrowAction,
  now = Date.now(),
): Promise<boolean> {
  const d = pouchDesk.get();
  if (
    !d.atOwnHome ||
    homeVisit.get().owner !== null ||
    !d.commitGrow ||
    d.growPending
  )
    return false;
  const tier = activeTier();
  // Reserve the shared desk until App has committed the action. A simultaneous
  // pouch action cannot publish a snapshot from before the save update.
  pouchDesk.set({ growPending: true });
  try {
    const ok = await d.commitGrow((current) =>
      growAction(tier, current, action, now),
    );
    if (ok && action.kind === "harvest")
      pouchDesk.set({ note: "Harvest added to your pouch" });
    return ok;
  } finally {
    pouchDesk.set({ growPending: false });
  }
}
