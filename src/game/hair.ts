// Hair as dimensions, not one fixed model per style (#249): a style (the cut,
// HAIR_STYLES in look.ts) plus a curl type on the real hair-typing scale (1
// straight to 4C coily), density, frizz, length, part, fringe and a color
// technique over the base color. hairFit says which of those each style can
// take, so the Blender pipeline knows which variants to build and the closet
// only offers what a style can wear.
//
// A look carries everything but the style and base color (its hairStyle and
// hairColor) in one optional short code, `Look.hair`; a look without one wears
// its style's own hair, so every look from before this stays exactly as it was.
import { isColor } from "./color.ts";
import type { HairStyle, Look } from "./look.ts";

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

export const PARTS = [
  { id: "middle", label: "Middle part" },
  { id: "left", label: "Left part" },
  { id: "right", label: "Right part" },
  { id: "none", label: "No part" },
] as const;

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

type IdOf<T extends readonly { id: string }[]> = T[number]["id"];
export type Curl = IdOf<typeof CURLS>;
export type Density = IdOf<typeof DENSITIES>;
export type Frizz = IdOf<typeof FRIZZ>;
export type Length = IdOf<typeof LENGTHS>;
export type Part = IdOf<typeof PARTS>;
export type Fringe = IdOf<typeof FRINGES>;
export type Technique = IdOf<typeof TECHNIQUES>;

/** A doll's whole hair: the style, its dimensions and its color work. */
export type HairLook = {
  style: HairStyle;
  curl: Curl;
  density: Density;
  frizz: Frizz;
  length: Length;
  part: Part;
  fringe: Fringe;
  color: { base: string; technique: Technique; accent: string };
};

/** What a style can wear: each list holds the style's own value. */
export type HairFit = {
  curls: readonly Curl[];
  densities: readonly Density[];
  frizz: readonly Frizz[];
  lengths: readonly Length[];
  parts: readonly Part[];
  fringes: readonly Fringe[];
  techniques: readonly Technique[];
};

// How a style's hair is held, which decides what it can take:
// - loose: worn down; any curl, part and fringe, its own length or the one
//   either side (a length band the builder can reach from the same cut)
// - tied: ponies and tails; the tail grows from shoulder to waist
// - bun: buns and updos; the length is tucked away, so only its own
// - set: braids, locs, twists and knots; the braid is its own texture and
//   part, only braids past the shoulder change length
// - crop: short cuts; any curl, part and fringe, always short
// - shaved: buzzes, fades and mohawks; the length, part and fringe stay
// - covered: wraps and bald; one cloth or skin, so nothing but the base color
type Family = "loose" | "tied" | "bun" | "set" | "crop" | "shaved" | "covered";

