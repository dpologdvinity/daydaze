// Catwalk fashion show themes, weekly rotation and outfit matching. Pure.
import { weekOf } from "./challenges.ts";
import {
  colorFamilyOf,
  GARMENT_STYLES,
  type ColorFamily,
  type Style,
} from "./closet.ts";
import type { GarmentId, Wear, Worn } from "./wardrobe.ts";

export type FashionTheme = {
  id: string;
  label: string;
  blurb: string;
  styles: readonly Style[];
  heroes: readonly GarmentId[];
  /** When set, a worn piece matches by its color family instead of styles. */
  colorFamily?: ColorFamily;
};

/** Eight rotating weekly runway themes (Monday 00:00 UTC boundary). */
export const THEMES: readonly FashionTheme[] = [
  {
    id: "thrift-flip",
    label: "Thrift flip",
    blurb: "Make something secondhand look straight off the rack.",
    styles: ["casual", "cultural"],
    heroes: ["vintage-sweater-dress", "denim-jacket", "plaid-mini"],
  },
  {
    id: "y2k",
    label: "Y2K",
    blurb: "Velour, sparkle and early-2000s energy.",
    styles: ["street"],
    heroes: ["velour-hoodie", "track-pants", "sequin-butterfly-top"],
  },
  {
    id: "all-black",
    label: "All black",
    blurb: "Head-to-toe black — let the silhouette do the talking.",
    styles: [],
    heroes: [],
    colorFamily: "black",
  },
  {
    id: "neon-night",
    label: "Neon night",
    blurb: "Dress like the lights are out and the strobes are on.",
    styles: ["festive", "glam"],
    heroes: ["sequin-halter", "sequin-bodycon"],
  },
  {
    id: "streetwear",
    label: "Streetwear",
    blurb: "Fresh off the sidewalk, built to move.",
    styles: ["street", "sporty"],
    heroes: ["cargo-pants", "zip-hoodie", "cropped-hoodie"],
  },
  {
    id: "red-carpet",
    label: "Red carpet",
    blurb: "Tonight is for the cameras — go full formal or full glam.",
    styles: ["formal", "glam"],
    heroes: ["sequin-gown"],
  },
  {
    id: "beach-day",
    label: "Beach day",
    blurb: "Warm sun, light layers and zero stress.",
    styles: ["summer"],
    heroes: ["denim-shorts", "tube-top"],
  },
  {
    id: "cozy-winter",
    label: "Cozy winter",
    blurb: "Bundle up and still own the runway.",
    styles: ["winter"],
    heroes: ["vintage-sweater-dress", "hoodie-dress"],
  },
];

/** The theme active for the UTC week containing `ms`. */
export function themeOfWeek(ms: number): FashionTheme {
  const index = ((weekOf(ms) % THEMES.length) + THEMES.length) % THEMES.length;
  return THEMES[index];
}

function wornMatches(item: Worn, theme: FashionTheme): boolean {
  if (theme.heroes.includes(item.id)) return true;
  if (theme.colorFamily !== undefined) {
    return colorFamilyOf(item.color) === theme.colorFamily;
  }
  const styles = GARMENT_STYLES[item.id];
  return styles.some((s) => theme.styles.includes(s));
}

/** How well an outfit matches a theme, from 0 to 1. Empty wear is 0. */
export function themeMatch(wear: Wear, theme: FashionTheme): number {
  const worn = Object.values(wear).filter((v): v is Worn => v !== undefined);
  if (worn.length === 0) return 0;
  let hits = 0;
  let hasHero = false;
  for (const item of worn) {
    if (theme.heroes.includes(item.id)) hasHero = true;
    if (wornMatches(item, theme)) hits++;
  }
  const score = hits / worn.length + (hasHero ? 0.25 : 0);
  return Math.min(1, score);
}
