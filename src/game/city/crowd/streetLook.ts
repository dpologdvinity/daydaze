// How a city pedestrian is dressed: a coherent outfit from the wardrobe's own
// garments (a `wear` code), hair from the doll's hair list and shoes, all
// picked from weighted real-street combinations and fixed per pedestrian
// number, so every client sees the same person. Pure; pedestrians.ts calls
// streetLook once per walker, budget.ts prices the dearest one it can make.
//
// Every garment, hair and shoe has its far twin's cost in LO_COST (checked
// against the shipped files by budget.test.ts): a look over the cap in
// PED_DOLL_TRIS or PED_DOLL_CALLS is drawn again, so the low tier's budget
// holds for any walker.
import { mix } from "../../dance/idlePlan.ts";
import { FAR_EYE_CALLS, FAR_EYE_TRIANGLES } from "../../avatar/farEyes.ts";
import {
  BEARDS,
  DEFAULT_LOOK,
  hairModelOf,
  SKINS,
  type HairStyle,
  type Look,
  type Shoe,
} from "../../avatar/look.ts";
import {
  encodeWear,
  liningOf,
  type GarmentId,
  type Slot,
  type Wear,
  type Worn,
} from "../../avatar/wardrobe.ts";

/** A fixed pseudo-random value in 0..1 per (i, k): a stateless hash of walker
 * number `i` and die number `k`, so the same walker rolls the same on every
 * client. */
export function rand(i: number, k: number): number {
  const x = Math.sin(i * 91.7 + k * 47.3) * 24634.6345;
  return x - Math.floor(x);
}

/** A pool row: an id and its relative weight (not a percentage). */
type Entry<T> = readonly [id: T, weight: number];

/** One of `list` by weight, for `r` in 0..1. */
function weighted<T>(list: readonly Entry<T>[], r: number): T {
  const total = list.reduce((n, [, w]) => n + w, 0);
  let at = r * total;
  for (const [id, w] of list) {
    at -= w;
    if (at < 0) return id;
  }
  const last = list[list.length - 1];
  if (!last) throw new Error("empty pool");
  return last[0];
}

// ----------------------------------------------------------------- colors

/** What people on a real street wear: blacks, navies, grays, whites, denim,
 * the odd olive, rust or burgundy; the wardrobe's bright dyes stay in the
 * shops (OUTFIT_COLORS). The first colors are repeated: they are commonest. */
export const STREET_COLORS: readonly string[] = [
  "#141018",
  "#1c2233",
  "#3a5a8a",
  "#4a4a4f",
  "#8a8d92",
  "#e8e2d6",
  "#f2e6c8",
  "#6b7a2a",
  "#b5502a",
  "#6a1a2a",
  "#141018",
  "#2a2f3a",
];
/** The occasional accent: a muted pop of color, never a neon. */
const ACCENTS: readonly string[] = [
  "#c9962a",
  "#2f5a3d",
  "#d9a3a8",
  "#7fa8d6",
  "#b0242a",
  "#9a86c4",
  "#b89a6e",
];
/** Denim washes, darkest and blackest commonest. */
const DENIM: readonly Entry<string>[] = [
  ["#3a5a8a", 4],
  ["#26334d", 3],
  ["#141018", 4],
  ["#6f8fb8", 2],
  ["#4a4a4f", 1],
  ["#e8e2d6", 1],
];
/** Shorts are never black: that reads as underwear on a street. */
const SHORTS_COLORS: readonly Entry<string>[] = [
  ["#3a5a8a", 3],
  ["#6f8fb8", 3],
  ["#26334d", 1],
  ["#9a8a64", 2],
  ["#6b7a2a", 1],
  ["#8a8d92", 1.5],
  ["#e8e2d6", 1],
];
/** Trousers that are not jeans: the neutrals. */
const TROUSER_COLORS: readonly Entry<string>[] = [
  ["#141018", 5],
  ["#2a2f3a", 3],
  ["#1c2233", 3],
  ["#4a4a4f", 2],
  ["#8a8d92", 1],
  ["#e8e2d6", 1.5],
  ["#9a8a64", 1.5],
  ["#6b7a2a", 1],
  ["#5a4636", 1],
];

/** Hair shades people actually have, commonest first and repeated by
 * weight: blacks, dark browns, browns, dark blond, a little gray. No dyes
 * (those stay in the salon). */
export const NATURAL_HAIR: readonly string[] = [
  "#15100e",
  "#15100e",
  "#2b1b12",
  "#2b1b12",
  "#2b1b12",
  "#4a2f1f",
  "#4a2f1f",
  "#6b4a2e",
  "#8c6a3d",
  "#a0865a",
  "#8e8c88",
  "#b9b7b1",
];
/** The few dyed heads on a street. */
const DYED_HAIR: readonly string[] = [
  "#ff4fb3",
  "#7b4dff",
  "#3a6bff",
  "#f1d78f",
  "#ff8a3d",
  "#c0c0c8",
];

// ----------------------------------------------------------------- garments

// Weighted garment pools. `_W` is the feminine street mix, `M_` the masculine,
// `RUN_` what joggers wear; a weight is a relative chance, and the ids are the
// wardrobe's garment ids (avatar/wardrobe.ts).
/** One of `list` for a 0..1 roll `r`, uniformly. */
const pickOf = <T>(list: readonly T[], r: number): T =>
  list[Math.min(list.length - 1, Math.floor(r * list.length))];

