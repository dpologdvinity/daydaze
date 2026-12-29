// The clothing and beauty shops: the item catalog (each item an option id from
// look.ts), Thrift Temple's daily find, buying into the wardrobe, and taking
// unowned items off a look. Shop items are locked until owned; every other
// catalog option is free.

import {
  DEFAULT_LOOK,
  isColor,
  EYESHADOWS,
  HAIR_COLORS,
  HAIR_STYLES,
  encodePiercings,
  LIPS,
  OUTFIT_COLORS,
  OUTFITS,
  PIERCING_SPOTS,
  PIERCING_STYLES,
  piercingsOf,
  type Look,
  type PiercingSpot,
  isShoe,
  SHOES,
} from "../avatar/look.ts";
import {
  encodeJewelry,
  JEWELRY,
  JEWELRY_SLOTS,
  jewelryOf,
  METALS,
  STONES,
  type Jewelry,
  type JewelryPiece,
  type Metal,
  type Stone,
} from "../avatar/jewelry.ts";
import { spend } from "./wallet.ts";
import {
  COURIER_OUTFIT,
  GARMENTS,
  garmentAvailable,
  wearOf,
  type Garment,
} from "../avatar/wardrobe.ts";

/** A store that sells look items. */
export type ShopId =
  "boutique" | "beauty" | "salon" | "piercing" | "thrift" | "shoes";

/** Each store's display name. */
export const SHOP_NAMES: Record<ShopId, string> = {
  boutique: "Glitterbox",
  beauty: "Gloss & Glow",
  salon: "Curl & Chrome",
  piercing: "Ink & Needle",
  thrift: "Thrift Temple",
  shoes: "Platform Palace",
};

/** A store's display name. */
export function shopName(store: ShopId): string {
  return SHOP_NAMES[store];
}

/** A Look slot a shop item fills; its id is the catalog option in that slot. */
export type ShopSlot =
  | "outfit"
  | "outfitColor"
  | "hairStyle"
  | "hairColor"
  | "lips"
  | "shadow"
  | "piercing"
  | "shoes"
  | "jewelryPiece"
  | "jewelryMetal"
  | "jewelryStone";

/**
 * An item for sale: its look option id, the slot it fills, the store and the
 * price in coins.
 */
export type ShopItem = {
  /** The catalog option id; also the wardrobe entry once bought. */
  id: string;
  slot: ShopSlot;
  store: ShopId;
  price: number;
};

/** What the jewelry case sells: a part of a piece of jewelry. */
type JewelryPart = "piece" | "metal" | "stone";

/** A jewelry part's wardrobe id, prefixed so it never meets another catalog's. */
export function jewelId(part: JewelryPart, id: string): string {
  return `${part}-${id}`;
}

// Silver and black steel, the plain stones and every other piece are free in
// the closet; these are the precious ones, priced in coins.
/** Coin price of each precious metal. */
const PRECIOUS_METALS: Partial<Record<Metal, number>> = {
  gold: 45,
  "rose-gold": 45,
};
/** Coin price of each precious stone. */
const PRECIOUS_STONES: Partial<Record<Stone, number>> = {
  diamond: 75,
  emerald: 60,
  ruby: 60,
  sapphire: 60,
  opal: 45,
};
// the watches, the tennis (diamond line) pieces and the statement pieces
/** Coin price of each fine piece. */
const FINE_PIECES: Partial<Record<JewelryPiece, number>> = {
  "watch-classic": 50,
  "watch-dress": 80,
  "watch-sport": 50,
  "watch-digital": 35,
  smartwatch: 60,
  "hoop-huge": 40,
  chandelier: 55,
  "tennis-choker": 90,
  "tennis-bracelet": 90,
  "tennis-anklet": 70,
  eternity: 85,
  cocktail: 70,
  layered: 60,
  cuban: 65,
};

/** The jewelry case's items for one part, from an id-to-price table. */
function jewelryItems(
  part: JewelryPart,
  prices: Partial<Record<string, number>>,
): ShopItem[] {
  const slot = {
    piece: "jewelryPiece",
    metal: "jewelryMetal",
    stone: "jewelryStone",
  } as const;
  return Object.entries(prices).flatMap(([id, price]) =>
    price === undefined
      ? []
      : [
          {
            id: jewelId(part, id),
            slot: slot[part],
            store: "piercing" as const,
            price,
          },
        ],
  );
}

