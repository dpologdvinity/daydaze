// The pouch: the weed she buys or is given and carries to use later. An item
// is a method (joint, vape, edible) of a strain (effects/substances.ts); the
// pouch is a sparse count per item with caps. Also the two shops' menus (the
// gas-station counter sells weak hemp, the dispensary every other strain) and
// the friend's one free item a day. Pure; the client keeps the pouch in the
// save. Everything that touches it is 18+ only (age.ts), but a teen save keeps
// its pouch rather than losing it.

import { allows, type ContentTier } from "../core/age.ts";
import {
  isNamedStrain,
  NAMED_STRAIN_IDS,
  NAMED_STRAINS,
  STRAINS,
  type Dose,
  type NamedStrain,
  type Strain,
} from "../effects/substances.ts";
import { spend } from "./wallet.ts";

/** The doses she can carry: the weed methods. */
export const WEED_DOSES = ["joint", "vape", "edible"] as const satisfies Dose[];
/** One of the weed methods. */
export type WeedDose = (typeof WEED_DOSES)[number];

/** An item id: `<method>-<strain>`, e.g. `joint-hybrid`. */
export type ItemId = `${WeedDose}-${Strain}`;
/** One buyable, carryable item: its method, its strain and a display name. */
export type Item = { id: ItemId; dose: WeedDose; strain: Strain; name: string };

/** Capitalizes the first letter. */
const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Every item, in a fixed order (cleaning and menus follow it). */
export const ITEMS: readonly Item[] = STRAINS.flatMap((strain) =>
  WEED_DOSES.map((dose): Item => {
    const id: ItemId = `${dose}-${strain}`;
    const name = isNamedStrain(strain)
      ? NAMED_STRAINS[strain].name
      : cap(strain);
    return { id, dose, strain, name: `${name} ${dose}` };
  }),
);

/** Item lookup by id. */
const BY_ID = new Map<string, Item>(ITEMS.map((i) => [i.id, i]));
/** The item for an id, or null when unknown. */
export const itemOf = (id: string): Item | null => BY_ID.get(id) ?? null;
/** Whether a value (from a save or the network) is a known item id. */
export const isItemId = (x: unknown): x is ItemId =>
  typeof x === "string" && BY_ID.has(x);

/** Counts per item; items she has none of are absent. */
export type Inventory = Partial<Record<ItemId, number>>;

/** The most of one item, and of everything, the pouch holds. */
export const MAX_PER_ITEM = 10;
export const MAX_TOTAL = 30;

/** How many items the pouch holds in all. */
export const totalOf = (inv: Readonly<Inventory>): number =>
  ITEMS.reduce((sum, i) => sum + (inv[i.id] ?? 0), 0);

/** Validates and salvages a pouch from localStorage or network JSON: known
 * items only, whole positive counts, both caps. Idempotent (the server
 * rejects an upload that cleaning would change). */
export function cleanInventory(raw: unknown): Inventory {
  const out: Inventory = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return out;
  const stored = new Map<string, unknown>(Object.entries(raw));
  let room = MAX_TOTAL;
  for (const { id } of ITEMS) {
    const n = stored.get(id);
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1) continue;
    const keep = Math.min(n, MAX_PER_ITEM, room);
    if (keep < 1) continue;
    out[id] = keep;
    room -= keep;
  }
  return out;
}

/** The pouch with `n` more of `id`, or null when that would pass a cap. */
export function addItem(
  inv: Readonly<Inventory>,
  id: ItemId,
  n = 1,
): Inventory | null {
  const have = inv[id] ?? 0;
  if (n < 1 || have + n > MAX_PER_ITEM || totalOf(inv) + n > MAX_TOTAL)
    return null;
  return { ...inv, [id]: have + n };
}

/** The pouch with one `id` taken out, or null when there is none. */
export function removeItem(
  inv: Readonly<Inventory>,
  id: ItemId,
): Inventory | null {
  const have = inv[id] ?? 0;
  if (have < 1) return null;
  const { [id]: _taken, ...rest } = inv;
  return have > 1 ? { ...rest, [id]: have - 1 } : rest;
}

/** The catalog stays collected after all the purchased items are used. */
export type StrainCollection = NamedStrain[];

/** Salvages unique known entries in catalog order, including older saves. */
export function cleanStrainCollection(raw: unknown): StrainCollection {
  if (!Array.isArray(raw)) return [];
  return NAMED_STRAIN_IDS.filter((id) => raw.includes(id));
}

/** Two snapshots of the same player's discoveries keep every known strain. */
export function mergeStrainCollections(
  base: StrainCollection,
  incoming: Readonly<StrainCollection>,
): StrainCollection {
  if (incoming.every((id) => base.includes(id))) return base;
  return cleanStrainCollection([...base, ...incoming]);
}

