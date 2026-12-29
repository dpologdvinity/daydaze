// The `Look.hair` code's catalogs and its decoder (#249). They live apart
// from hair.ts so look.ts can validate a code without importing the per-style
// fits (which need look.ts's styles): hair.ts builds on this module.
import { isColor } from "../core/color.ts";

/** Curl types, Andre Walker's scale: 1 straight, 2 wavy, 3 curly, 4 coily. */
export const CURLS = [
  { id: "1", label: "Straight" },
  { id: "2a", label: "2A loose waves" },
  { id: "2b", label: "2B waves" },
  { id: "2c", label: "2C deep waves" },
  { id: "3a", label: "3A loose curls" },
  { id: "3b", label: "3B curls" },
  { id: "3c", label: "3C tight curls" },
  { id: "4a", label: "4A coils" },
  { id: "4b", label: "4B coils" },
  { id: "4c", label: "4C coils" },
] as const;

/** How much hair: strand count, and with it volume. */
export const DENSITIES = [
  { id: "fine", label: "Fine" },
  { id: "medium", label: "Medium" },
  { id: "thick", label: "Thick" },
] as const;

/** Frizz and flyaways over the silhouette. */
export const FRIZZ = [
  { id: "none", label: "Smooth" },
  { id: "light", label: "Some flyaways" },
  { id: "wild", label: "Frizzy" },
] as const;

/** Lengths, shortest first; a style reaches the ones next to its own. */
export const LENGTHS = [
  { id: "short", label: "Short" },
  { id: "chin", label: "Chin" },
  { id: "shoulder", label: "Shoulder" },
  { id: "mid-back", label: "Mid-back" },
  { id: "waist", label: "Waist" },
] as const;

/** Where the hair parts. */
export const PARTS = [
  { id: "middle", label: "Middle part" },
  { id: "left", label: "Left part" },
  { id: "right", label: "Right part" },
  { id: "none", label: "No part" },
] as const;

/** Bangs, from none to curly. */
export const FRINGES = [
  { id: "none", label: "No bangs" },
  { id: "curtain", label: "Curtain bangs" },
  { id: "blunt", label: "Blunt bangs" },
  { id: "side-swept", label: "Side-swept bangs" },
  { id: "wispy", label: "Wispy bangs" },
  { id: "curly", label: "Curly bangs" },
] as const;

/** Color techniques: the accent color goes where each one says. */
export const TECHNIQUES = [
  { id: "solid", label: "One color" },
  { id: "roots", label: "Dark roots" },
  { id: "highlights", label: "Highlights" },
  { id: "balayage", label: "Balayage" },
  { id: "ombre", label: "Ombre" },
  { id: "money-piece", label: "Money piece" },
  { id: "split-dye", label: "Split dye" },
  { id: "peekaboo", label: "Peekaboo" },
  { id: "tips", label: "Dipped tips" },
] as const;

/** The id union of a catalog list. */
type IdOf<T extends readonly { id: string }[]> = T[number]["id"];
export type Curl = IdOf<typeof CURLS>;
export type Density = IdOf<typeof DENSITIES>;
export type Frizz = IdOf<typeof FRIZZ>;
export type Length = IdOf<typeof LENGTHS>;
export type Part = IdOf<typeof PARTS>;
export type Fringe = IdOf<typeof FRINGES>;
export type Technique = IdOf<typeof TECHNIQUES>;

/** Everything in a hair code: the hair less its style and base color. */
export type HairCode = {
  /** Every field is an id from its catalog above. */
  curl: Curl;
  density: Density;
  frizz: Frizz;
  length: Length;
  part: Part;
  fringe: Fringe;
  technique: Technique;
  /** `#rrggbb`; present exactly when the technique is not "solid". */
  accent?: string | undefined;
};

// The code is one digit per part, each the option's index in its catalog,
// then "|#rrggbb" for the accent when the technique isn't solid.
const PARTS_OF_CODE = [
  ["curl", CURLS],
  ["density", DENSITIES],
  ["frizz", FRIZZ],
  ["length", LENGTHS],
  ["part", PARTS],
  ["fringe", FRINGES],
  ["technique", TECHNIQUES],
] as const;

/** Packs already-valid hair parts into a code (an unknown id would pack as -1,
 * so callers validate first); encodeHair in hair.ts fits first. */
export function packHair(code: HairCode): string {
  const digits = PARTS_OF_CODE.map(([key, list]) =>
    list.findIndex((o) => o.id === code[key]),
  ).join("");
  return code.technique === "solid" ? digits : `${digits}|${code.accent}`;
}

/** The hair a code describes; null when malformed (from storage or the network). */
export function decodeHair(value: unknown): HairCode | null {
  // the longest code is 7 digits, "|" and an accent
  if (typeof value !== "string" || value.length > 15) return null;
  const [digits = "", accent, ...rest] = value.split("|");
  if (!/^[0-9]{7}$/.test(digits) || rest.length) return null;
  const at = (i: number) => Number(digits[i]);
  const curl = CURLS[at(0)]?.id;
  const density = DENSITIES[at(1)]?.id;
  const frizz = FRIZZ[at(2)]?.id;
  const length = LENGTHS[at(3)]?.id;
  const part = PARTS[at(4)]?.id;
  const fringe = FRINGES[at(5)]?.id;
  const technique = TECHNIQUES[at(6)]?.id;
  if (!curl || !density || !frizz || !length || !part || !fringe || !technique)
    return null;
  // a solid color has no accent; every other technique needs one
  if ((technique === "solid") !== (accent === undefined)) return null;
  if (accent !== undefined && !isColor(accent)) return null;
  return { curl, density, frizz, length, part, fringe, technique, accent };
}
