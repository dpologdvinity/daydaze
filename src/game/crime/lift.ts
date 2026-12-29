// Shoplifting in the real shops: which stealth profile (shoplift.ts) each
// shop counter has, the "stolen" tag on what you get away with, and staff
// who know their own stock when they see you wearing it. Hair at the salon is
// a service, so there's nothing there to pocket.
import type { Look } from "../avatar/look.ts";
import {
  itemsIn,
  SHOP_ITEMS,
  wearItem,
  type ShopId,
  type ShopItem,
} from "../economy/shop.ts";
import { typedKeys } from "../core/typed.ts";
import type { CrimeSave } from "./record.ts";
import { START, STORES, type Stealth, type Store } from "./shoplift.ts";

// Which stealth-profile store each shop counter uses; shops absent here (the
// salon, a service) cannot be lifted from.
const LIFT_STORES: Partial<Record<ShopId, Store["id"]>> = {
  thrift: "thrift-store",
  beauty: "drugstore",
  boutique: "designer-boutique",
  piercing: "jewelry",
  shoes: "mall",
};

/** The stealth profile behind a shop's counter, or null if it can't be lifted from. */
export function liftStore(shop: ShopId): Store | null {
  const id = LIFT_STORES[shop];
  return STORES.find((s) => s.id === id) ?? null;
}

/**
 * Whether `itemId` is on the shelf of the counter with stealth-profile id
 * `storeId`. The thrift shop also sells a boutique outfit each day, so any
 * boutique outfit counts there. The server uses this to refuse a lift the
 * client couldn't have made.
 */
export function liftable(storeId: string, itemId: string): boolean {
  const shop = typedKeys(LIFT_STORES).find((id) => LIFT_STORES[id] === storeId);
  return (
    shop !== undefined &&
    SHOP_ITEMS.some(
      (item) =>
        item.id === itemId &&
        (item.store === shop ||
          (shop === "thrift" &&
            item.store === "boutique" &&
            item.slot === "outfit")),
    )
  );
}

/** Got away with it: the item is yours, tagged with where it came from. */
export function tagStolen(
  crime: CrimeSave,
  itemId: string,
  storeId: string,
): CrimeSave {
  return { ...crime, stolen: { ...crime.stolen, [itemId]: storeId } };
}

// Whether wearing `item` leaves the look unchanged, i.e. she already has it on.
const wearing = (look: Look, item: ShopItem) =>
  JSON.stringify(wearItem(look, item)) === JSON.stringify(look);

/** Something you're wearing that was lifted from this shop, if any (`day`
 * picks the day's stock). */
export function recognized(
  crime: CrimeSave,
  look: Look,
  shop: ShopId,
  day = 0,
): ShopItem | null {
  const store = liftStore(shop);
  if (!store) return null;
  return (
    itemsIn(shop, day).find(
      (item) => crime.stolen[item.id] === store.id && wearing(look, item),
    ) ?? null
  );
}

/** Suspicion (of SUSPICION_MAX 100) staff start at once they have spotted their
 * own stock on you: they are watching from the start. */
export const RECOGNIZED_SUSPICION = 50;

/** The opening stealth state: fresh, or already suspicious when `known`
 * (recognized). */
export const startLift = (known: boolean): Stealth =>
  known ? { ...START, suspicion: RECOGNIZED_SUSPICION } : START;
