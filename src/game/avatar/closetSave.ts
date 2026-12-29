// Saved closet records and validation, used when loading the game. The style
// catalog and filtering live in the lazily loaded closet UI module.
import {
  validateLook,
  validateSwim,
  type Look,
  type SwimLook,
  BINDIS,
  BLUSHES,
  EYESHADOWS,
  GLASSES,
  HEARING_AIDS,
  HIGHLIGHTERS,
  LIPS,
  PIERCING_STYLES,
  SHOES,
} from "./look.ts";
import { cleanBody, type BodyShape } from "./body.ts";
import { JEWELRY } from "./jewelry.ts";
import { decodeWear, garment } from "./wardrobe.ts";

/** Item categories supported by closet search, filters, and favorites. */
export type ClosetCategory =
  | "garment"
  | "shoe"
  | "piercing"
  | "lip"
  | "shadow"
  | "blush"
  | "highlight"
  | "glasses"
  | "bindi"
  | "hearing"
  | "jewelry";

/** The most saved outfits, the most saved characters, and the longest name (characters). */
export const MAX_OUTFITS = 12;
export const MAX_LOOKS = 12;
export const MAX_NAME = 24;

/** Clothing put away: a name and its wear code (wardrobe.ts). */
type SavedOutfit = { name: string; wear: string };

/** A snapshot of every customization, independent of clothing-only outfits. */
type SavedLook = {
  name: string;
  look: Look;
  body: BodyShape;
  swim: SwimLook;
};

/** What the player keeps in the closet between sessions. */
export type ClosetSave = {
  /** Item keys from `favoriteKey`: a bare garment id, or `category:id`. */
  favorites: string[];
  /** Clothing-only saves, at most `MAX_OUTFITS`. */
  outfits: SavedOutfit[];
  /** Full character snapshots, at most `MAX_LOOKS`; absent in older saves. */
  looks?: SavedLook[];
};

/** The empty closet; copy it (and its arrays) before changing anything. */
export const NO_CLOSET: ClosetSave = { favorites: [], outfits: [] };

/** Storage key for a favorite item. Garments stay unprefixed for save compatibility. */
export function favoriteKey(category: ClosetCategory, id: string): string {
  return category === "garment" ? id : `${category}:${id}`;
}

/** The catalog each non-garment category's favorites are validated against. */
const CATEGORY_ITEMS: Record<
  Exclude<ClosetCategory, "garment">,
  readonly { id: string; label: string; color?: string }[]
> = {
  shoe: SHOES,
  piercing: PIERCING_STYLES,
  lip: LIPS,
  shadow: EYESHADOWS,
  blush: BLUSHES,
  highlight: HIGHLIGHTERS,
  glasses: GLASSES,
  bindi: BINDIS,
  hearing: HEARING_AIDS,
  jewelry: JEWELRY,
};

/** Whether `cat` names a non-garment category. */
function isCategory(cat: string): cat is Exclude<ClosetCategory, "garment"> {
  // own keys only: "constructor" or "toString" from a tampered save is not a category
  return Object.hasOwn(CATEGORY_ITEMS, cat);
}

/** Whether a favorite key names a real item (so a tampered save cannot add junk). */
function isValidFavorite(key: string): boolean {
  if (garment(key)) return true;
  const idx = key.indexOf(":");
  if (idx <= 0) return false;
  const cat = key.slice(0, idx);
  const id = key.slice(idx + 1);
  if (cat === "garment" || !isCategory(cat)) return false;
  return CATEGORY_ITEMS[cat].some((item) => item.id === id);
}

/** The closet with an item's favorite flag flipped; unknown ids change nothing. */
export function toggleItemFavorite(
  closet: ClosetSave,
  category: ClosetCategory,
  id: string,
): ClosetSave {
  const key = favoriteKey(category, id);
  if (!isValidFavorite(key)) return closet;
  const favorites = closet.favorites.includes(key)
    ? closet.favorites.filter((f) => f !== key)
    : [...closet.favorites, key];
  return { ...closet, favorites };
}

/** The closet with a garment's favorite flag flipped; unknown ids change
 * nothing. */
export function toggleFavorite(closet: ClosetSave, id: string): ClosetSave {
  return toggleItemFavorite(closet, "garment", id);
}

