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
import { isColor } from "../core/color.ts";
import {
  CURLS,
  DENSITIES,
  FRINGES,
  FRIZZ,
  LENGTHS,
  PARTS,
  TECHNIQUES,
  decodeHair,
  packHair,
  type Curl,
  type Density,
  type Fringe,
  type Frizz,
  type Length,
  type Part,
  type Technique,
} from "./hairCode.ts";
import type { HairStyle, Look } from "./look.ts";

export {
  CURLS,
  DENSITIES,
  FRINGES,
  FRIZZ,
  LENGTHS,
  PARTS,
  TECHNIQUES,
  decodeHair,
} from "./hairCode.ts";

/** A doll's whole hair: the style, its dimensions and its color work. */
export type HairLook = {
  style: HairStyle;
  /** The other dimensions; see hairCode.ts for their allowed values. */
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

/**
 * Each style's own hair, as its model was built: curl, length, part, fringe
 * and the holding family above. Typed as a Record, so a new `HairStyle` does
 * not compile until it has a row.
 */
const OWN: Record<HairStyle, readonly [Curl, Length, Part, Fringe, Family]> = {
  "sleek-side-bob": ["1", "chin", "left", "none", "loose"],
  "flip-layers": ["2a", "shoulder", "middle", "none", "loose"],
  "swoop-bob": ["2a", "chin", "left", "side-swept", "loose"],
  "center-bob": ["1", "chin", "middle", "none", "loose"],
  "loose-braids": ["2a", "shoulder", "middle", "none", "set"],
  "fringe-bob": ["1", "chin", "none", "blunt", "loose"],
  "flared-bob": ["2a", "chin", "middle", "none", "loose"],
  "long-bangs": ["1", "mid-back", "none", "blunt", "loose"],
  "wispy-bob": ["1", "chin", "none", "wispy", "loose"],
  "round-bob": ["1", "chin", "none", "blunt", "loose"],
  "swept-lob": ["2a", "chin", "left", "side-swept", "loose"],
  "curly-top-bun": ["2a", "short", "none", "none", "bun"],
  waves: ["2b", "mid-back", "middle", "none", "loose"],
  ponytail: ["1", "mid-back", "none", "none", "tied"],
  buns: ["1", "shoulder", "middle", "none", "bun"],
  "sleek-bob": ["1", "chin", "middle", "none", "loose"],
  "curl-cloud": ["3c", "shoulder", "none", "none", "loose"],
  bob: ["1", "chin", "none", "blunt", "loose"],
  braids: ["4c", "mid-back", "middle", "none", "set"],
  afro: ["4b", "shoulder", "none", "none", "bun"],
  "ringlet-afro": ["3c", "short", "none", "none", "crop"],
  "long-straight": ["1", "waist", "middle", "none", "loose"],
  "choppy-layers": ["2a", "shoulder", "none", "wispy", "loose"],
  "long-curly": ["3a", "mid-back", "middle", "none", "loose"],
  "mid-straight": ["1", "shoulder", "middle", "none", "loose"],
  "mid-wavy": ["2b", "shoulder", "middle", "none", "loose"],
  "mid-curly": ["3b", "shoulder", "middle", "none", "loose"],
  "curly-bob": ["3a", "chin", "none", "none", "loose"],
  "spiral-curls": ["3c", "short", "none", "none", "crop"],
  "kinky-puff": ["4b", "short", "none", "none", "loose"],
  pixie: ["1", "short", "left", "side-swept", "crop"],
  mermaid: ["2c", "waist", "middle", "none", "loose"],
  "wispy-layers": ["2a", "mid-back", "left", "wispy", "loose"],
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
  "braided-pigtails": ["1", "mid-back", "left", "none", "set"],
  "bow-braids": ["1", "mid-back", "middle", "wispy", "set"],
  "braided-tieback": ["4c", "short", "none", "none", "set"],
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
  "polybit-waves": ["2b", "waist", "middle", "none", "loose"],
  "polybit-pony": ["2b", "waist", "middle", "none", "tied"],
  fishtail: ["1", "mid-back", "none", "none", "set"],
  "messy-french-braid": ["1", "mid-back", "none", "none", "set"],
  "spiky-pony": ["1", "shoulder", "none", "blunt", "tied"],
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
  "temple-braids": ["1", "mid-back", "middle", "none", "loose"],
  "curl-locks": ["2b", "chin", "none", "blunt", "loose"],
  "crown-braid-curls": ["3a", "waist", "middle", "wispy", "loose"],
  ringlets: ["3a", "mid-back", "left", "side-swept", "loose"],
  "bubble-pigtails": ["1", "shoulder", "middle", "blunt", "tied"],
  curtains: ["1", "short", "middle", "curtain", "crop"],
  "messy-fringe": ["1", "short", "none", "wispy", "crop"],
  "ivy-league": ["1", "short", "left", "none", "crop"],
  "short-locs": ["4c", "short", "none", "none", "set"],
  "man-bun": ["1", "shoulder", "none", "none", "bun"],
  "faux-hawk": ["1", "short", "none", "none", "crop"],
  "mop-fringe": ["1", "short", "none", "wispy", "crop"],
  "wavy-side-part": ["2a", "short", "right", "side-swept", "crop"],
  "middle-part-flow": ["2a", "chin", "middle", "curtain", "loose"],
  "bowl-cut": ["1", "short", "none", "blunt", "crop"],
  "center-curtains": ["1", "short", "middle", "curtain", "crop"],
  "slick-half-tail": ["1", "shoulder", "none", "none", "tied"],
  "swept-side-part": ["2a", "short", "left", "side-swept", "crop"],
  "fade-crop": ["1", "short", "none", "none", "shaved"],
  "undercut-swoop": ["1", "short", "left", "side-swept", "crop"],
  "fade-quiff": ["1", "short", "none", "none", "crop"],
  "textured-fade": ["1", "short", "none", "wispy", "crop"],
  "tousled-fringe": ["2a", "short", "none", "wispy", "crop"],
  "curly-top": ["3b", "short", "none", "none", "crop"],
  "coily-crop": ["4c", "short", "none", "none", "crop"],
  "tousled-flow": ["1", "chin", "middle", "wispy", "loose"],
  "shag-mullet": ["1", "chin", "none", "wispy", "loose"],
  "messy-quiff": ["1", "short", "none", "none", "crop"],
  "slick-undercut": ["1", "short", "none", "none", "shaved"],
  "french-crop-fade": ["1", "short", "none", "blunt", "shaved"],
  "textured-crop": ["1", "short", "none", "none", "crop"],
  "slick-side-part": ["1", "short", "right", "none", "crop"],
  "swoop-fringe": ["1", "short", "none", "side-swept", "crop"],
  "messy-crop": ["1", "short", "none", "wispy", "crop"],
  "long-slick": ["1", "chin", "none", "none", "loose"],
  "brushed-up": ["1", "short", "none", "none", "crop"],
  "braided-mohawk": ["1", "short", "none", "none", "set"],
  "curly-taper": ["3c", "short", "none", "none", "crop"],
  "long-half-up": ["1", "shoulder", "none", "none", "tied"],
  "viking-undercut": ["1", "short", "none", "none", "set"],
  "slicked-flow": ["1", "shoulder", "none", "none", "loose"],
};

/** The ids of a catalog list, in order. */
const ids = <T extends string>(list: readonly { id: T }[]): readonly T[] =>
  list.map(({ id }) => id);
const ALL_LENGTHS = ids(LENGTHS);
/** The lengths a tail or long braid can be cut to. */
const LONG = ALL_LENGTHS.slice(ALL_LENGTHS.indexOf("shoulder"));

/**
 * What a style can wear, from its own row and family: `lengths` is the family's
 * reachable set, `parts` and `fringes` are free only for loose, tied, bun and
 * crop cuts, and covered styles keep one density, frizz and technique.
 */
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

/** Packs a hair look into its `Look.hair` code, fitted to its style. */
export function encodeHair(look: HairLook): string {
  // Fitted first and an unusable accent dropped, so every code written decodes
  // to the same hair (a code validateLook rejects would cost a save its look).
  const hair = fitHair(
    isColor(look.color.accent)
      ? look
      : { ...look, color: nativeHair(look.style, look.color.base).color },
  );
  const { curl, density, frizz, length, part, fringe, color } = hair;
  return packHair({
    curl,
    density,
    frizz,
    length,
    part,
    fringe,
    technique: color.technique,
    accent: color.accent,
  });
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