const PANTS_W: readonly Entry<GarmentId>[] = [
  ["skinny-jeans", 6],
  ["straight-jeans", 3],
  ["mom-jeans", 3],
  ["slacks", 2],
  ["wool-pants", 1],
  ["simple-pants", 1],
  ["tight-pants", 1.5],
  ["leggings", 1.5],
  ["joggers", 1.5],
  ["cargos", 1],
  ["track-pants", 0.5],
];
const SKIRTS_W: readonly Entry<GarmentId>[] = [
  ["denim-skirt", 3],
  ["pleated-skirt", 2],
  ["mini-skirt-one", 1],
  ["mini-skirt-two", 1],
  ["black-mini", 2],
  ["fitted-pencil-skirt", 2],
  ["pencil-skirt", 1],
  ["midi-skirt", 2],
  ["full-maxi-skirt", 1],
  ["plaid-mini", 1],
  ["kiki-skirt", 1],
  ["asymmetrical-skirt", 0.5],
  ["denim-mini", 1],
];
const SHORTS_W: readonly Entry<GarmentId>[] = [
  ["denim-shorts", 3],
  ["jean-shorts", 2],
  ["cutoff-shorts", 1],
  ["grey-shorts", 1],
  ["lara-shorts", 1],
];
const DRESSES_W: readonly Entry<GarmentId>[] = [
  ["sundress", 3],
  ["cocktail-dress", 1],
  ["sixties-dress", 0.5],
  ["halter-dress", 1],
  ["mini-dress-one", 2],
  ["mini-dress-two", 2],
  ["midi-halter-dress", 1],
  ["fashion-dress", 1.5],
  ["vintage-sweater-dress", 1.5],
  ["high-neck-dress", 1.5],
  ["puff-sleeve-maxi", 1],
  ["romper", 1.5],
  ["ruffle-sundress", 1],
  ["tube-dress", 0.5],
  ["skater-dress", 1],
  ["overalls", 1],
];
const TOPS_W: readonly Entry<GarmentId>[] = [
  ["tee", 5],
  ["classic-tee", 4],
  ["plain-tee", 4],
  ["scoop-tee", 2],
  ["crop-tee", 2],
  ["boat-neck-tee", 2],
  ["baby-tee", 1],
  ["racer-tank", 3],
  ["spaghetti-tank", 2],
  ["ribbed-tank", 2],
  ["lara-tank", 1],
  ["camisole", 2],
  ["v-neck-top", 2],
  ["fitted-top", 2],
  ["basic-top", 2],
  ["blouse", 3],
  ["peasant-blouse", 1],
  ["gingham-blouse", 1],
  ["puff-sleeve-top", 1],
  ["tie-front-shirt", 2],
  ["short-sleeve-blouse", 2],
  ["cold-shoulder-top", 1],
  ["button-up", 2],
  ["striped-shirt", 2],
  ["polo", 1],
  ["denim-shirt", 1],
  ["knit-sweater", 3],
  ["cable-sweater", 2],
  ["fisherman-sweater", 1],
  ["mock-neck-top", 2],
  ["turtleneck", 2],
  ["slouchy-sweatshirt", 2],
  ["cropped-hoodie", 2],
  ["zip-hoodie", 1],
  ["striped-long-sleeve", 1],
  ["team-tee", 1],
];
const OUTER_W: readonly Entry<GarmentId>[] = [
  ["denim-jacket", 3],
  ["moto-jacket", 2],
  ["bomber", 2],
  ["blazer", 2],
  ["long-cardigan", 2],
  ["nordic-cardigan", 0.5],
  ["hooded-cardigan", 1],
  ["track-jacket", 1],
  ["windbreaker", 1],
  ["double-breasted-blazer", 1],
  ["waistcoat", 0.5],
];
/** Coats too heavy to wear with shorts or a summer dress. */
const HEAVY_W: readonly Entry<GarmentId>[] = [
  ["puffer", 3],
  ["duffle-coat", 1],
  ["shearling-coat", 1],
  ["quilted-puffer", 0.5],
];

const M_TOPS_W: readonly Entry<GarmentId>[] = [
  ["tee", 5],
  ["classic-tee", 4],
  ["plain-tee", 5],
  ["white-tee", 3],
  ["polo", 3],
  ["button-up", 4],
  ["striped-shirt", 2],
  ["denim-shirt", 1.5],
  ["football-jersey", 1],
  ["team-tee", 1],
  ["knit-sweater", 2],
  ["cable-sweater", 1],
  ["fisherman-sweater", 1],
  ["turtleneck", 1],
  ["slouchy-sweatshirt", 3],
  ["zip-hoodie", 2],
  ["basic-top", 1],
  ["striped-long-sleeve", 1],
  ["v-neck-top", 1],
];
const M_PANTS_W: readonly Entry<GarmentId>[] = [
  ["straight-jeans", 7],
  ["skinny-jeans", 3],
  ["slacks", 2.5],
  ["wool-pants", 1],
  ["cargos", 1.5],
  ["joggers", 2],
  ["track-pants", 1],
  ["simple-pants", 1],
];
const M_SHORTS_W: readonly Entry<GarmentId>[] = [
  ["jean-shorts", 2],
  ["denim-shorts", 1],
  ["cutoff-shorts", 1],
];
const M_OUTER_W: readonly Entry<GarmentId>[] = [
  ["denim-jacket", 3],
  ["bomber", 2],
  ["moto-jacket", 1.5],
  ["track-jacket", 1],
  ["varsity-jacket", 1],
  ["blazer", 1.5],
  ["double-breasted-blazer", 0.5],
  ["windbreaker", 1],
  ["nordic-cardigan", 0.3],
];
const M_HEAVY_W: readonly Entry<GarmentId>[] = [
  ["puffer", 3],
  ["duffle-coat", 1],
  ["shearling-coat", 1],
];