/** Names are unique ignoring case. */
const sameName = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase();

/** A usable outfit name: 1 to MAX_NAME characters once trimmed. */
function cleanName(name: unknown): string | null {
  const trimmed = typeof name === "string" ? name.trim() : "";
  return trimmed.length > 0 && trimmed.length <= MAX_NAME ? trimmed : null;
}

/** The closet with `wear` put away as `name`. A repeated name (any case) is
 * replaced; at the cap a new name is refused, so nothing is lost silently. A
 * bad name or wear code changes nothing. */
export function saveOutfit(
  closet: ClosetSave,
  name: string,
  wear: string,
): ClosetSave {
  const clean = cleanName(name);
  if (!clean || !decodeWear(wear)) return closet;
  const exists = closet.outfits.some((o) => sameName(o.name, clean));
  if (!exists && closet.outfits.length >= MAX_OUTFITS) return closet;
  const outfit = { name: clean, wear };
  return {
    ...closet,
    outfits: exists
      ? closet.outfits.map((o) => (sameName(o.name, clean) ? outfit : o))
      : [...closet.outfits, outfit],
  };
}

/** The closet without the outfit named `name`. */
export function deleteOutfit(closet: ClosetSave, name: string): ClosetSave {
  return {
    ...closet,
    outfits: closet.outfits.filter((o) => !sameName(o.name, name)),
  };
}

/** Save a full character snapshot; reuse a name to replace it, including at capacity. */
export function saveLook(
  closet: ClosetSave,
  name: string,
  look: Look,
  body: BodyShape,
  swim: SwimLook,
): ClosetSave {
  const clean = cleanName(name);
  if (!clean) return closet;
  const looks = closet.looks ?? [];
  const exists = looks.some((entry) => sameName(entry.name, clean));
  if (!exists && looks.length >= MAX_LOOKS) return closet;
  const saved = {
    name: clean,
    look: { ...look },
    body: { ...body },
    swim: { ...swim },
  };
  return {
    ...closet,
    looks: exists
      ? looks.map((entry) => (sameName(entry.name, clean) ? saved : entry))
      : [...looks, saved],
  };
}

/** Remove a named character while preserving clothing-only outfits and favorites. */
export function deleteLook(closet: ClosetSave, name: string): ClosetSave {
  return {
    ...closet,
    looks: (closet.looks ?? []).filter((entry) => !sameName(entry.name, name)),
  };
}

/** The closet from storage: known favorites, valid outfits and character looks.
 * Invalid records are dropped independently. Saves from before the closet, or malformed, start empty. */
export function cleanCloset(value: unknown): ClosetSave {
  if (typeof value !== "object" || value === null) return { ...NO_CLOSET };
  const picks: unknown = Reflect.get(value, "favorites");
  const outs: unknown = Reflect.get(value, "outfits");
  const favorites = new Set<string>();
  for (const id of Array.isArray(picks) ? picks : []) {
    if (typeof id === "string" && isValidFavorite(id)) favorites.add(id);
  }
  let closet: ClosetSave = { favorites: [...favorites], outfits: [] };
  for (const o of Array.isArray(outs) ? outs : []) {
    if (typeof o !== "object" || o === null) continue;
    const name: unknown = Reflect.get(o, "name");
    const wear: unknown = Reflect.get(o, "wear");
    if (typeof name !== "string" || typeof wear !== "string") continue;
    const next = saveOutfit(closet, name, wear);
    // keep the first of a repeated name
    if (next.outfits.length > closet.outfits.length) closet = next;
  }
  const looks: unknown = Reflect.get(value, "looks");
  for (const entry of Array.isArray(looks) ? looks : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const name: unknown = Reflect.get(entry, "name");
    const look: unknown = Reflect.get(entry, "look");
    const swim: unknown = Reflect.get(entry, "swim");
    if (typeof name !== "string" || !validateLook(look) || !validateSwim(swim))
      continue;
    if (closet.looks?.some((saved) => sameName(saved.name, name.trim())))
      continue;
    closet = saveLook(
      closet,
      name,
      look,
      cleanBody(Reflect.get(entry, "body")),
      swim,
    );
  }
  return closet;
}