// The full catalog, at regular prices. Original names only. Each id is a catalog option in look.ts (the jewelry
// ones, jewelId of a jewelry.ts option).
export const SHOP_ITEMS: readonly ShopItem[] = [
  // Platform Palace: shoes (sneakers are everyone's)
  { id: "platforms", slot: "shoes", store: "shoes", price: 40 },
  { id: "boots", slot: "shoes", store: "shoes", price: 55 },
  ...SHOES.filter(
    ({ id }) => id !== "sneakers" && id !== "platforms" && id !== "boots",
  ).map(({ id }): ShopItem => ({
    id,
    slot: "shoes",
    store: "shoes",
    price: 45,
  })),
  // Glitterbox: outfits and glam wear
  { id: "tracksuit-y2k", slot: "outfit", store: "boutique", price: 60 },
  { id: "baby-tee-mini", slot: "outfit", store: "boutique", price: 45 },
  { id: "sequin-slip", slot: "outfit", store: "boutique", price: 120 },
  { id: "glam-faux-fur", slot: "outfit", store: "boutique", price: 150 },
  { id: "corset-maxi", slot: "outfit", store: "boutique", price: 90 },
  { id: "cargo-crop", slot: "outfit", store: "boutique", price: 55 },
  { id: "sundress", slot: "outfit", store: "boutique", price: 50 },
  { id: "hoodie-bikers", slot: "outfit", store: "boutique", price: 65 },
  // Gloss & Glow: lip and eye testers
  { id: "lips-chrome-berry", slot: "lips", store: "beauty", price: 20 },
  {
    id: "lips-blue-raspberry-gloss",
    slot: "lips",
    store: "beauty",
    price: 25,
  },
  { id: "#ffd1f0", slot: "shadow", store: "beauty", price: 15 },
  { id: "#2e7dff", slot: "shadow", store: "beauty", price: 15 },
  // Curl & Chrome: paid styles and color
  { id: "sleek-bob", slot: "hairStyle", store: "salon", price: 80 },
  { id: "curl-cloud", slot: "hairStyle", store: "salon", price: 90 },
  { id: "#7ee8a2", slot: "hairColor", store: "salon", price: 30 },
  { id: "#c0c0c8", slot: "hairColor", store: "salon", price: 35 },
  { id: "#ff8a3d", slot: "hairColor", store: "salon", price: 35 },
  { id: "#3a6bff", slot: "hairColor", store: "salon", price: 35 },
  { id: "#ffb3d9", slot: "hairColor", store: "salon", price: 35 },
  // Ink & Needle: fine jewelry for any piercing spot
  { id: "rose-gold-stud", slot: "piercing", store: "piercing", price: 25 },
  { id: "rose-gold-ring", slot: "piercing", store: "piercing", price: 30 },
  { id: "diamond-stud", slot: "piercing", store: "piercing", price: 45 },
  { id: "opal-stud", slot: "piercing", store: "piercing", price: 40 },
  // Ink & Needle's glass case: precious metals, stones and statement pieces
  ...jewelryItems("metal", PRECIOUS_METALS),
  ...jewelryItems("stone", PRECIOUS_STONES),
  ...jewelryItems("piece", FINE_PIECES),
  // Thrift Temple: vintage dyes for any outfit
  { id: "#c9a227", slot: "outfitColor", store: "thrift", price: 15 },
  { id: "#6b7a2a", slot: "outfitColor", store: "thrift", price: 15 },
  { id: "#b5502a", slot: "outfitColor", store: "thrift", price: 15 },
  { id: "#3a5a8a", slot: "outfitColor", store: "thrift", price: 15 },
  { id: "#f2e6c8", slot: "outfitColor", store: "thrift", price: 20 },
  { id: "#6a1a2a", slot: "outfitColor", store: "thrift", price: 20 },
];