/** Each style's own hair, as its model was built: curl, length, part, fringe. */
const OWN: Record<HairStyle, readonly [Curl, Length, Part, Fringe, Family]> = {
  waves: ["2b", "mid-back", "middle", "none", "loose"],
  ponytail: ["1", "mid-back", "none", "none", "tied"],
  buns: ["1", "shoulder", "middle", "none", "bun"],
  "sleek-bob": ["1", "chin", "middle", "none", "loose"],
  "curl-cloud": ["3c", "shoulder", "none", "none", "loose"],
  bob: ["1", "chin", "none", "blunt", "loose"],
  braids: ["4c", "mid-back", "middle", "none", "set"],
  afro: ["4b", "shoulder", "none", "none", "bun"],
  "long-straight": ["1", "waist", "middle", "none", "loose"],
  "long-curly": ["3a", "mid-back", "middle", "none", "loose"],
  "mid-straight": ["1", "shoulder", "middle", "none", "loose"],
  "mid-wavy": ["2b", "shoulder", "middle", "none", "loose"],
  "mid-curly": ["3b", "shoulder", "middle", "none", "loose"],
  pixie: ["1", "short", "left", "side-swept", "crop"],
  mermaid: ["2c", "waist", "middle", "none", "loose"],
  shag: ["2a", "chin", "middle", "curtain", "loose"],
  coils: ["4a", "short", "none", "none", "crop"],
  "low-pony": ["1", "shoulder", "middle", "none", "tied"],
  pigtails: ["1", "shoulder", "middle", "none", "set"],
  "top-knot": ["1", "shoulder", "none", "none", "set"],
  locs: ["4c", "mid-back", "none", "none", "set"],
  "box-braids": ["4c", "mid-back", "middle", "none", "set"],
  cornrows: ["4c", "short", "none", "none", "set"],
  "bantu-knots": ["4c", "short", "none", "none", "set"],
  "twist-out": ["4b", "shoulder", "none", "none", "loose"],
  puffs: ["4c", "shoulder", "middle", "none", "bun"],
  knotless: ["4c", "mid-back", "middle", "none", "set"],
  "knotless-waist": ["4c", "waist", "middle", "none", "set"],
  "jumbo-box": ["4c", "mid-back", "middle", "none", "set"],
  goddess: ["4c", "mid-back", "middle", "none", "set"],
  "braid-pony": ["4c", "mid-back", "none", "none", "set"],
  hijab: ["1", "shoulder", "none", "none", "covered"],
  "head-wrap": ["1", "shoulder", "none", "none", "covered"],
  turban: ["1", "shoulder", "none", "none", "covered"],
  crop: ["1", "short", "none", "none", "crop"],
  textured: ["1", "short", "none", "none", "crop"],
  swept: ["1", "short", "left", "side-swept", "crop"],
  fringe: ["1", "short", "none", "blunt", "crop"],
  buzz: ["1", "short", "none", "none", "shaved"],
  "shaved-sides": ["1", "short", "none", "none", "shaved"],
  bald: ["1", "short", "none", "none", "covered"],
  edges: ["4c", "short", "none", "none", "shaved"],
  rapunzel: ["1", "waist", "middle", "none", "loose"],
  "long-waves": ["2b", "mid-back", "middle", "none", "loose"],
  fishtail: ["1", "mid-back", "none", "none", "set"],
  "layered-long": ["2a", "mid-back", "middle", "none", "loose"],
  "sleek-side": ["1", "mid-back", "left", "side-swept", "loose"],
  "high-pony": ["1", "mid-back", "none", "none", "tied"],
  "twin-tails": ["1", "mid-back", "middle", "none", "tied"],
  lob: ["1", "chin", "middle", "none", "loose"],
  "blunt-bob": ["1", "chin", "middle", "none", "loose"],
  sidebob: ["1", "chin", "left", "none", "loose"],
  "side-fringe": ["1", "shoulder", "left", "side-swept", "loose"],
  "messy-bun": ["1", "shoulder", "none", "none", "bun"],
  quiff: ["1", "short", "none", "none", "crop"],
  "side-part": ["1", "short", "left", "side-swept", "crop"],
  tousled: ["2a", "short", "none", "wispy", "crop"],
  "messy-curls": ["3a", "chin", "none", "curly", "loose"],
  crew: ["1", "short", "none", "none", "shaved"],
  "slick-back": ["1", "short", "none", "none", "crop"],
  mop: ["1", "short", "none", "blunt", "crop"],
  pompadour: ["1", "short", "none", "none", "crop"],
  mohawk: ["1", "short", "none", "none", "shaved"],
  "spiky-crop": ["1", "short", "none", "none", "crop"],
  "italian-bob": ["2a", "chin", "left", "none", "loose"],
  "french-bob": ["1", "chin", "none", "blunt", "loose"],
  butterfly: ["2a", "mid-back", "middle", "curtain", "loose"],
  "wolf-cut": ["2a", "shoulder", "middle", "curtain", "loose"],
  bixie: ["1", "chin", "left", "side-swept", "loose"],
  "collarbone-lob": ["1", "shoulder", "middle", "none", "loose"],
  "claw-clip": ["1", "shoulder", "none", "none", "bun"],
  "messy-top-bun": ["1", "shoulder", "none", "wispy", "bun"],
  "low-bun": ["1", "shoulder", "middle", "none", "bun"],
  "slick-pony": ["1", "mid-back", "none", "none", "tied"],
  "half-up-pony": ["1", "mid-back", "middle", "none", "tied"],
  "two-braids": ["4c", "mid-back", "middle", "none", "set"],
  "short-curls": ["3b", "short", "none", "none", "crop"],
  "wavy-fringe": ["2b", "mid-back", "none", "wispy", "loose"],
  "swept-waves": ["2b", "short", "left", "side-swept", "crop"],
  "face-frame": ["1", "mid-back", "middle", "curtain", "loose"],
  "curl-updo": ["3a", "mid-back", "middle", "none", "tied"],
  "side-pony": ["1", "mid-back", "left", "none", "tied"],
  "hime-cut": ["1", "waist", "none", "blunt", "loose"],
  "high-bun-pony": ["1", "mid-back", "none", "none", "tied"],
  "straight-bangs": ["1", "mid-back", "none", "blunt", "loose"],
  "tousled-pony": ["2a", "mid-back", "none", "wispy", "tied"],
  "choppy-half-bun": ["1", "shoulder", "none", "wispy", "tied"],
  "pony-bangs": ["1", "mid-back", "none", "blunt", "tied"],
  "bangs-bob": ["1", "chin", "none", "blunt", "loose"],
  "braid-tail": ["1", "mid-back", "none", "blunt", "tied"],
  "layered-bangs": ["1", "mid-back", "none", "wispy", "loose"],
  "rolled-updo": ["1", "shoulder", "middle", "none", "bun"],
  "wavy-bob": ["2b", "chin", "none", "side-swept", "loose"],
  "bangs-top-knot": ["1", "shoulder", "none", "blunt", "bun"],
  "choppy-crop": ["1", "short", "none", "wispy", "crop"],
  "swept-curls": ["3a", "shoulder", "left", "side-swept", "loose"],
  "side-tail": ["1", "mid-back", "left", "none", "tied"],
  "center-waves": ["2b", "mid-back", "middle", "none", "loose"],
  "curled-ends": ["2a", "mid-back", "middle", "none", "loose"],
  curtains: ["1", "short", "middle", "curtain", "crop"],
  "messy-fringe": ["1", "short", "none", "wispy", "crop"],
  "ivy-league": ["1", "short", "left", "none", "crop"],
  "short-locs": ["4c", "short", "none", "none", "set"],
  "man-bun": ["1", "shoulder", "none", "none", "bun"],
};