/** A run: a sport top over shorts or leggings. */
const RUN_TOPS_W: readonly Entry<GarmentId>[] = [
  ["racer-tank", 3],
  ["sport-crop", 3],
  ["cropped-hoodie", 1],
  ["fitted-top", 1],
  ["tee", 1],
];
const RUN_BOTTOMS_W: readonly Entry<GarmentId>[] = [
  ["bike-shorts", 3],
  ["leggings", 3],
  ["tight-pants", 2],
  ["grey-shorts", 1],
  ["joggers", 1],
];
const M_RUN_TOPS_W: readonly Entry<GarmentId>[] = [
  ["tee", 2],
  ["racer-tank", 2],
  ["cutoff-tee", 1],
  ["team-tee", 1],
];
const M_RUN_BOTTOMS_W: readonly Entry<GarmentId>[] = [
  ["grey-shorts", 3],
  ["joggers", 3],
  ["track-pants", 2],
];

const TIGHTS_W: readonly Entry<GarmentId>[] = [
  ["tights", 6],
  ["sheer-tights", 2],
  ["knee-socks", 1],
  ["crew-socks", 1],
];

/** Garments whose cloth people choose: [fabric, chance]. A fabric is the
 * garment's own weave under its color, so only where it reads right. */
const FABRIC_ON: Partial<Record<GarmentId, readonly [string, number]>> = {
  "skinny-jeans": ["denim", 0.7],
  "straight-jeans": ["denim", 0.7],
  "mom-jeans": ["denim", 0.7],
  "denim-shorts": ["denim", 0.8],
  "jean-shorts": ["denim", 0.8],
  "cutoff-shorts": ["denim", 0.8],
  "denim-skirt": ["denim", 0.85],
  "denim-mini": ["denim", 0.85],
  "denim-jacket": ["denim", 0.5],
  "denim-shirt": ["denim", 0.5],
  "moto-jacket": ["leather", 0.6],
  tee: ["cotton", 0.45],
  "classic-tee": ["cotton", 0.45],
  "plain-tee": ["cotton", 0.45],
  "scoop-tee": ["cotton", 0.45],
  "crop-tee": ["cotton", 0.45],
  "boat-neck-tee": ["cotton", 0.45],
  "white-tee": ["cotton", 0.45],
  "knit-sweater": ["knit", 0.6],
  "cable-sweater": ["knit", 0.6],
  "fisherman-sweater": ["knit", 0.6],
  turtleneck: ["knit", 0.6],
  "mock-neck-top": ["knit", 0.5],
  "long-cardigan": ["knit", 0.6],
  "nordic-cardigan": ["knit", 0.6],
  "hooded-cardigan": ["knit", 0.6],
  "slouchy-sweatshirt": ["cotton", 0.4],
  "zip-hoodie": ["cotton", 0.4],
  "button-up": ["cotton", 0.4],
  polo: ["cotton", 0.4],
  slacks: ["cotton", 0.3],
  "wool-pants": ["tweed", 0.2],
  blazer: ["tweed", 0.2],
  "double-breasted-blazer": ["tweed", 0.2],
  sundress: ["cotton", 0.3],
  "pleated-skirt": ["cotton", 0.3],
  "midi-skirt": ["cotton", 0.3],
};
/** A rarer print on a garment that suits it: [fabric, chance]. Tie-dye and
 * camo are never picked: a street has one in a hundred of either. */
const PRINT_ON: Partial<Record<GarmentId, readonly [string, number]>> = {
  "button-up": ["plaid", 0.12],
  sundress: ["floral", 0.15],
  "ruffle-sundress": ["floral", 0.2],
  "fashion-dress": ["polka", 0.1],
  "pleated-skirt": ["plaid", 0.1],
};

// ----------------------------------------------------------------- shoes

const SHOES_W: readonly Entry<Shoe>[] = [
  ["sneakers", 3],
  ["low-top-sneakers", 3],
  ["chunky-sneakers", 2],
  ["running-shoes", 1],
  ["tennis-shoes", 1],
  ["loafers", 1],
  ["mary-janes", 0.7],
  ["ballet-flats", 2],
  ["ankle-boots", 2],
  ["platforms", 1],
  ["flip-flops", 1],
  ["slingback-heels", 0.7],
  ["stiletto-booties", 0.7],
  ["block-heel-boots", 1],
  ["riding-boots", 1],
  ["knee-high-boots", 0.7],
];
const M_SHOES_W: readonly Entry<Shoe>[] = [
  ["sneakers", 4],
  ["low-top-sneakers", 3],
  ["running-shoes", 1],
  ["tennis-shoes", 1],
  ["chunky-sneakers", 1],
  ["loafers", 1],
  ["oxfords", 0.8],
  ["ankle-boots", 1],
  ["biker-boots", 1],
  ["winter-boots", 0.5],
  ["flip-flops", 0.6],
];
/** Open or light shoes that need bare, warm legs. */
const WARM_SHOES: readonly Shoe[] = ["flip-flops"];
/** Dress shoes for a suit. */
const SUIT_SHOES_W: readonly Entry<Shoe>[] = [
  ["oxfords", 3],
  ["loafers", 2],
  ["monk-straps", 1],
];

