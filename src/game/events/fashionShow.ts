// Catwalk fashion show themes, weekly rotation and outfit matching. Pure.
import { weekOf } from "../economy/challenges.ts";
import {
  colorFamilyOf,
  GARMENT_STYLES,
  type ColorFamily,
  type Style,
} from "../avatar/closet.ts";
import { PRIZE_TABLES } from "../economy/prizes.ts";
import type { GarmentId, Wear, Worn } from "../avatar/wardrobe.ts";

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

/** The two-word read of an outfit's match, for the card before a walk. */
export function outfitRead(match: number): string {
  if (match >= 0.75) return "On theme";
  if (match >= 0.4) return "Half there";
  return "Off theme";
}

/** Crowd vote tally for a Runway Walk. */
export type Verdict = { slay: number; cute: number; voters: number };

const NPC_VOTERS = 7;

/** Fit score from 0 to 100: 50 crowd, 35 theme match, 15 judges' timing. */
export function fitScore(
  verdict: Verdict,
  match: number,
  judges: number,
): number {
  const denom = 2 * Math.max(verdict.voters, 3);
  const crowd = Math.max(
    0,
    Math.min(1, (2 * verdict.slay + verdict.cute) / denom),
  );
  const theme = Math.max(0, Math.min(1, match));
  const ceiling = PRIZE_TABLES.runway.grades[0];
  const timing = Math.max(0, Math.min(1, judges / ceiling));
  return Math.round(50 * crowd + 35 * theme + 15 * timing);
}

function seededUnit(seed: number, index: number): number {
  const v = Math.sin((seed + index * 127.1) * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** What Runway night multiplies a fit-check prize's coins by. The score
 * handed to the prize desk stays the real 0-100 fit: only the pay doubles. */
export function nightMultiplier(isRunwayNight: boolean): number {
  return isRunwayNight ? 2 : 1;
}

/** Crowd reaction level from 0 to 1 for cheer volume and flash intensity. */
export function verdictLevel(verdict: Verdict): number {
  if (verdict.voters <= 0) return 0;
  return Math.max(
    0,
    Math.min(1, (2 * verdict.slay + verdict.cute) / (2 * verdict.voters)),
  );
}

/** Deterministic offline verdict from the four audience figures and three judges. */
export function npcVerdict(
  match: number,
  judges: number,
  seed: number,
): Verdict {
  const theme = Math.max(0, Math.min(1, match));
  const timing = Math.max(
    0,
    Math.min(1, judges / PRIZE_TABLES.runway.grades[0]),
  );
  const pSlay = 0.15 + 0.7 * theme;
  const pCute = 0.5 + 0.4 * timing;
  let slay = 0;
  let cute = 0;
  for (let i = 0; i < NPC_VOTERS; i++) {
    if (seededUnit(seed, i * 2) < pSlay) slay++;
    else if (seededUnit(seed, i * 2 + 1) < pCute) cute++;
  }
  return { slay, cute, voters: NPC_VOTERS };
}