/** Thrift Temple's find of the day: one boutique outfit at half price,
 * a different one each day (`day` from challenges.ts `dayOf`). */
export function thriftFind(day: number): ShopItem {
  const rack = itemsIn("boutique").filter((i) => i.slot === "outfit");
  const pick = rack[(((day * 7) % rack.length) + rack.length) % rack.length];
  if (!pick) throw new Error("the boutique sells no outfits");
  return { ...pick, store: "thrift", price: Math.round(pick.price / 2) };
}

/** Every item a store sells on `day`, in catalog order; the thrift shop
 * adds its find of the day first. */
export function itemsIn(store: ShopId, day = 0): ShopItem[] {
  const stock = SHOP_ITEMS.filter((item) => item.store === store);
  return store === "thrift" ? [thriftFind(day), ...stock] : stock;
}

/** The catalog each slot's item ids come from, to look up labels. */
const CATALOGUES: Record<ShopSlot, readonly { id: string; label: string }[]> = {
  outfit: OUTFITS,
  outfitColor: OUTFIT_COLORS,
  hairStyle: HAIR_STYLES,
  hairColor: HAIR_COLORS,
  lips: LIPS,
  shadow: EYESHADOWS,
  piercing: PIERCING_STYLES,
  shoes: SHOES,
  jewelryPiece: JEWELRY.map((o) => ({ ...o, id: jewelId("piece", o.id) })),
  jewelryMetal: METALS.map((o) => ({ ...o, id: jewelId("metal", o.id) })),
  jewelryStone: STONES.map((o) => ({ ...o, id: jewelId("stone", o.id) })),
};

/** An item's name on the shelf, from its catalog. */
export function itemLabel(item: ShopItem): string {
  return CATALOGUES[item.slot].find((o) => o.id === item.id)?.label ?? item.id;
}

/** The look with the item put on, when it's a real option for its slot.
 * Jewelry parts are worn through the jewelry counter, so they change nothing here. */
export function wearItem(look: Look, item: ShopItem): Look {
  switch (item.slot) {
    case "outfit": {
      const o = OUTFITS.find((x) => x.id === item.id);
      if (!o) return look;
      // the whole outfit goes on: mixed garments come off
      const { wear: _mixed, ...rest } = look;
      return { ...rest, outfit: o.id };
    }
    case "outfitColor": {
      const o = OUTFIT_COLORS.find((x) => x.id === item.id);
      return o ? { ...look, outfitColor: o.id } : look;
    }
    case "hairStyle": {
      const o = HAIR_STYLES.find((x) => x.id === item.id);
      return o ? { ...look, hairStyle: o.id } : look;
    }
    case "hairColor": {
      const o = HAIR_COLORS.find((x) => x.id === item.id);
      return o ? { ...look, hairColor: o.id } : look;
    }
    case "lips": {
      const o = LIPS.find((x) => x.id === item.id);
      return o ? { ...look, lips: o.id } : look;
    }
    case "shadow": {
      const o = EYESHADOWS.find((x) => x.id === item.id);
      return o ? { ...look, shadow: o.id } : look;
    }
    case "piercing":
      // a shop piercing is worn at the nose; the closet places it elsewhere
      return pierce(look, "nose", item.id);
    case "shoes":
      return isShoe(item.id) ? { ...look, shoes: item.id } : look;
    // a part of a piece is worn through the jewelry counter, not on its own
    case "jewelryPiece":
    case "jewelryMetal":
    case "jewelryStone":
      return look;
  }
}

/** The look with `style` put in at `spot`, when it's a real style. */
export function pierce(look: Look, spot: PiercingSpot, style: string): Look {
  const o = PIERCING_STYLES.find((x) => x.id === style);
  if (!o) return look;
  return {
    ...look,
    piercings: encodePiercings({ ...piercingsOf(look), [spot]: o.id }),
  };
}

/** The catalog item with this id, at its regular store and price. */
export function shopItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((item) => item.id === id);
}

/** The coins and owned items a purchase works on. */
export type Wallet = { coins: number; wardrobe: readonly string[] };

/**
 * A purchase's new wallet, or why it failed: unknown item, already owned, or
 * not enough coins.
 */
