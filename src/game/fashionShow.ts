// Weekly Catwalk fashion show themes: rotation on Monday 00:00 UTC weeks
// and matching a player's Wear against the active theme. Pure.

import { weekOf } from "./challenges.ts";
import {
  colorFamilyOf,
  GARMENT_STYLES,
  type ColorFamily,
  type Style,
} from "./closet.ts";
import type { GarmentId, Wear } from "./wardrobe.ts";

export type FashionTheme = {
  id: string;
  label: string;
  blurb: string;
  styles: readonly Style[];
  heroes: readonly GarmentId[];
  colorFamily?: ColorFamily;
};

export const THEMES: readonly FashionTheme[] = [
  {
    id: "thrift-flip",
    label: "Thrift flip",
    blurb: "Secondhand finds remixed into something fresh.",
    styles: ["casual", "cultural"],
    heroes: ["vintage-sweater-dress", "denim-jacket"],
  },
  {
    id: "y2k",
    label: "Y2K",
    blurb: "Early-2000s velour, track sets, and throwback energy.",
    styles: ["street"],
    heroes: ["velour-hoodie", "track-pants"],
  },
  {
    id: "all-black",
    label: "All black",
    blurb: "Keep every piece dark and sharp from head to toe.",
    styles: [],
    heroes: ["goth-jacket"],
    colorFamily: "black",
  },
  {
    id: "neon-night",
    label: "Neon night",
    blurb: "Party sparkle and glow built for the lights.",
    styles: ["festive", "glam"],
    heroes: ["flapper-dress"],
  },
  {
    id: "streetwear",
    label: "Streetwear",
    blurb: "Relaxed layers with city-block attitude.",
    styles: ["street", "sporty"],
    heroes: ["cropped-hoodie", "track-pants"],
  },
  {
    id: "red-carpet",
    label: "Red carpet",
    blurb: "Dress like every camera in the room is watching.",
    styles: ["formal", "glam"],
    heroes: ["cocktail-dress"],
  },
  {
    id: "beach-day",
    label: "Beach day",
    blurb: "Sun-ready silhouettes and easy warm-weather staples.",
    styles: ["summer"],
    heroes: ["cutoff-shorts", "bikini-bottom-one"],
  },
  {
    id: "cozy-winter",
    label: "Cozy winter",
    blurb: "Warm knits and heavy coats for crisp nights out.",
    styles: ["winter"],
    heroes: ["cable-sweater", "duffle-coat"],
  },
];

/** The theme for the Monday-to-Sunday UTC week containing `ms`. */
export function themeOfWeek(ms: number): FashionTheme {
  const idx = ((weekOf(ms) % THEMES.length) + THEMES.length) % THEMES.length;
  return THEMES[idx];
}

/** How well `wear` matches `theme`, from 0 (off theme) to 1 (fully on theme). */
export function themeMatch(wear: Wear, theme: FashionTheme): number {
  const slots = Object.values(wear).filter((s) => s !== undefined);
  if (slots.length === 0) return 0;

  let matched = 0;
  let hasHero = false;

  for (const piece of slots) {
    const isHero = theme.heroes.includes(piece.id);
    if (isHero) hasHero = true;

    const styles = GARMENT_STYLES[piece.id];
    const matchesStyle =
      theme.styles.length > 0 && styles.some((s) => theme.styles.includes(s));
    const matchesColor =
      theme.colorFamily !== undefined &&
      colorFamilyOf(piece.color) === theme.colorFamily;

    if (isHero || matchesStyle || matchesColor) {
      matched += 1;
    }
  }

  const base = matched / slots.length;
  return Math.min(1, base + (hasHero ? 0.25 : 0));
}