// ----------------------------------------------------------------- hair

const HAIR_W: readonly Entry<HairStyle>[] = [
  ["pony-bangs", 4],
  ["high-pony", 1.5],
  ["low-pony", 2],
  ["slick-pony", 1.5],
  ["half-up-pony", 2],
  ["buns", 1.5],
  ["messy-bun", 2],
  ["low-bun", 2],
  ["messy-top-bun", 2],
  ["claw-clip", 3],
  ["top-knot", 1],
  ["bob", 3],
  ["blunt-bob", 1.5],
  ["lob", 2],
  ["italian-bob", 1.5],
  ["french-bob", 1],
  ["collarbone-lob", 2],
  ["sidebob", 1],
  ["waves", 3],
  ["long-waves", 3],
  ["long-straight", 3],
  ["long-curly", 2],
  ["mid-straight", 3],
  ["mid-wavy", 3],
  ["mid-curly", 2],
  ["layered-long", 3.5],
  ["wolf-cut", 1],
  ["bixie", 1],
  ["curtains", 1.5],
  ["pixie", 1],
  ["shag", 1],
  ["afro", 1.5],
  ["puffs", 1],
  ["coils", 1],
  ["twist-out", 1],
  ["bantu-knots", 0.5],
  ["cornrows", 1],
  ["two-braids", 1.5],
  ["knotless", 2],
  ["knotless-waist", 1],
  ["jumbo-box", 1],
  ["goddess", 1.5],
  ["braid-pony", 1],
  ["fishtail", 1.5],
  ["rapunzel", 0.5],
  ["short-curls", 1],
  ["short-locs", 1.5],
  ["sleek-side", 1],
  ["mermaid", 0.5],
  ["edges", 0.5],
  ["buzz", 0.5],
  ["head-wrap", 1],
  ["hijab", 2.5],
];
const M_HAIR_W: readonly Entry<HairStyle>[] = [
  ["crop", 3],
  ["textured", 3],
  ["swept", 2],
  ["fringe", 2],
  ["buzz", 2.5],
  ["shaved-sides", 2],
  ["quiff", 1.5],
  ["side-part", 3],
  ["tousled", 2],
  ["messy-curls", 1.5],
  ["crew", 2.5],
  ["mop", 1],
  ["pompadour", 1],
  ["spiky-crop", 0.5],
  ["ivy-league", 2],
  ["slick-back", 1.5],
  ["man-bun", 1.5],
  ["short-locs", 1.5],
  ["short-curls", 1.5],
  ["coils", 1],
  ["edges", 1],
  ["cornrows", 0.7],
  ["messy-fringe", 1],
  ["curtains", 1],
  ["bald", 2],
];
/** The hair each build wears, for tests and the closet's street presets. */
export const WOMEN_HAIR: readonly HairStyle[] = HAIR_W.map(([id]) => id);
/** The masculine street hair styles. */
export const MEN_HAIR: readonly HairStyle[] = M_HAIR_W.map(([id]) => id);
/** Head coverings tint with a cloth color, not a hair color. */
const COVERINGS: readonly HairStyle[] = ["hijab", "head-wrap"];

// ----------------------------------------------------------------- cost

/** The far twin of a part, drawn past 4.6 m: its triangles and draw calls,
 * the larger of the feminine and masculine files. Keys are `<slot>:<id>`,
 * `hair:<id>` and `shoes:<id>`; budget.test.ts checks them against the files. */
export const LO_COST: Readonly<
  Record<string, { tris: number; parts: number }>
