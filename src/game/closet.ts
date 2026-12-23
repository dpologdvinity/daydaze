// The closet at scale: a style tag for every garment, name search and the
// style and favorites filters, and the saved record (favorite garments and
// named outfits and character looks) with the cleaning that keeps old or tampered saves loading.
// Pure.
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
import { JEWELRY, type JewelryPiece } from "./jewelry.ts";
import {
  decodeWear,
  garment,
  type Garment,
  type GarmentId,
} from "./wardrobe.ts";

/** What a garment or accessory looks like it is for; the closet's style filter. */
export const STYLES = [
  "casual",
  "glam",
  "street",
  "formal",
  "sporty",
  "summer",
  "winter",
  "festive",
  "cultural",
] as const;
export type Style = (typeof STYLES)[number];

/** Color families for the closet's color filter. */
export const COLOR_FAMILIES = [
  "black",
  "white",
  "neutral",
  "red",
  "pink",
  "orange",
  "brown",
  "purple",
  "blue",
  "green",
  "gold",
  "silver",
] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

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

/** Every jewelry piece's styles; a Record, like GARMENT_STYLES. */
export const JEWELRY_STYLES: Record<JewelryPiece, readonly Style[]> = {
  stud: ["casual", "formal"],
  "stud-heart": ["casual"],
  "stud-star": ["casual", "festive"],
  huggie: ["casual", "street"],
  "hoop-small": ["casual", "street"],
  "hoop-medium": ["street", "casual"],
  "hoop-large": ["street", "glam"],
  "hoop-huge": ["glam", "street"],
  drop: ["formal", "glam"],
  "pearl-drop": ["formal"],
  chandelier: ["glam", "festive", "formal"],
  threader: ["casual", "glam"],
  climber: ["glam", "street"],
  "helix-stud": ["street", "casual"],
  "helix-hoop": ["street"],
  "helix-trio": ["street", "glam"],
  "ear-cuff": ["street"],
  "cuff-stack": ["street"],
  "conch-hoop": ["street"],
  "conch-stud": ["street", "casual"],
  industrial: ["street"],
  "star-cluster": ["glam", "festive"],
  "velvet-choker": ["glam", "street"],
  "pearl-choker": ["formal", "glam"],
  "tennis-choker": ["glam", "formal"],
  "chain-choker": ["casual", "street"],
  cuban: ["street"],
  herringbone: ["glam", "casual"],
  "collar-torque": ["street", "cultural"],
  "beaded-choker": ["summer", "casual", "cultural"],
  "box-chain": ["casual"],
  "rope-chain": ["street"],
  solitaire: ["formal", "glam"],
  heart: ["casual"],
  locket: ["formal", "casual"],
  "name-plate": ["street", "casual"],
  "pearl-strand": ["formal", "glam"],
  layered: ["casual", "glam"],
  star: ["casual", "festive"],
  moon: ["casual"],
  medallion: ["street", "cultural"],
  bar: ["casual"],
  "watch-classic": ["formal", "casual"],
  "watch-dress": ["formal", "glam"],
  "watch-sport": ["sporty"],
  "watch-digital": ["sporty", "casual"],
  smartwatch: ["sporty", "casual"],
  bangle: ["casual"],
  "bangle-stack": ["festive", "cultural", "casual"],
  "chain-bracelet": ["casual"],
  "charm-bracelet": ["casual"],
  cuff: ["glam", "street"],
  "tennis-bracelet": ["glam", "formal"],
  "beaded-bracelet": ["summer", "casual"],
  band: ["casual", "formal"],
  engagement: ["formal", "glam"],
  "ring-stack": ["casual", "street"],
  signet: ["street", "formal"],
  cocktail: ["glam"],
  midi: ["casual", "street"],
  "every-finger": ["street"],
  "two-finger": ["casual"],
  thumb: ["street"],
  eternity: ["formal", "glam"],
  "chain-anklet": ["summer", "casual"],
  "double-anklet": ["summer"],
  "charm-anklet": ["summer", "casual"],
  "beaded-anklet": ["summer"],
  "pearl-anklet": ["summer", "formal"],
  "bell-anklet": ["summer", "festive", "cultural"],
  "tennis-anklet": ["summer", "glam"],
  "cuban-anklet": ["summer", "street"],
  "thin-headband": ["casual", "formal"],
  "wide-headband": ["casual", "sporty"],
  "padded-headband": ["glam", "casual"],
  "knot-headband": ["casual", "street"],
  "pearl-headband": ["formal", "glam"],
  tiara: ["glam", "festive", "formal"],
  "flower-crown": ["festive", "summer"],
  "braid-headband": ["casual", "cultural"],
  "claw-clip": ["casual", "street"],
  "big-claw": ["casual", "street"],
  "big-bow": ["glam", "festive"],
  "small-bow": ["casual", "formal"],
  scrunchie: ["casual", "sporty"],
  "back-barrette": ["formal", "casual"],
  "scarf-bow": ["glam", "casual"],
  "hair-sticks": ["cultural", "casual"],
  "barrette-pair": ["casual", "formal"],
  "butterfly-clips": ["casual", "festive"],
  "flower-clip": ["summer", "festive"],
  "bobby-pins": ["street", "casual"],
  "star-clips": ["festive", "street"],
  "pearl-pins": ["formal", "glam"],
  "snap-clips": ["street", "festive"],
  "rhinestone-slide": ["glam", "formal"],
};