export type PurchaseResult =
  | { ok: true; state: Wallet }
  | { ok: false; reason: "unknown" | "owned" | "broke" };

/** Charges once and adds the item to the wardrobe; owning it again is
 * refused. From `store` on `day`, the price is that store's that day. */
export function buyItem(
  state: Wallet,
  id: string,
  store?: ShopId,
  day = 0,
): PurchaseResult {
  const item = store
    ? itemsIn(store, day).find((i) => i.id === id)
    : shopItem(id);
  if (!item) return { ok: false, reason: "unknown" };
  if (state.wardrobe.includes(id)) return { ok: false, reason: "owned" };
  const coins = spend(state.coins, item.price);
  if (coins === null) return { ok: false, reason: "broke" };
  return { ok: true, state: { coins, wardrobe: [...state.wardrobe, id] } };
}

/** Dev-only override set by `unlockAllShoes`. */
let anyShoe = false;

/** Dev builds only (client/main.tsx): counts every shoe as owned, so any pair
 * can be tried on without Platform Palace. Real players buy their shoes. */
export function unlockAllShoes(on: boolean): void {
  anyShoe = on;
}

/** Shop items the wardrobe does not own; free catalog options are never locked. */
function locked(id: string, wardrobe: readonly string[]): boolean {
  // Character colors are freely selectable; the wardrobe gates items.
  if (isColor(id)) return false;
  if (anyShoe && isShoe(id)) return false;
  return (
    (id === COURIER_OUTFIT || shopItem(id) !== undefined) &&
    !wardrobe.includes(id)
  );
}

/** Unowned items fall back to defaults; character colors remain available. */
export function unlockedLook(look: Look, wardrobe: readonly string[]): Look {
  // unowned shoes come off, back to the outfit's own; so does wear with an
  // unowned garment in it, back to the outfit's garments
  const { shoes, wear, ...rest } = look;
  const keep = shoes !== undefined && !locked(shoes, wardrobe);
  const owned = new Set(wearableGarments(wardrobe).map((g) => g.id));
  const keepWear =
    wear !== undefined &&
    Object.values(wearOf(look)).every((worn) => owned.has(worn.id));
  return {
    ...rest,
    ...(keep ? { shoes } : {}),
    ...(keepWear ? { wear } : {}),
    outfit: locked(look.outfit, wardrobe) ? DEFAULT_LOOK.outfit : look.outfit,
    outfitColor: locked(look.outfitColor, wardrobe)
      ? DEFAULT_LOOK.outfitColor
      : look.outfitColor,
    hairStyle: locked(look.hairStyle, wardrobe)
      ? DEFAULT_LOOK.hairStyle
      : look.hairStyle,
    hairColor: locked(look.hairColor, wardrobe)
      ? DEFAULT_LOOK.hairColor
      : look.hairColor,
    lips: look.lips,
    shadow: locked(look.shadow, wardrobe) ? DEFAULT_LOOK.shadow : look.shadow,
    ...(look.piercings === undefined
      ? {}
      : { piercings: unlockedPiercings(look, wardrobe) }),
    ...(look.jewelry === undefined
      ? {}
      : { jewelry: unlockedJewelry(look, wardrobe) }),
  };
}

/** Whether the wardrobe owns a jewelry part (free ones and custom RGB colors are always owned). */
export function ownsJewel(
  part: JewelryPart,
  id: string,
  wardrobe: readonly string[],
): boolean {
  if (isColor(id)) return true;
  return !locked(jewelId(part, id), wardrobe);
}

/**
 * Whether a piece can wear a stone choice: a fabric hair piece takes it as a
 * free color; anything else needs the stone owned.
 */
export function ownsFinish(
  piece: string,
  stone: string,
  wardrobe: readonly string[],
): boolean {
  return (
    JEWELRY.find((p) => p.id === piece)?.stone === "color" ||
    ownsJewel("stone", stone, wardrobe)
  );
}

/**
 * The look's jewelry with what the wardrobe lacks taken off: an unowned piece
 * comes off, an unowned metal falls back to silver and an unowned stone to
 * none (a fabric piece's color stays: see ownsFinish).
 */