> = {
  "bag:briefcase": { tris: 1001, parts: 2 },
  "bottom:asymmetrical-skirt": { tris: 548, parts: 1 },
  "top:baby-tee": { tris: 326, parts: 1 },
  "top:basic-top": { tris: 900, parts: 1 },
  "bottom:bike-shorts": { tris: 162, parts: 1 },
  "bottom:bikini-bottom-one": { tris: 1112, parts: 1 },
  "bottom:black-mini": { tris: 260, parts: 1 },
  "outer:blazer": { tris: 1429, parts: 1 },
  "top:blouse": { tris: 692, parts: 1 },
  "top:boat-neck-tee": { tris: 664, parts: 1 },
  "outer:bomber": { tris: 944, parts: 1 },
  "top:button-up": { tris: 1083, parts: 1 },
  "top:cable-sweater": { tris: 504, parts: 1 },
  "top:camisole": { tris: 987, parts: 1 },
  "bottom:cargos": { tris: 368, parts: 1 },
  "top:classic-tee": { tris: 540, parts: 1 },
  "dress:cocktail-dress": { tris: 680, parts: 1 },
  "top:cold-shoulder-top": { tris: 892, parts: 1 },
  "legwear:crew-socks": { tris: 142, parts: 1 },
  "top:crop-tee": { tris: 512, parts: 1 },
  "top:cropped-hoodie": { tris: 470, parts: 1 },
  "bottom:cutoff-shorts": { tris: 642, parts: 1 },
  "top:cutoff-tee": { tris: 262, parts: 1 },
  "outer:denim-jacket": { tris: 1396, parts: 1 },
  "bottom:denim-mini": { tris: 146, parts: 1 },
  "top:denim-shirt": { tris: 1658, parts: 1 },
  "bottom:denim-shorts": { tris: 592, parts: 1 },
  "bottom:denim-skirt": { tris: 312, parts: 1 },
  "outer:double-breasted-blazer": { tris: 640, parts: 1 },
  "outer:duffle-coat": { tris: 1658, parts: 1 },
  "dress:fashion-dress": { tris: 360, parts: 1 },
  "top:fisherman-sweater": { tris: 832, parts: 1 },
  "bottom:fitted-pencil-skirt": { tris: 910, parts: 1 },
  "top:fitted-top": { tris: 430, parts: 1 },
  "top:football-jersey": { tris: 664, parts: 1 },
  "bottom:full-maxi-skirt": { tris: 1168, parts: 1 },
  "top:gingham-blouse": { tris: 344, parts: 1 },
  "bottom:grey-shorts": { tris: 208, parts: 1 },
  "dress:halter-dress": { tris: 786, parts: 1 },
  "dress:high-neck-dress": { tris: 430, parts: 1 },
  "outer:hooded-cardigan": { tris: 2142, parts: 1 },
  "bottom:jean-shorts": { tris: 140, parts: 1 },
  "bottom:joggers": { tris: 688, parts: 1 },
  "bottom:kiki-skirt": { tris: 530, parts: 1 },
  "legwear:knee-socks": { tris: 182, parts: 1 },
  "top:knit-sweater": { tris: 524, parts: 1 },
  "bottom:lara-shorts": { tris: 380, parts: 1 },
  "top:lara-tank": { tris: 256, parts: 1 },
  "bottom:leggings": { tris: 1534, parts: 1 },
  "outer:long-cardigan": { tris: 1796, parts: 1 },
  "dress:midi-halter-dress": { tris: 1036, parts: 1 },
  "bottom:midi-skirt": { tris: 1967, parts: 1 },
  "dress:mini-dress-one": { tris: 696, parts: 1 },
  "dress:mini-dress-two": { tris: 719, parts: 1 },
  "bottom:mini-skirt-one": { tris: 344, parts: 1 },
  "bottom:mini-skirt-two": { tris: 520, parts: 1 },
  "top:mock-neck-top": { tris: 520, parts: 1 },
  "bottom:mom-jeans": { tris: 842, parts: 1 },
  "outer:moto-jacket": { tris: 944, parts: 1 },
  "outer:nordic-cardigan": { tris: 520, parts: 1 },
  "dress:overalls": { tris: 1396, parts: 1 },
  "top:peasant-blouse": { tris: 516, parts: 1 },
  "bottom:pencil-skirt": { tris: 144, parts: 1 },
  "bottom:plaid-mini": { tris: 172, parts: 1 },
  "top:plain-tee": { tris: 658, parts: 1 },
  "bottom:pleated-skirt": { tris: 746, parts: 1 },
  "top:polo": { tris: 820, parts: 1 },
  "dress:puff-sleeve-maxi": { tris: 914, parts: 1 },
  "top:puff-sleeve-top": { tris: 642, parts: 1 },
  "outer:puffer": { tris: 640, parts: 1 },
  "outer:quilted-puffer": { tris: 5050, parts: 1 },
  "top:racer-tank": { tris: 334, parts: 1 },
  "top:ribbed-tank": { tris: 236, parts: 1 },
  "dress:romper": { tris: 594, parts: 1 },
  "dress:ruffle-sundress": { tris: 1768, parts: 1 },
  "top:scoop-tee": { tris: 504, parts: 1 },
  "outer:shearling-coat": { tris: 1476, parts: 1 },
  "legwear:sheer-tights": { tris: 930, parts: 1 },
  "top:short-sleeve-blouse": { tris: 368, parts: 1 },
  "bottom:simple-pants": { tris: 250, parts: 1 },
  "dress:sixties-dress": { tris: 580, parts: 1 },
  "dress:skater-dress": { tris: 2158, parts: 1 },
  "bottom:skinny-jeans": { tris: 342, parts: 1 },
  "bottom:slacks": { tris: 678, parts: 1 },
  "top:slouchy-sweatshirt": { tris: 622, parts: 1 },
  "top:spaghetti-tank": { tris: 360, parts: 1 },
  "top:sport-crop": { tris: 344, parts: 1 },
  "bottom:straight-jeans": { tris: 342, parts: 1 },
  "top:striped-long-sleeve": { tris: 1576, parts: 1 },
  "top:striped-shirt": { tris: 616, parts: 1 },
  "top:suit-jacket": { tris: 2466, parts: 1 },
  "bottom:suit-trousers": { tris: 524, parts: 1 },
  "dress:sundress": { tris: 1482, parts: 1 },
  "top:team-tee": { tris: 320, parts: 1 },
  "top:tee": { tris: 504, parts: 1 },
  "top:tie-front-shirt": { tris: 626, parts: 1 },
  "bottom:tight-pants": { tris: 408, parts: 1 },
  "legwear:tights": { tris: 512, parts: 1 },
  "outer:track-jacket": { tris: 944, parts: 1 },
  "bottom:track-pants": { tris: 368, parts: 1 },
  "dress:tube-dress": { tris: 518, parts: 1 },
  "top:turtleneck": { tris: 1317, parts: 1 },
  "top:v-neck-top": { tris: 394, parts: 1 },
  "outer:varsity-jacket": { tris: 1396, parts: 1 },
  "dress:vintage-sweater-dress": { tris: 728, parts: 1 },
  "outer:waistcoat": { tris: 270, parts: 1 },
  "top:white-tee": { tris: 1090, parts: 1 },
  "outer:windbreaker": { tris: 2593, parts: 1 },
  "bottom:wool-pants": { tris: 533, parts: 1 },
  "top:zip-hoodie": { tris: 1760, parts: 1 },
  "hair:waves": { tris: 1463, parts: 2 },
  "hair:pony-bangs": { tris: 1552, parts: 2 },
  "hair:buns": { tris: 1735, parts: 3 },
  "hair:bob": { tris: 1130, parts: 2 },
  "hair:afro": { tris: 1051, parts: 2 },
  "hair:long-straight": { tris: 1144, parts: 2 },
  "hair:long-curly": { tris: 2296, parts: 2 },
  "hair:mid-straight": { tris: 972, parts: 2 },
  "hair:mid-wavy": { tris: 1829, parts: 2 },
  "hair:mid-curly": { tris: 2724, parts: 2 },
  "hair:pixie": { tris: 1727, parts: 2 },
  "hair:mermaid": { tris: 1851, parts: 3 },
  "hair:shag": { tris: 674, parts: 2 },
  "hair:coils": { tris: 2802, parts: 2 },
  "hair:low-pony": { tris: 1731, parts: 2 },
  "hair:top-knot": { tris: 1815, parts: 2 },
  "hair:cornrows": { tris: 1884, parts: 1 },
  "hair:bantu-knots": { tris: 1736, parts: 2 },
  "hair:twist-out": { tris: 2080, parts: 2 },
  "hair:puffs": { tris: 471, parts: 2 },
  "hair:knotless": { tris: 1414, parts: 2 },
  "hair:knotless-waist": { tris: 1192, parts: 2 },
  "hair:jumbo-box": { tris: 766, parts: 2 },
  "hair:goddess": { tris: 1490, parts: 2 },
  "hair:braid-pony": { tris: 1502, parts: 2 },
  "hair:hijab": { tris: 2399, parts: 1 },
  "hair:head-wrap": { tris: 1603, parts: 1 },
  "hair:crop": { tris: 804, parts: 2 },
  "hair:textured": { tris: 871, parts: 2 },
  "hair:swept": { tris: 346, parts: 2 },
  "hair:fringe": { tris: 520, parts: 2 },
  "hair:buzz": { tris: 804, parts: 2 },
  "hair:shaved-sides": { tris: 666, parts: 2 },
  "hair:edges": { tris: 804, parts: 2 },
  "hair:rapunzel": { tris: 1925, parts: 2 },
  "hair:long-waves": { tris: 1336, parts: 2 },
  "hair:fishtail": { tris: 1765, parts: 2 },
  "hair:layered-long": { tris: 2776, parts: 2 },
  "hair:messy-french-braid": { tris: 1775, parts: 2 },
  "hair:spiky-pony": { tris: 2585, parts: 2 },
  "hair:sleek-side": { tris: 2012, parts: 2 },
  "hair:high-pony": { tris: 1434, parts: 3 },
  "hair:textured-low-bun": { tris: 2399, parts: 2 },
  "hair:lob": { tris: 706, parts: 2 },
  "hair:blunt-bob": { tris: 707, parts: 2 },
  "hair:sidebob": { tris: 707, parts: 2 },
  "hair:messy-bun": { tris: 1022, parts: 2 },
  "hair:quiff": { tris: 429, parts: 2 },
  "hair:side-part": { tris: 1432, parts: 3 },
  "hair:tousled": { tris: 1124, parts: 2 },
  "hair:messy-curls": { tris: 1436, parts: 3 },
  "hair:crew": { tris: 828, parts: 2 },
  "hair:slick-back": { tris: 1739, parts: 2 },
  "hair:mop": { tris: 1435, parts: 3 },
  "hair:pompadour": { tris: 1434, parts: 3 },
  "hair:spiky-crop": { tris: 1435, parts: 3 },
  "hair:italian-bob": { tris: 547, parts: 2 },
  "hair:french-bob": { tris: 2084, parts: 2 },
  "hair:wolf-cut": { tris: 1736, parts: 2 },
  "hair:bixie": { tris: 1582, parts: 2 },
  "hair:collarbone-lob": { tris: 850, parts: 2 },
  "hair:claw-clip": { tris: 303, parts: 2 },
  "hair:messy-top-bun": { tris: 1305, parts: 2 },
  "hair:low-bun": { tris: 938, parts: 2 },
  "hair:slick-pony": { tris: 2380, parts: 2 },
  "hair:half-up-pony": { tris: 1002, parts: 2 },
  "hair:two-braids": { tris: 1701, parts: 2 },
  "hair:short-curls": { tris: 1698, parts: 2 },
  "hair:curtains": { tris: 1612, parts: 2 },
  "hair:messy-fringe": { tris: 354, parts: 2 },
  "hair:ivy-league": { tris: 828, parts: 2 },
  "hair:short-locs": { tris: 1691, parts: 2 },
  "hair:man-bun": { tris: 1074, parts: 2 },
  "shoes:sneakers": { tris: 612, parts: 1 },
  "shoes:platforms": { tris: 1286, parts: 1 },
  "shoes:low-top-sneakers": { tris: 372, parts: 1 },
  "shoes:chunky-sneakers": { tris: 796, parts: 1 },
  "shoes:running-shoes": { tris: 558, parts: 1 },
  "shoes:tennis-shoes": { tris: 668, parts: 1 },
  "shoes:loafers": { tris: 694, parts: 1 },
  "shoes:oxfords": { tris: 758, parts: 1 },
  "shoes:monk-straps": { tris: 744, parts: 1 },
  "shoes:mary-janes": { tris: 356, parts: 1 },
  "shoes:ballet-flats": { tris: 751, parts: 1 },
  "shoes:ankle-boots": { tris: 824, parts: 1 },
  "shoes:stiletto-booties": { tris: 758, parts: 1 },
  "shoes:slingback-heels": { tris: 1252, parts: 1 },
  "shoes:block-heel-boots": { tris: 768, parts: 1 },
  "shoes:biker-boots": { tris: 760, parts: 1 },
  "shoes:riding-boots": { tris: 760, parts: 1 },
  "shoes:winter-boots": { tris: 808, parts: 1 },
  "shoes:knee-high-boots": { tris: 696, parts: 1 },
  "shoes:flip-flops": { tris: 702, parts: 1 },
};