/** Every garment's styles. A Record, so a new garment will not compile until
 * it is tagged. */
export const GARMENT_STYLES: Record<GarmentId, readonly Style[]> = {
  "sport-crop": ["sporty"],
  bandeau: ["glam"],
  tee: ["casual"],
  "scoop-tee": ["casual"],
  blouse: ["formal"],
  "velour-hoodie": ["street", "sporty"],
  "baby-tee": ["casual", "street"],
  corset: ["glam"],
  "tube-top": ["street"],
  "cropped-hoodie": ["street", "sporty"],
  "denim-shirt": ["casual"],
  "striped-shirt": ["casual"],
  "white-tee": ["casual"],
  "suit-jacket": ["formal"],
  // downloaded tops
  "classic-tee": ["casual"],
  "lace-tee": ["casual", "glam"],
  "boat-neck-tee": ["casual"],
  "crop-tee": ["casual", "street", "summer"],
  "team-tee": ["sporty", "street"],
  "football-jersey": ["sporty", "street"],
  "racer-tank": ["casual", "sporty", "summer"],
  "giraffe-tank": ["street", "glam", "summer"],
  "spaghetti-tank": ["casual", "summer"],
  camisole: ["casual", "glam", "summer"],
  "tie-front-shirt": ["casual", "summer"],
  "puff-sleeve-top": ["casual", "glam"],
  polo: ["casual", "sporty"],
  "button-up": ["casual", "formal"],
  barong: ["formal", "cultural"],
  "gingham-blouse": ["casual", "formal"],
  "peasant-blouse": ["casual"],
  "lace-up-blouse": ["casual", "glam"],
  "cold-shoulder-top": ["glam", "casual"],
  kimona: ["formal", "casual", "cultural"],
  filipiniana: ["formal", "glam", "cultural"],
  "fisherman-sweater": ["casual", "winter"],
  "knit-sweater": ["casual", "winter"],
  "cable-sweater": ["casual", "formal", "winter"],
  "slouchy-sweatshirt": ["casual", "street"],
  "zip-hoodie": ["street", "sporty"],
  turtleneck: ["casual", "formal", "winter"],
  bustier: ["glam"],
  "halter-neck-top": ["glam", "summer"],
  "butterfly-halter": ["glam", "street", "summer"],
  "handkerchief-top": ["glam", "street", "summer"],
  "sequin-butterfly-top": ["glam"],
  "sequin-halter": ["glam"],
  "satin-halter": ["glam", "formal", "summer"],
  "sports-bra": ["sporty"],
  "mock-neck-top": ["casual"],
  flares: ["casual", "glam"],
  "satin-mini": ["glam"],
  "skinny-jeans": ["casual"],
  "denim-shorts": ["casual", "summer"],
  "pencil-skirt": ["formal"],
  "track-pants": ["street", "sporty"],
  "pleated-mini": ["casual", "street"],
  "maxi-skirt": ["glam", "formal"],
  cargos: ["street"],
  "bike-shorts": ["sporty", "street"],
  "straight-jeans": ["casual"],
  "suit-trousers": ["formal"],
  "sequin-gown": ["glam", "formal", "festive"],
  sundress: ["casual", "summer"],
  overalls: ["casual", "street"],
  "fur-jacket": ["glam", "winter"],
  "fur-wrap": ["glam", "formal", "winter"],
  puffer: ["street", "casual", "winter"],
  // downloaded outerwear
  "denim-jacket": ["casual", "street"],
  "varsity-jacket": ["street", "sporty"],
  "moto-jacket": ["street", "glam"],
  "track-jacket": ["sporty", "street"],
  bomber: ["street", "casual"],
  windbreaker: ["sporty", "street"],
  blazer: ["formal"],
  "double-breasted-blazer": ["formal", "glam"],
  "trench-coat": ["formal", "casual"],
  "quilted-puffer": ["street", "casual", "winter"],
  "duffle-coat": ["casual", "winter"],
  "shearling-coat": ["glam", "casual", "winter"],
  bolero: ["glam", "formal"],
  "long-cardigan": ["casual"],
  "nordic-cardigan": ["casual", "winter"],
  kimono: ["glam", "casual", "cultural"],
  "bootcut-jeans": ["casual", "street"],
  "cargo-pants": ["street", "casual"],
  "floral-pants": ["casual", "summer"],
  "wide-leg-pants": ["glam", "formal"],
  slacks: ["formal", "casual"],
  "harem-pants": ["casual", "summer"],
  joggers: ["sporty", "casual"],
  "jean-shorts": ["casual", "summer"],
  "leather-pants": ["glam", "street"],
  "wool-pants": ["formal", "winter"],
  "mom-jeans": ["casual", "street"],
  "cutoff-shorts": ["casual", "summer"],
  leggings: ["sporty", "casual"],
  "retro-shorts": ["casual", "summer"],
  "pajama-pants": ["casual"],
  "boho-skirt": ["casual", "summer"],
  "black-mini": ["glam", "street"],
  "midi-skirt": ["casual", "formal"],
  "ruffle-skirt": ["casual", "glam"],
  "fitted-pencil-skirt": ["formal"],
  "tennis-skirt": ["sporty", "casual"],
  "denim-skirt": ["casual", "street"],
  "full-maxi-skirt": ["casual", "summer"],
  "pleated-skirt": ["casual", "street"],
  "polka-dot-skirt": ["casual"],
  "tiered-skirt": ["glam", "festive"],
  "tiered-mini": ["glam"],
  "lace-ruffle-skirt": ["glam"],
  "sailor-skirt": ["casual", "street"],
  "ruffle-sundress": ["casual", "summer"],
  "skater-dress": ["casual"],
  "cut-out-dress": ["glam"],
  "tiered-dress": ["glam", "festive"],
  "sequin-bodycon": ["glam", "festive"],
  "shift-dress": ["formal", "casual"],
  "strapless-ruffle-dress": ["glam", "summer"],
  "halter-gown": ["formal", "glam"],
  "keyhole-dress": ["casual", "glam"],
  "halter-dress": ["casual", "summer"],
  "midi-halter-dress": ["casual", "formal"],
  ballgown: ["formal", "festive"],
  "flapper-dress": ["glam", "festive"],
  "sixties-dress": ["casual", "glam"],
  "high-neck-dress": ["formal"],
  "evening-gown": ["formal", "glam"],
  "cocktail-dress": ["formal", "glam"],
  "tube-dress": ["glam", "summer"],
  "puff-sleeve-maxi": ["formal", "festive"],
  "babydoll-dress": ["casual", "summer"],
  "hoodie-dress": ["sporty", "street", "winter"],
  romper: ["casual", "summer"],
  "halter-jumpsuit": ["glam", "formal"],
  "harem-jumpsuit": ["casual", "summer"],
  // fitted community pieces
  "bow-camisole": ["casual", "glam"],
  "satin-bralette": ["glam", "street"],
  "fitted-top": ["casual"],
  "high-neck-crop": ["street", "summer"],
  "sleeveless-crop": ["street", "summer"],
  "lara-tank": ["casual", "sporty"],
  "ladies-tank": ["casual", "summer"],
  "ribbed-tank": ["casual", "summer"],
  "v-neck-top": ["casual"],
  "gathered-bandeau": ["summer", "glam"],
  "basic-top": ["casual"],
  "cutoff-tee": ["street", "casual"],
  "plain-tee": ["casual"],
  "maria-top": ["casual", "street"],
  "tight-pants": ["casual", "street"],
  "costume-leggings": ["street", "sporty"],
  "simple-pants": ["casual"],
  "motorcycle-pants": ["street", "glam"],
  "lara-shorts": ["casual", "summer"],
  "grey-shorts": ["casual", "sporty"],
  "mini-skirt-one": ["street", "summer"],
  "mini-skirt-two": ["street", "summer"],
  "mini-skirt-three": ["street", "summer"],
  "low-mini-skirt": ["street", "summer"],
  "disco-mini": ["glam", "festive"],
  "asymmetrical-skirt": ["glam", "casual"],
  "kiki-skirt": ["casual", "street"],
  skinsuit: ["street", "glam"],
  "classic-bodysuit": ["street", "glam"],
  "strapless-bodysuit": ["glam"],
  "short-bodysuit": ["glam", "summer"],
  catsuit: ["glam", "street"],
  "water-polo-swimsuit": ["sporty", "summer"],
  "tennis-dress": ["sporty", "summer"],
  "mini-dress-one": ["casual", "summer"],
  "mini-dress-two": ["casual", "glam"],
  "mini-dress-three": ["casual", "summer"],
  "fashion-dress": ["casual", "glam"],
  "mini-halter-dress": ["glam", "summer"],
  "leather-jacket": ["street", "glam"],
  "hooded-cardigan": ["casual", "winter"],
  // more fitted community pieces
  "short-sleeve-blouse": ["casual", "glam"],
  "scrub-top": ["casual", "sporty"],
  "camo-tee": ["street", "casual"],
  "striped-long-sleeve": ["casual", "street"],
  "heart-crop": ["street", "summer"],
  "fitted-long-sleeve": ["casual", "winter"],
  "sash-tunic": ["casual", "summer"],
  "waist-corset": ["glam", "street"],
  "kwnet-at-pantyhose01": ["casual"],
  "marco-105-armsleeve02": ["casual"],
  "marco-105-stocking01": ["casual"],
  "marco-105-stocking02": ["casual"],
  "punkduck-strappy-lace-thong": ["casual"],
  "v0rt3x-armsleeves-black-fishnet-large": ["casual"],
  "v0rt3x-armsleeves-black-fishnet-medium": ["casual"],
  "v0rt3x-armsleeves-black-fishnet-small": ["casual"],
  "v0rt3x-armsleeves-white-fishnet-large": ["casual"],
  "v0rt3x-armsleeves-white-fishnet-medium": ["casual"],
  "v0rt3x-armsleeves-white-fishnet-small": ["casual"],
  "v0rt3x-stockings-black-fishnet-large": ["casual"],
  "v0rt3x-stockings-black-fishnet-medium": ["casual"],
  "v0rt3x-stockings-black-fishnet-small": ["casual"],
  "v0rt3x-stockings-white-fishnet-large": ["casual"],
  "v0rt3x-stockings-white-fishnet-medium": ["casual"],
  "v0rt3x-stockings-white-fishnet-small": ["casual"],
  "wolgade-female-panties-01": ["casual"],
  "wolgade-female-top-01": ["casual"],
  "elvs-bow-bottom-panty": ["casual"],
  "elvs-bow-front-bra": ["casual"],
  "elvs-crude-bootyshorts": ["casual"],
  "elvs-lace-panty": ["casual"],
  "jaldmic-stockings": ["casual"],
  "mindfront-bikini-01": ["casual"],
  "punkduck-babydoll": ["casual"],
  "punkduck-bandeau-bikini-bra": ["casual"],
  "punkduck-bandeau-bikini-slip": ["casual"],
  "punkduck-bandeau-bra": ["casual"],
  "punkduck-bikini02-bra": ["casual"],
  "punkduck-bikini02-slip": ["casual"],
  "punkduck-brazilian-bikini-bra": ["casual"],
  "punkduck-brazilian-bikini-slip": ["casual"],
  "punkduck-french-lingerie-bra": ["casual"],
  "punkduck-french-lingerie-mini-briefs": ["casual"],
  "punkduck-french-lingerie-stockings": ["casual"],
  "punkduck-french-lingerie-suspender-belt": ["casual"],
  "punkduck-french-lingerie-thong": ["casual"],
  "punkduck-frill-bikini-bottom": ["casual"],
  "punkduck-frill-bikini-top": ["casual"],
  "punkduck-sport-bra": ["casual"],
  "punkduck-sport-briefs": ["casual"],
  "punkduck-string-2": ["casual"],
  "punkduck-string-4": ["casual"],
  "punkduck-string-5": ["casual"],
  "punkduck-teddy-erotic-lingerie": ["casual"],
  "punkduck-transparent-bra": ["casual"],
  "elvs-all-tied-up-bikini": ["casual"],
  "elvs-bandeau-swimwear-top-1": ["casual"],
  "elvs-camisole1": ["casual"],
  "elvs-swimwear-micro-shorts": ["casual"],
  "elvs-vintage-swimwear1-50s-strapless": ["casual"],
  "joepal-plain-bra": ["casual"],
  "mindfront-f-one-piece-swimsuit-01": ["casual"],
  "punkduck-female-strapless-bodysuit": ["casual"],
  "punkduck-halterneck-romper": ["casual"],
  "punkduck-one-piece-bikini01": ["casual"],
  "punkduck-shapewear": ["casual"],
  "joepal-crude-high-socks": ["casual"],
  "joepal-crude-low-socks": ["casual"],
  "toigo-lace-frill-socks": ["casual"],
  "toigo-leg-warmer-socks": ["casual"],
  "goth-jacket": ["street", "glam"],
  waistcoat: ["casual", "glam"],
  "scrub-pants": ["casual", "sporty"],
  "swim-jammers": ["sporty", "summer"],
  "denim-mini": ["casual", "summer"],
  "plaid-mini": ["street", "casual"],
  "brown-mini": ["casual", "street"],
  "bikini-bottom-one": ["summer"],
  leotard: ["sporty", "glam"],
  "lifeguard-swimsuit": ["sporty", "summer"],
  "wrestling-singlet": ["sporty"],
  coveralls: ["casual", "street"],
  "santa-dress": ["festive", "winter"],
  "vintage-sweater-dress": ["casual", "winter"],
  "long-sleeve-bodysuit": ["street", "glam"],
  "square-neck-bodysuit": ["glam", "street"],
  "short-sleeve-bodysuit": ["sporty", "street"],
  "gloved-bodysuit": ["street", "festive"],
  "high-neck-bodysuit": ["street", "sporty"],
  "cap-sleeve-bodysuit": ["sporty", "street"],
  "crew-neck-bodysuit": ["street", "glam"],
  "tee-and-shorts-set": ["sporty", "casual"],
  "pajama-set": ["casual", "winter"],
  tights: ["casual", "glam"],
  "sheer-tights": ["glam", "formal"],
  "fishnet-tights": ["glam", "street"],
  "crew-socks": ["casual", "sporty"],
  "knee-socks": ["street", "sporty"],
  "leg-warmers": ["street", "sporty"],
  cloche: ["glam", "formal"],
  "newsboy-cap": ["casual", "street"],
  "baseball-cap": ["street", "sporty"],
  beanie: ["casual", "street"],
  "bucket-hat": ["casual", "street"],
  "patrol-cap": ["casual", "street"],
  headscarf: ["casual", "formal"],
  "hijab-wrap": ["casual", "formal"],
  "sun-visor": ["sporty"],
  beret: ["casual", "formal"],
  "sun-hat": ["casual"],
  "cowboy-hat": ["casual", "street"],
  "shoulder-bag": ["casual", "street", "glam"],
  handbag: ["casual", "formal", "glam"],
  "shopping-bag": ["casual", "street"],
  clutch: ["glam", "summer", "formal"],
  tote: ["casual", "summer"],
  "top-handle": ["formal", "glam"],
  "bowl-bag": ["casual", "summer", "festive"],
  hobo: ["casual", "street"],
  "box-bag": ["summer", "glam"],
  "basket-bag": ["summer", "casual"],
  briefcase: ["formal"],
  duffel: ["sporty", "street"],
  classic: ["casual", "formal"],
  skinny: ["formal", "glam"],
  western: ["casual", "street"],
  studded: ["street"],
  "o-ring": ["casual", "street"],
  braided: ["casual", "summer"],
  chain: ["glam", "festive"],
  sash: ["formal", "glam"],
  "knit-scarf": ["winter", "casual"],
  "infinity-scarf": ["winter", "street"],
  neckerchief: ["glam", "summer"],
  "skinny-scarf": ["glam", "street"],
  "wrap-scarf": ["formal", "winter"],
};