function unlockedJewelry(look: Look, wardrobe: readonly string[]): string {
  const j = jewelryOf(look);
  const out: Jewelry = { ...j };
  for (const { id } of JEWELRY_SLOTS) {
    const worn = j[id];
    if (!worn) continue;
    out[id] = !ownsJewel("piece", worn.piece, wardrobe)
      ? null
      : {
          ...worn,
          metal: ownsJewel("metal", worn.metal, wardrobe)
            ? worn.metal
            : "silver",
          stone: ownsFinish(worn.piece, worn.stone, wardrobe)
            ? worn.stone
            : "none",
        };
  }
  return encodeJewelry(out);
}

/**
 * The metal and stone a newly picked piece starts in: the ones already worn
 * (or gold and a diamond, the closet's starting finish) when the wardrobe owns
 * them, else silver and no stone. A piece without a stone takes none, and so
 * does a fabric one (`"color"`: it starts near-black).
 */
export function startFinish(
  wardrobe: readonly string[],
  worn: { metal: string; stone: string } | null,
  takesStone: boolean | "color",
): { metal: string; stone: string } {
  const metalId = worn?.metal ?? "gold";
  const stoneId = worn && worn.stone !== "none" ? worn.stone : "diamond";
  const metal = isColor(metalId)
    ? metalId
    : (METALS.find(
        (m) => m.id === metalId && ownsJewel("metal", m.id, wardrobe),
      )?.id ?? "silver");
  const stone = isColor(stoneId)
    ? stoneId
    : (STONES.find(
        (s) => s.id === stoneId && ownsJewel("stone", s.id, wardrobe),
      )?.id ?? "none");
  return {
    metal,
    stone: takesStone === true ? stone : "none",
  };
}

/** The look's piercings with any unowned jewelry taken out. */
function unlockedPiercings(look: Look, wardrobe: readonly string[]): string {
  const p = piercingsOf(look);
  const out = { ...p };
  for (const spot of PIERCING_SPOTS)
    if (locked(p[spot.id], wardrobe)) out[spot.id] = "none";
  return encodePiercings(out);
}

/** The catalog options the wardrobe can wear: free ones plus owned shop items. */
export function wearable<T extends { id: string }>(
  options: readonly T[],
  wardrobe: readonly string[],
): T[] {
  return options.filter((option) => !locked(option.id, wardrobe));
}

/** Whether the wardrobe owns the outfit (free ones are always owned). */
export function ownsOutfit(id: string, wardrobe: readonly string[]): boolean {
  return !locked(id, wardrobe);
}

/** An outfit's price in coins from the boutique, or null if it is free. */
export function outfitPrice(id: string): number | null {
  const item = shopItem(id);
  return item && item.slot === "outfit" ? item.price : null;
}

/** The shop item whose purchase unlocks this outfit, if any. */
export function outfitShopItem(id: string): ShopItem | undefined {
  const item = shopItem(id);
  return item && item.slot === "outfit" ? item : undefined;
}

/** Whether the wardrobe owns the garment (free ones are always owned). */
export function ownsGarment(g: Garment, wardrobe: readonly string[]): boolean {
  return garmentAvailable(g) && (g.from === null || !locked(g.from, wardrobe));
}

/** A garment's price in coins from its shop outfit, or null if it is free. */
export function garmentPrice(g: Garment): number | null {
  if (!g.from) return null;
  return shopItem(g.from)?.price ?? null;
}

/** The shop item whose purchase unlocks this garment, if any. */
export function garmentShopItem(g: Garment): ShopItem | undefined {
  if (!g.from) return undefined;
  return shopItem(g.from);
}

/** The garments a wardrobe may wear: free ones, and those split from an
 * outfit that is free or owned. */
export function wearableGarments(wardrobe: readonly string[]): Garment[] {
  return GARMENTS.filter((g) => ownsGarment(g, wardrobe));
}

/** Known, unique shop ids only; anything else is dropped. */
export function cleanWardrobe(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  for (const id of value) {
    if (typeof id === "string" && (id === COURIER_OUTFIT || shopItem(id)))
      ids.add(id);
  }
  return [...ids];
}