/** The far body and its paired eye proxy: every walker wears them. */
export const BODY_LO = {
  tris: 3168 + FAR_EYE_TRIANGLES,
  parts: 1 + FAR_EYE_CALLS,
} as const;
/** The most triangles and draw calls a pedestrian's doll may cost at far
 * range: the body, hair, every garment and the shoes. */
export const PED_DOLL_TRIS = 9_700;
/** The most draw calls (primitives) a pedestrian's far doll may cost. */
export const PED_DOLL_CALLS = 8;

/** What a pedestrian's doll costs at far range, from LO_COST. */
export function dollCost(
  hair: HairStyle,
  wear: Wear,
  shoes: Shoe,
): { tris: number; parts: number } {
  let { tris, parts } = BODY_LO;
  const add = (key: string) => {
    const c = LO_COST[key];
    if (!c) throw new Error(`no far cost for ${key}`);
    tris += c.tris;
    parts += c.parts;
  };
  // archived and salon styles wear another style's model, and cost what it does
  if (hair !== "bald") add(`hair:${hairModelOf(hair)}`);
  for (const [slot, worn] of Object.entries(wear)) add(`${slot}:${worn.id}`);
  // The renderer adds fitted shorts beneath the sundress without saving them.
  const lining = liningOf(wear);
  if (lining) add(`bottom:${lining.id}`);
  add(`shoes:${shoes}`);
  return { tris, parts };
}