/** The saved outfit and character limits, and the longest name. */
export const MAX_OUTFITS = 12;
export const MAX_LOOKS = 12;
export const MAX_NAME = 24;

/** Clothing put away: a name and its wear code (wardrobe.ts). */
export type SavedOutfit = { name: string; wear: string };

/** A snapshot of every customization, independent of clothing-only outfits. */
export type SavedLook = {
  name: string;
  look: Look;
  body: BodyShape;
  swim: SwimLook;
};

/** What the player keeps in the closet between sessions. */
export type ClosetSave = {
  favorites: string[];
  outfits: SavedOutfit[];
  looks?: SavedLook[];
};

export const NO_CLOSET: ClosetSave = { favorites: [], outfits: [] };

/** How to narrow a closet item list; leave a field out to skip it. */
export type ClosetFilter = {
  query?: string;
  style?: Style | undefined;
  color?: ColorFamily | undefined;
  favoritesOnly?: boolean;
};

/** Storage key for a favorite item. Garments stay unprefixed for save compatibility. */
export function favoriteKey(category: ClosetCategory, id: string): string {
  return category === "garment" ? id : `${category}:${id}`;
}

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

function isCategory(cat: string): cat is Exclude<ClosetCategory, "garment"> {
  // own keys only: "constructor" or "toString" from a tampered save is not a category
  return Object.hasOwn(CATEGORY_ITEMS, cat);
}