const ids = <T extends string>(list: readonly { id: T }[]): readonly T[] =>
  list.map(({ id }) => id);
const ALL_LENGTHS = ids(LENGTHS);
/** The lengths a tail or long braid can be cut to. */
const LONG = ALL_LENGTHS.slice(ALL_LENGTHS.indexOf("shoulder"));

function fitOf([
  curl,
  length,
  part,
  fringe,
  family,
]: (typeof OWN)[HairStyle]): HairFit {
  const at = ALL_LENGTHS.indexOf(length);
  const lengths: Record<Family, readonly Length[]> = {
    loose: ALL_LENGTHS.slice(Math.max(0, at - 1), at + 2),
    tied: LONG,
    bun: [length],
    set: LONG.includes(length) ? LONG : [length],
    crop: [length],
    shaved: [length],
    covered: [length],
  };
  const free =
    family === "loose" ||
    family === "tied" ||
    family === "bun" ||
    family === "crop";
  const covered = family === "covered";
  return {
    curls: family === "set" || covered ? [curl] : ids(CURLS),
    densities: covered ? ["medium"] : ids(DENSITIES),
    frizz: covered ? ["none"] : ids(FRIZZ),
    lengths: lengths[family],
    parts: free ? ids(PARTS) : [part],
    fringes: free ? ids(FRINGES) : [fringe],
    techniques: covered ? ["solid"] : ids(TECHNIQUES),
  };
}

/** What a style can wear (the variants the hair builders emit). */
export const hairFit = (style: HairStyle): HairFit => fitOf(OWN[style]);

/** A style's own hair in one color: what a look without a hair code wears. */
export function nativeHair(style: HairStyle, base: string): HairLook {
  const [curl, length, part, fringe] = OWN[style];
  return {
    style,
    curl,
    density: "medium",
    frizz: "none",
    length,
    part,
    fringe,
    color: { base, technique: "solid", accent: base },
  };
}

/** The same hair with anything its style can't wear set back to the style's own. */
export function fitHair(hair: HairLook): HairLook {
  const fit = hairFit(hair.style);
  const own = nativeHair(hair.style, hair.color.base);
  const pick = <T>(value: T, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value) ? value : fallback;
  return {
    style: hair.style,
    curl: pick(hair.curl, fit.curls, own.curl),
    density: pick(hair.density, fit.densities, own.density),
    frizz: pick(hair.frizz, fit.frizz, own.frizz),
    length: pick(hair.length, fit.lengths, own.length),
    part: pick(hair.part, fit.parts, own.part),
    fringe: pick(hair.fringe, fit.fringes, own.fringe),
    color: fit.techniques.includes(hair.color.technique)
      ? hair.color
      : own.color,
  };
}

// The code is one digit per part, each the option's index in its catalog
// (in the order of decodeHair), then "|#rrggbb" for the accent when the
// technique isn't solid.
const PARTS_OF_CODE = [
  ["curl", CURLS],
  ["density", DENSITIES],
  ["frizz", FRIZZ],
  ["length", LENGTHS],
  ["part", PARTS],
  ["fringe", FRINGES],
  ["technique", TECHNIQUES],
] as const;

/** Everything in a hair code: the hair less its style and base color. */
export type HairCode = Omit<HairLook, "style" | "color"> & {
  technique: Technique;
  accent?: string;
};

/** Packs a hair look into its `Look.hair` code, fitted to its style. */
export function encodeHair(look: HairLook): string {
  // Fitted first and an unusable accent dropped, so every code written decodes
  // to the same hair (a code validateLook rejects would cost a save its look).
  const hair = fitHair(
    isColor(look.color.accent)
      ? look
      : { ...look, color: nativeHair(look.style, look.color.base).color },
  );
  const values = { ...hair, technique: hair.color.technique };
  const code = PARTS_OF_CODE.map(([key, list]) =>
    Math.max(0, ids<string>(list).indexOf(values[key])),
  ).join("");
  return hair.color.technique === "solid"
    ? code
    : `${code}|${hair.color.accent}`;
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

/** A look's hair: its code fitted to its style, or the style's own hair. */
export function hairOf(
  look: Pick<Look, "hairStyle" | "hairColor"> & { hair?: string | undefined },
): HairLook {
  const own = nativeHair(look.hairStyle, look.hairColor);
  const code = decodeHair(look.hair);
  if (!code) return own;
  const { technique, accent, ...dims } = code;
  return fitHair({
    ...dims,
    style: look.hairStyle,
    color: {
      base: look.hairColor,
      technique,
      accent: accent ?? look.hairColor,
    },
  });
}