// ----------------------------------------------------------------- picking

/** Draws the numbers a look needs, one after another, from walker `i`. */
type Dice = () => number;

/** Whether a garment is denim (jeans, a denim skirt or shorts), for its color pool. */
const isDenim = (id: GarmentId) =>
  id.endsWith("jeans") ||
  [
    "denim-skirt",
    "denim-mini",
    "denim-shorts",
    "jean-shorts",
    "cutoff-shorts",
  ].includes(id);

/** A garment worn: the colors a street wears it in, and its cloth. `bold` is
 * the share of walkers who wear it in an accent color. */
function worn(id: GarmentId, roll: Dice, bold: number): Worn {
  const color = id.endsWith("shorts")
    ? weighted(SHORTS_COLORS, roll())
    : isDenim(id)
      ? weighted(DENIM, roll())
      : bold > roll()
        ? pickOf(ACCENTS, roll())
        : id.includes("trousers") ||
            ["slacks", "wool-pants", "simple-pants"].includes(id)
          ? weighted(TROUSER_COLORS, roll())
          : pickOf(STREET_COLORS, roll());
  const fabric = FABRIC_ON[id];
  const print = PRINT_ON[id];
  const f =
    print && roll() < print[1]
      ? print[0]
      : fabric && roll() < fabric[1]
        ? fabric[0]
        : undefined;
  return f ? { id, color, fabric: f } : { id, color };
}

/** One outfit: its wear, and whether the legs are bare and warm (shorts, a
 * dress or a skirt with no tights), which opens flip-flops. */
function dress(
  man: boolean,
  jogs: boolean,
  roll: Dice,
): { wear: Wear; warm: boolean } {
  const wear: Wear = {};
  let warm = false;
  const set = (slot: Slot, id: GarmentId, bold: number) => {
    wear[slot] = worn(id, roll, bold);
  };
  if (jogs) {
    set("top", weighted(man ? M_RUN_TOPS_W : RUN_TOPS_W, roll()), 0.3);
    const bottom = weighted(man ? M_RUN_BOTTOMS_W : RUN_BOTTOMS_W, roll());
    set("bottom", bottom, 0.1);
    warm = bottom.endsWith("shorts");
    return { wear, warm };
  }
  const kind = roll();
  let heavyOk = true;
  if (man) {
    if (kind < 0.07) {
      // a suit: jacket and trousers in one dark color
      const color = pickOf(
        ["#141018", "#1c2233", "#2a2f3a", "#4a4a4f"],
        roll(),
      );
      wear.top = { id: "suit-jacket", color };
      wear.bottom = { id: "suit-trousers", color };
      return { wear, warm: false };
    }
    set("top", weighted(M_TOPS_W, roll()), 0.1);
    if (kind < 0.2) {
      set("bottom", weighted(M_SHORTS_W, roll()), 0.05);
      warm = true;
      heavyOk = false;
    } else set("bottom", weighted(M_PANTS_W, roll()), 0.04);
  } else if (kind < 0.17) {
    set("dress", weighted(DRESSES_W, roll()), 0.25);
    // a dress bares the legs unless it goes with tights
    warm = true;
  } else {
    set("top", weighted(TOPS_W, roll()), 0.12);
    if (kind < 0.27) {
      set("bottom", weighted(SHORTS_W, roll()), 0.05);
      warm = true;
      heavyOk = false;
    } else if (kind < 0.47) {
      set("bottom", weighted(SKIRTS_W, roll()), 0.06);
      warm = true;
    } else set("bottom", weighted(PANTS_W, roll()), 0.04);
  }
  // about a third add a layer: heavier coats only over long legs
  if (roll() < 0.33) {
    const heavy = heavyOk && !wear.dress && roll() < 0.35;
    const pool = man
      ? heavy
        ? M_HEAVY_W
        : M_OUTER_W
      : heavy
        ? HEAVY_W
        : OUTER_W;
    set("outer", weighted(pool, roll()), 0.06);
    if (heavy) warm = false;
  }
  // skirts and dresses sometimes go with tights or socks
  const skirted = SKIRTS_W.some(([id]) => id === wear.bottom?.id);
  if (!man && (wear.dress || skirted) && roll() < 0.3) {
    set("legwear", weighted(TIGHTS_W, roll()), 0);
    warm = false;
  }
  return { wear, warm };
}