function isValidFavorite(key: string): boolean {
  if (garment(key)) return true;
  const idx = key.indexOf(":");
  if (idx <= 0) return false;
  const cat = key.slice(0, idx);
  const id = key.slice(idx + 1);
  if (cat === "garment" || !isCategory(cat)) return false;
  return CATEGORY_ITEMS[cat].some((item) => item.id === id);
}

/** Classify a hex color into a coarse color family for filtering. */
export function colorFamilyOf(hex: string): ColorFamily {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "neutral";
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  // very dark but vividly warm (#4c2600) is a deep brown, not black
  const deepBrown = l >= 0.1 && d >= 0.25 && h >= 5 && h < 35;
  if (l < 0.16 && !deepBrown) return "black";
  if (l > 0.88 && d < 0.12) return "white";
  if (d < 0.14) return l > 0.62 ? "silver" : "neutral";
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  if (s < 0.2) return "neutral";
  // warm hues: dark (any saturation) or muted ones are brown (browns, nudes,
  // terracotta), vivid light ones are orange (peach, coral, tangerine); the
  // rest of the warm band falls through to red, pink and gold below
  if (h >= 5 && h < 35) {
    if (l < 0.3 || (s < 0.7 && l < 0.7)) return "brown";
    if (s >= 0.7 && l <= 0.75 && (l > 0.55 || h >= 20)) return "orange";
  }
  if (h < 20 || h >= 340) return l > 0.65 ? "pink" : "red";
  if (h < 55) return "gold";
  if (h < 165) return "green";
  if (h < 255) return "blue";
  if (h < 305) return "purple";
  // near-black plums read as purple, not pink
  return h < 340 && l < 0.3 ? "purple" : "pink";
}