/** Records the named variety of a successfully bought item once, regardless
 * of method. Generic items don't count toward the collection. */
export function discoverStrain(
  collection: Readonly<StrainCollection>,
  id: ItemId,
): StrainCollection {
  const strain = itemOf(id)?.strain;
  return cleanStrainCollection([...collection, strain]);
}

/** Whether the pouch can be shown: 18+, with a carried item or discovery. */
export const usable = (
  tier: ContentTier,
  inv: Readonly<Inventory>,
  collection: Readonly<StrainCollection> = [],
): boolean =>
  allows(tier, "drugs") && (totalOf(inv) > 0 || collection.length > 0);

/** The three places that sell weed: the gas-station counter, the dispensary and the street dealer. */
export type Shop = "gas" | "dispensary" | "street";

/** Coins per method at the gas station, the dispensary and the street. */
const GAS_PRICE: Record<WeedDose, number> = { joint: 5, edible: 5, vape: 8 };
const SHOP_PRICE: Record<WeedDose, number> = {
  joint: 10,
  edible: 12,
  vape: 15,
};
// the street sits between the two (plain hemp is the counter's)
const STREET_PRICE: Record<WeedDose, number> = {
  joint: 7,
  edible: 8,
  vape: 11,
};

/** What each shop sells, in coins (a snack is 3). Hemp is the weak, cheap
 * kind; the dispensary sells every other strain at a higher price. */
export const MENUS: Record<Shop, readonly { id: ItemId; price: number }[]> = {
  gas: ITEMS.filter((i) => i.strain === "hemp").map((i) => ({
    id: i.id,
    price: GAS_PRICE[i.dose],
  })),
  dispensary: ITEMS.filter((i) => i.strain !== "hemp").map((i) => ({
    id: i.id,
    price: SHOP_PRICE[i.dose],
  })),
  // everything she may carry; what she has today is `dealerStock`
  street: ITEMS.filter((i) => i.strain !== "hemp").map((i) => ({
    id: i.id,
    price: STREET_PRICE[i.dose],
  })),
};

/** The street dealer's stock on `day`: four items, a different four each day
 * (a window of the street menu that slides by four, so every item turns up
 * during each complete rotation). */
export function dealerStock(day: number): { id: ItemId; price: number }[] {
  const menu = MENUS.street;
  const start = (((day * 4) % menu.length) + menu.length) % menu.length;
  return [0, 1, 2, 3].flatMap((k) => {
    const entry = menu[(start + k) % menu.length];
    return entry ? [entry] : [];
  });
}

/** What `shop` sells on `day`: the street's changes daily (no day, no stock),
 * the others' menus are fixed. */
export const menuFor = (
  shop: Shop,
  day?: number,
): readonly { id: ItemId; price: number }[] =>
  shop === "street" ? (day === undefined ? [] : dealerStock(day)) : MENUS[shop];

/** The wallet and pouch after buying `id` at `shop` (on `day`, for the street),
 * or null when it isn't on the menu, is too dear, or the pouch is full. */
export function buyItem(
  shop: Shop,
  coins: number,
  inv: Readonly<Inventory>,
  id: ItemId,
  day?: number,
): { coins: number; inventory: Inventory } | null {
  const entry = menuFor(shop, day).find((m) => m.id === id);
  if (!entry) return null;
  const left = spend(coins, entry.price);
  const inventory = addItem(inv, id);
  return left === null || inventory === null
    ? null
    : { coins: left, inventory };
}

/** The friend gives only generic (unnamed) varieties from the dispensary menu. */
const GIFT_MENU = MENUS.dispensary.filter(
  (entry) => !isNamedStrain(itemOf(entry.id)?.strain),
);

/** The friend's item on `day` (a day count: challenges.ts `dayOf`): one of the
 * dispensary's generic varieties, rotating so every day differs from the last. */
export function giftFor(day: number): ItemId {
  const menu = GIFT_MENU;
  const pick = menu[((day % menu.length) + menu.length) % menu.length];
  return pick ? pick.id : "joint-hybrid";
}

/** The friend's gift for `today`, once a day: the new pouch and day, or null
 * when she already got today's (or the clock ran backwards) or the pouch is
 * full (the day isn't used up). */
export function claimGift(
  inv: Readonly<Inventory>,
  giftDay: number,
  today: number,
): { inventory: Inventory; giftDay: number; item: ItemId } | null {
  if (giftDay >= today) return null;
  const item = giftFor(today);
  const inventory = addItem(inv, item);
  return inventory === null ? null : { inventory, giftDay: today, item };
}

/** A saved gift day: a non-negative whole day count, else 0 (never claimed). */
export const cleanGiftDay = (raw: unknown): number =>
  typeof raw === "number" && Number.isInteger(raw) && raw >= 0 ? raw : 0;