/** The suit's dress shoes, else everyday ones; sandals only on warm legs. */
function shoesFor(
  man: boolean,
  jogs: boolean,
  wear: Wear,
  warm: boolean,
  roll: Dice,
): Shoe {
  if (jogs) return "running-shoes";
  if (wear.top?.id === "suit-jacket") return weighted(SUIT_SHOES_W, roll());
  const pool = (man ? M_SHOES_W : SHOES_W).filter(
    ([id]) => warm || !WARM_SHOES.includes(id),
  );
  return weighted(pool, roll());
}

/** A fixed, plain fallback that always fits the budget. */
const FALLBACK_HAIR: HairStyle = "bob";
const FALLBACK_SHOES: Shoe = "sneakers";
const FALLBACK_WEAR = encodeWear({
  top: { id: "tee", color: "#e8e2d6" },
  bottom: { id: "skinny-jeans", color: "#3a5a8a", fabric: "denim" },
});

/**
 * Pedestrian `i`'s look: a man or a woman (`man`), jogging or strolling, in a
 * coherent outfit from the wardrobe, everyday hair and shoes. Fixed per `i`.
 */
export function streetLook(
  i: number,
  opts: { man: boolean; jogs: boolean; gait: string; commuter?: boolean },
): Look {
  const { man, jogs, gait } = opts;
  // dice 20 and up are this module's: the walker's own (path, speed, skin)
  // use the lower ones in pedestrians.ts
  let k = 20;
  const roll: Dice = () => rand(i, k++);
  const skin = pickOf(SKINS, rand(i, 4)).id;
  const deep = SKINS.findIndex((s) => s.id === skin) >= 12;
  // deep skin goes with the darkest natural hair
  const naturals = deep ? NATURAL_HAIR.slice(0, 5) : NATURAL_HAIR;
  let hair: HairStyle = FALLBACK_HAIR;
  let wear: Wear | null = null;
  let shoes: Shoe = FALLBACK_SHOES;
  for (let tries = 0; tries < 12 && !wear; tries++) {
    const h = weighted(man ? M_HAIR_W : HAIR_W, roll());
    const d = dress(man, jogs, roll);
    const s = shoesFor(man, jogs, d.wear, d.warm, roll);
    const cost = dollCost(h, d.wear, s);
    if (cost.tris <= PED_DOLL_TRIS && cost.parts <= PED_DOLL_CALLS) {
      hair = h;
      wear = d.wear;
      shoes = s;
    }
  }
  const covering = COVERINGS.includes(hair);
  const dyed = roll() < (man ? 0.02 : 0.06);
  const hairColor = covering
    ? pickOf(STREET_COLORS, roll())
    : dyed
      ? pickOf(DYED_HAIR, roll())
      : pickOf(naturals, rand(i, 6));
  if (wear && opts.commuter && rand(i, 16) < 0.65) {
    const withBag: Wear = {
      ...wear,
      bag: { id: "briefcase", color: "#302a28" },
    };
    const cost = dollCost(hair, withBag, shoes);
    if (cost.tris <= PED_DOLL_TRIS && cost.parts <= PED_DOLL_CALLS)
      wear = withBag;
  }
  const encoded = wear ? encodeWear(wear) : FALLBACK_WEAR;
  const top = wear?.top ?? wear?.dress;
  return {
    ...DEFAULT_LOOK,
    skin,
    hairStyle: hair,
    hairColor,
    // the legacy outfit only backs up a wear code that fails to decode
    outfit: man ? "white-tee" : "jeans",
    outfitColor: top?.color ?? "#141018",
    wear: encoded,
    shoes,
    gait,
    ...(man && {
      body: "masculine" as const,
      lips: "lips-bare-balm",
      brows: "brows-sculpted-espresso",
      beard: pickOf(BEARDS, rand(i, 10)).id,
    }),
  };
}

/** A background person's own look, stable even when the sidewalk roster
 * changes size or a route is moved. A group member gets a separate seed. */
export function ambientLook(seed: number, member = 0): Look {
  const i = mix(seed, 40 + member);
  const man = rand(i, 9) < 0.4;
  return streetLook(i, { man, jogs: false, gait: man ? "stride" : "natural" });
}
