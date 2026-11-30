// Which jewelry models a doll loads, and how each part of them is colored.
// Every piece is one model per side (art/doll/blender/jewelry.py), and each
// model's parts are named by role: metal, stone, pearl, velvet, dial, dark.
// The slot's metal and stone pick their colors, and the roles fall into four
// buckets (shine, gem, pearl, matte) that WornJewelry merges into one mesh
// each, so a doll's whole set costs at most four draw calls.
import {
  JEWELRY_SLOTS,
  type Jewelry,
  type JewelryPiece,
  type JewelrySlot,
  type Metal,
  type Stone,
} from "../../../game/jewelry.ts";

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

/** Parts whose color never changes. */
const FIXED: Record<string, { bucket: JewelryBucket; color: string }> = {
  pearl: { bucket: "pearl", color: "#f2ebe0" },
  velvet: { bucket: "matte", color: "#1d1218" },
  dial: { bucket: "matte", color: "#f4f1e8" },
  dark: { bucket: "matte", color: "#151519" },
};

/** One worn piece: its slot, model and finish. */
export type WornFile = {
  slot: JewelrySlot;
  piece: JewelryPiece;
  url: string;
  metal: Metal;
  stone: Stone;
};

/** A slot's side on the doll ("l" is her left), or null for the neck. */
function sideOf(slot: JewelrySlot): "l" | "r" | null {
  if (slot.endsWith("L")) return "l";
  if (slot.endsWith("R")) return "r";
  return null;
}

/** The model of a piece worn in a slot, for a doll's model suffix ("" or
 * "-m"): jewelry-<piece>[-<side>][-m].glb. */
export function jewelryUrl(
  piece: JewelryPiece,
  slot: JewelrySlot,
  suffix: string,
): string {
  const side = sideOf(slot);
  return `/models/doll/jewelry-${piece}${side ? `-${side}` : ""}${suffix}.glb`;
}

/** Every worn piece, in slot order. */
export function jewelryFiles(j: Jewelry, suffix: string): WornFile[] {
  return JEWELRY_SLOTS.flatMap(({ id }) => {
    const worn = j[id];
    return worn
      ? [{ slot: id, ...worn, url: jewelryUrl(worn.piece, id, suffix) }]
      : [];
  });
}

/**
 * The bucket and color of a model part by its material's role, or null for a
 * part this client doesn't know (skipped, never shown in a stray color). A
 * stone part with no stone chosen is plain metal, like a bead.
 */
export function partTint(
  role: string,
  metal: Metal,
  stone: Stone,
): { bucket: JewelryBucket; color: string } | null {
  if (role === "metal" || (role === "stone" && stone === "none"))
    return { bucket: "shine", color: METAL_COLORS[metal] };
  if (role === "stone")
    return {
      bucket: stone === "pearl" ? "pearl" : "gem",
      color: STONE_COLORS[stone],
    };
  return Object.hasOwn(FIXED, role) ? (FIXED[role] ?? null) : null;
}
