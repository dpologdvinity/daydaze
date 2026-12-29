// Which jewelry models a doll loads, and how each part of them is colored.
// Every piece is one model per side (art/doll/blender/jewelry.py), and each
// model's parts are named by role: metal, stone, pearl, velvet, dial, dark,
// lace, fabric. Hair pieces are built on the hairstyle instead (hairPieces.ts).
// The slot's metal and stone pick their colors, and the roles fall into four
// buckets (shine, gem, pearl, matte) that WornJewelry merges into one mesh
// each, so a doll's whole set costs at most four draw calls. Pure data and
// helpers (no three.js scene), tested without a browser.
import { isColor } from "../../../game/core/color.ts";
import {
  JEWELRY_SLOTS,
  type Jewelry,
  type JewelryPiece,
  type JewelrySlot,
  type Metal,
  type Stone,
  type Worn,
} from "../../../game/avatar/jewelry.ts";

/** The merged meshes: polished metal, faceted stones, pearls' soft luster,
 * and the matte parts (velvet ribbon, watch dials, straps and screens). */
export type JewelryBucket = "shine" | "gem" | "pearl" | "matte";

/** Metal colors (sRGB), as polished metal shows them. */
export const METAL_COLORS: Record<Metal, string> = {
  silver: "#e6e8ee",
  gold: "#f4c35e",
  "rose-gold": "#efae94",
  black: "#3b3a40",
};

/** The color of a fabric hair piece (bow, scrunchie) when no stone color is picked. */
export const FABRIC_NONE = "#1b1a1f";

/** Stone colors (sRGB); "none" is never drawn as a stone (see partTint). */
export const STONE_COLORS: Record<Stone, string> = {
  none: "#ffffff",
  diamond: "#f4f9ff",
  pearl: "#f3ece2",
  opal: "#dcebf7",
  ruby: "#b3132f",
  emerald: "#118a50",
  sapphire: "#1f3fa8",
  onyx: "#121216",
  turquoise: "#38bdb6",
};

// Map copies so a lookup with an arbitrary string never reads a prototype key.
const METAL_COLOR_MAP = new Map<string, string>(Object.entries(METAL_COLORS));
const STONE_COLOR_MAP = new Map<string, string>(Object.entries(STONE_COLORS));

/** A metal's sRGB color: a custom RGB color as-is, else its preset hex. */
export function metalColor(metal: string): string {
  return isColor(metal)
    ? metal
    : (METAL_COLOR_MAP.get(metal) ?? METAL_COLORS.silver);
}

/** A stone's sRGB color: a custom RGB color as-is, else its preset hex. */
export function stoneColor(stone: string): string {
  return isColor(stone)
    ? stone
    : (STONE_COLOR_MAP.get(stone) ?? STONE_COLORS.none);
}

/** Parts (by role) whose color never changes whatever metal or stone is chosen. */
const FIXED: Record<string, { bucket: JewelryBucket; color: string }> = {
  pearl: { bucket: "pearl", color: "#f2ebe0" },
  velvet: { bucket: "matte", color: "#1d1218" },
  dial: { bucket: "matte", color: "#f4f1e8" },
  dark: { bucket: "matte", color: "#151519" },
  lace: { bucket: "matte", color: "#ffffff" },
};

/** One worn piece: its slot, model and finish. */
export type WornFile = {
  slot: JewelrySlot;
  piece: JewelryPiece;
  /** The fitted model's URL (`jewelryUrl`). */
  url: string;
  /** A metal preset id or a "#rrggbb" color. */
  metal: string;
  /** A stone preset id or a "#rrggbb" color ("none" for no stone). */
  stone: string;
};

/** A slot's side on the doll ("l" is her left), or null for the neck. */
function sideOf(slot: JewelrySlot): "l" | "r" | null {
  if (slot.endsWith("L")) return "l";
  if (slot.endsWith("R")) return "r";
  return null;
}

/** Pieces with a source-density `-hi` twin, worn only in Realistic quality. */
const HIGH_DETAIL_JEWELRY: ReadonlySet<JewelryPiece> = new Set([
  "diamond-ring-01",
  "diamond-ring-and-wedding-band",
  "pearl-necklace",
]);

/** The model of a piece worn in a slot, for a doll's model suffix ("" or
 * "-m"): jewelry-<piece>[-<side>][-m][-hi].glb (`-hi` for the few pieces with a
 * dense twin when `realistic`). */
export function jewelryUrl(
  piece: JewelryPiece,
  slot: JewelrySlot,
  suffix: string,
  realistic = false,
): string {
  const side = sideOf(slot);
  const detail = realistic && HIGH_DETAIL_JEWELRY.has(piece) ? "-hi" : "";
  return `/models/doll/jewelry-${piece}${side ? `-${side}` : ""}${suffix}${detail}.glb`;
}

/** The kinds worn in the hair: built on each hairstyle (hairPieces.ts), not
 * loaded as fitted models. */
export const HAIR_KINDS: ReadonlySet<string> = new Set([
  "crown",
  "hairBack",
  "hairSide",
]);

/** Every worn piece with a fitted model, in slot order (hair pieces are not included; see `hairWorn`). */
export function jewelryFiles(
  j: Jewelry,
  suffix: string,
  realistic = false,
): WornFile[] {
  return JEWELRY_SLOTS.flatMap(({ id, kind }) => {
    const worn = j[id];
    return worn && !HAIR_KINDS.has(kind)
      ? [
          {
            slot: id,
            ...worn,
            url: jewelryUrl(worn.piece, id, suffix, realistic),
          },
        ]
      : [];
  });
}

/** Every worn hair piece, in slot order. */
export function hairWorn(j: Jewelry): (Worn & { slot: JewelrySlot })[] {
  return JEWELRY_SLOTS.flatMap(({ id, kind }) => {
    const worn = j[id];
    return worn && HAIR_KINDS.has(kind) ? [{ slot: id, ...worn }] : [];
  });
}

/**
 * The bucket and color of a model part by its material's role, or null for a
 * part this client doesn't know (skipped, never shown in a stray color). A
 * stone part with no stone chosen is plain metal, like a bead.
 */
export function partTint(
  role: string,
  metal: string,
  stone: string,
): { bucket: JewelryBucket; color: string } | null {
  if (role === "metal" || (role === "stone" && stone === "none"))
    return { bucket: "shine", color: metalColor(metal) };
  // bows, scrunchies and clips in the chosen color (black with none)
  if (role === "fabric")
    return {
      bucket: "matte",
      color: stone === "none" ? FABRIC_NONE : stoneColor(stone),
    };
  if (role === "stone")
    return {
      bucket: stone === "pearl" ? "pearl" : "gem",
      color: stoneColor(stone),
    };
  return Object.hasOwn(FIXED, role) ? (FIXED[role] ?? null) : null;
}