function itemStyles(category: ClosetCategory, id: string): readonly Style[] {
  if (category === "garment") {
    const g = garment(id);
    return g ? GARMENT_STYLES[g.id] : [];
  }
  if (category === "bindi") return ["cultural", "festive", "glam"];
  if (category === "piercing") return ["street", "glam"];
  if (category === "shoe") {
    if (id.includes("heel") || id.includes("pump")) return ["glam", "formal"];
    if (id.includes("boot")) return ["street", "winter"];
    if (id.includes("sandal") || id.includes("slide"))
      return ["casual", "summer"];
    return ["casual", "sporty"];
  }
  if (category === "glasses") return ["casual", "street"];
  if (category === "hearing") return ["casual"];
  if (category === "jewelry") {
    const piece = JEWELRY.find((p) => p.id === id);
    return piece ? JEWELRY_STYLES[piece.id] : [];
  }
  return ["glam", "casual"];
}

/** Filter any closet category by search query, style, color, and favorites. */
export function filterClosetItems<
  T extends { id: string; label: string; color?: string; swatch?: string },
>(
  category: ClosetCategory,
  items: readonly T[],
  { query = "", style, color, favoritesOnly = false }: ClosetFilter,
  favorites: readonly string[],
): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = items.filter((item) => {
    const key = favoriteKey(category, item.id);
    if (!words.every((w) => item.label.toLowerCase().includes(w))) return false;
    if (style && !itemStyles(category, item.id).includes(style)) return false;
    // eyeshadows keep their hex in the id; catalogs with no color (garments,
    // shoes, glasses, bindis, hearing aids, piercings) skip the color filter
    const hex =
      item.color ?? item.swatch ?? (item.id.startsWith("#") ? item.id : null);
    if (color && hex && colorFamilyOf(hex) !== color) return false;
    if (favoritesOnly && !favorites.includes(key)) return false;
    return true;
  });
  const first = matches.filter((item) =>
    favorites.includes(favoriteKey(category, item.id)),
  );
  return [
    ...first,
    ...matches.filter(
      (item) => !favorites.includes(favoriteKey(category, item.id)),
    ),
  ];
}

/** The garments matching the filter: every word of the query inside the
 * label, the style if one is picked, favorites only on request. Favorites
 * come first; the rest keep the order given. */
export function filterGarments(
  garments: readonly Garment[],
  filter: ClosetFilter,
  favorites: readonly string[],
): Garment[] {
  return filterClosetItems("garment", garments, filter, favorites);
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
