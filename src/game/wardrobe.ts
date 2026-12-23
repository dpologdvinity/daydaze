// The mix-and-match wardrobe: every garment by slot, the layering rules, and
// the short wear code a look carries. Each garment is its own doll model
// (`<slot>-<id>.glb`, art/doll/blender/doll_outfits.py); looks from before
// the wardrobe wear their outfit's garments (OUTFIT_WEAR).
import { isColor } from "./color.ts";
import { fabric } from "./fabrics.ts";

/** The whole outfits: closet presets and shop items, each a set of
 * garments (OUTFIT_WEAR) in one color. */
export const OUTFITS = [
  { id: "flares", label: "Crop and flares" },
  { id: "mini", label: "Slip mini" },
  { id: "fur", label: "Faux fur" },
  { id: "jeans", label: "Tee and skinny jeans" },
  { id: "shorts", label: "Tee and denim shorts" },
  { id: "blouse", label: "Blouse and pencil skirt" },
  // Boutique outfits, see shop.ts.
  { id: "tracksuit-y2k", label: "Y2K velour tracksuit" },
  { id: "baby-tee-mini", label: "Baby tee and mini" },
  { id: "sequin-slip", label: "Sequin slip gown" },
  { id: "glam-faux-fur", label: "Glam faux-fur wrap" },
  { id: "corset-maxi", label: "Corset and maxi skirt" },
  { id: "cargo-crop", label: "Tube top and cargos" },
  { id: "sundress", label: "Sundress" },
  { id: "hoodie-bikers", label: "Cropped hoodie and bikers" },
  // menswear, worn by anyone
  { id: "denim-shirt", label: "Denim shirt and jeans", thumbnail: false },
  { id: "striped-shirt", label: "Striped shirt and jeans", thumbnail: false },
  { id: "puffer", label: "Puffer jacket and jeans", thumbnail: false },
  { id: "white-tee", label: "White tee and jeans", thumbnail: false },
  { id: "suit", label: "Suit and tie", thumbnail: false },
  { id: "overalls", label: "Overalls", thumbnail: false },
] as const;

/** One of OUTFITS' ids. */
export type Outfit = (typeof OUTFITS)[number]["id"];

/** Wardrobe slots, from the skin out. A one-piece (`dress`, a dress or a
 * jumpsuit) replaces the top and the bottom; outerwear goes over the top. */
export const SLOTS = [
  "legwear",
  "bottom",
  "top",
  "dress",
  "outer",
  "hat",
  "bag",
  "belt",
  "scarf",
] as const;
export type Slot = (typeof SLOTS)[number];

/** Every garment: its slot, and the old outfit it was split from (whose shop
 * price unlocks it); `from: null` is free to everyone. */
export const GARMENTS = [
  { id: "sport-crop", slot: "top", label: "Sport crop top", from: "flares" },
  { id: "bandeau", slot: "top", label: "Satin bandeau", from: "mini" },
  { id: "tee", slot: "top", label: "Fitted tee", from: "jeans" },
  { id: "scoop-tee", slot: "top", label: "Scoop tee", from: "shorts" },
  { id: "blouse", slot: "top", label: "Blouse", from: "blouse" },
  {
    id: "velour-hoodie",
    slot: "top",
    label: "Velour zip hoodie",
    from: "tracksuit-y2k",
  },
  { id: "baby-tee", slot: "top", label: "Baby tee", from: "baby-tee-mini" },
  { id: "corset", slot: "top", label: "Corset", from: "corset-maxi" },
  { id: "tube-top", slot: "top", label: "Tube top", from: "cargo-crop" },
  {
    id: "cropped-hoodie",
    slot: "top",
    label: "Cropped hoodie",
    from: "hoodie-bikers",
  },
  { id: "denim-shirt", slot: "top", label: "Denim shirt", from: "denim-shirt" },
  {
    id: "striped-shirt",
    slot: "top",
    label: "Striped shirt",
    from: "striped-shirt",
  },
  { id: "white-tee", slot: "top", label: "Crew tee", from: "white-tee" },
  { id: "suit-jacket", slot: "top", label: "Suit jacket", from: "suit" },
  // downloaded tops (art/doll/blender/src/garments.json), free to everyone
  { id: "classic-tee", slot: "top", label: "Classic tee", from: null },
  { id: "lace-tee", slot: "top", label: "Lace tee", from: null },
  { id: "boat-neck-tee", slot: "top", label: "Boat-neck tee", from: null },
  { id: "crop-tee", slot: "top", label: "Cropped tee", from: null },
  { id: "team-tee", slot: "top", label: "Team tee", from: null },
  { id: "football-jersey", slot: "top", label: "Football jersey", from: null },
  { id: "racer-tank", slot: "top", label: "Racerback tank", from: null },
  { id: "giraffe-tank", slot: "top", label: "Giraffe-print tank", from: null },
  {
    id: "spaghetti-tank",
    slot: "top",
    label: "Spaghetti-strap tank",
    from: null,
  },
  { id: "camisole", slot: "top", label: "Camisole", from: null },
  { id: "tie-front-shirt", slot: "top", label: "Tie-front shirt", from: null },
  { id: "puff-sleeve-top", slot: "top", label: "Puff-sleeve top", from: null },
  { id: "polo", slot: "top", label: "Polo shirt", from: null },
  { id: "button-up", slot: "top", label: "Button-up shirt", from: null },
  { id: "barong", slot: "top", label: "Barong tagalog", from: null },
  { id: "gingham-blouse", slot: "top", label: "Gingham blouse", from: null },
  { id: "peasant-blouse", slot: "top", label: "Peasant blouse", from: null },
  { id: "lace-up-blouse", slot: "top", label: "Lace-up blouse", from: null },
  {
    id: "cold-shoulder-top",
    slot: "top",
    label: "Cold-shoulder top",
    from: null,
  },
  { id: "kimona", slot: "top", label: "Kimona blouse", from: null },
  { id: "filipiniana", slot: "top", label: "Filipiniana top", from: null },
  {
    id: "fisherman-sweater",
    slot: "top",
    label: "Fisherman sweater",
    from: null,
  },
  { id: "knit-sweater", slot: "top", label: "Knit sweater", from: null },
  { id: "cable-sweater", slot: "top", label: "Cable-knit sweater", from: null },
  {
    id: "slouchy-sweatshirt",
    slot: "top",
    label: "Slouchy sweatshirt",
    from: null,
  },
  { id: "zip-hoodie", slot: "top", label: "Zip hoodie", from: null },
  { id: "turtleneck", slot: "top", label: "Turtleneck", from: null },
  { id: "bustier", slot: "top", label: "Bustier", from: null },
  { id: "halter-neck-top", slot: "top", label: "Halter-neck top", from: null },
  {
    id: "butterfly-halter",
    slot: "top",
    label: "Butterfly halter",
    from: null,
  },
  {
    id: "handkerchief-top",
    slot: "top",
    label: "Handkerchief top",
    from: null,
  },
  {
    id: "sequin-butterfly-top",
    slot: "top",
    label: "Sequin butterfly top",
    from: null,
  },
  { id: "sequin-halter", slot: "top", label: "Sequin halter", from: null },
  { id: "satin-halter", slot: "top", label: "Satin halter", from: null },
  { id: "sports-bra", slot: "top", label: "Sports bra", from: null },
  { id: "mock-neck-top", slot: "top", label: "Mock-neck top", from: null },
  // fitted community pieces (garments.json), free to everyone
  { id: "bow-camisole", slot: "top", label: "Bow camisole", from: null },
  { id: "satin-bralette", slot: "top", label: "Satin bralette", from: null },
  { id: "fitted-top", slot: "top", label: "Fitted top", from: null },
  {
    id: "high-neck-crop",
    slot: "top",
    label: "High-neck crop top",
    from: null,
  },
  {
    id: "sleeveless-crop",
    slot: "top",
    label: "Sleeveless crop top",
    from: null,
  },
  { id: "lara-tank", slot: "top", label: "Fitted tank", from: null },
  { id: "ladies-tank", slot: "top", label: "Classic tank", from: null },
  { id: "ribbed-tank", slot: "top", label: "Ribbed tank", from: null },
  { id: "v-neck-top", slot: "top", label: "V-neck top", from: null },
  {
    id: "gathered-bandeau",
    slot: "top",
    label: "Gathered bandeau",
    from: null,
  },
  { id: "basic-top", slot: "top", label: "Basic top", from: null },
  { id: "cutoff-tee", slot: "top", label: "Cutoff tee", from: null },
  { id: "plain-tee", slot: "top", label: "Plain tee", from: null },
  { id: "maria-top", slot: "top", label: "Maria top", from: null },
  // more fitted community pieces (garments.json), free to everyone
  {
    id: "short-sleeve-blouse",
    slot: "top",
    label: "Short-sleeve blouse",
    from: null,
  },
  { id: "scrub-top", slot: "top", label: "Scrub top", from: null },
  { id: "camo-tee", slot: "top", label: "Camo tee", from: null },
  {
    id: "striped-long-sleeve",
    slot: "top",
    label: "Striped long sleeve",
    from: null,
  },
  { id: "heart-crop", slot: "top", label: "Heart crop top", from: null },
  {
    id: "fitted-long-sleeve",
    slot: "top",
    label: "Fitted long sleeve",
    from: null,
  },
  { id: "sash-tunic", slot: "top", label: "Sash tunic", from: null },
  { id: "waist-corset", slot: "top", label: "Laced corset", from: null },
  {
    id: "kwnet-at-pantyhose01",
    slot: "bottom",
    label: "Kwnet at pantyhose01",
    from: null,
  },
  {
    id: "marco-105-armsleeve02",
    slot: "top",
    label: "Marco 105 armsleeve02",
    from: null,
  },
  {
    id: "marco-105-stocking01",
    slot: "bottom",
    label: "Marco 105 stocking01",
    from: null,
  },
  {
    id: "marco-105-stocking02",
    slot: "bottom",
    label: "Marco 105 stocking02",
    from: null,
  },
  {
    id: "punkduck-strappy-lace-thong",
    slot: "bottom",
    label: "Punkduck strappy lace thong",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-black-fishnet-large",
    slot: "top",
    label: "V0rt3x armsleeves black fishnet large",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-black-fishnet-medium",
    slot: "top",
    label: "V0rt3x armsleeves black fishnet medium",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-black-fishnet-small",
    slot: "top",
    label: "V0rt3x armsleeves black fishnet small",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-white-fishnet-large",
    slot: "top",
    label: "V0rt3x armsleeves white fishnet large",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-white-fishnet-medium",
    slot: "top",
    label: "V0rt3x armsleeves white fishnet medium",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-white-fishnet-small",
    slot: "top",
    label: "V0rt3x armsleeves white fishnet small",
    from: null,
  },
  {
    id: "v0rt3x-stockings-black-fishnet-large",
    slot: "bottom",
    label: "V0rt3x stockings black fishnet large",
    from: null,
  },
  {
    id: "v0rt3x-stockings-black-fishnet-medium",
    slot: "bottom",
    label: "V0rt3x stockings black fishnet medium",
    from: null,
  },
  {
    id: "v0rt3x-stockings-black-fishnet-small",
    slot: "bottom",
    label: "V0rt3x stockings black fishnet small",
    from: null,
  },
  {
    id: "v0rt3x-stockings-white-fishnet-large",
    slot: "bottom",
    label: "V0rt3x stockings white fishnet large",
    from: null,
  },
  {
    id: "v0rt3x-stockings-white-fishnet-medium",
    slot: "bottom",
    label: "V0rt3x stockings white fishnet medium",
    from: null,
  },
  {
    id: "v0rt3x-stockings-white-fishnet-small",
    slot: "bottom",
    label: "V0rt3x stockings white fishnet small",
    from: null,
  },
  {
    id: "wolgade-female-panties-01",
    slot: "bottom",
    label: "Wolgade female panties 01",
    from: null,
  },
  {
    id: "wolgade-female-top-01",
    slot: "top",
    label: "Wolgade female top 01",
    from: null,
  },
  {
    id: "elvs-bow-bottom-panty",
    slot: "bottom",
    label: "Elvs bow bottom panty",
    from: null,
  },
  {
    id: "elvs-bow-front-bra",
    slot: "top",
    label: "Elvs bow front bra",
    from: null,
  },
  {
    id: "elvs-crude-bootyshorts",
    slot: "bottom",
    label: "Elvs crude bootyshorts",
    from: null,
  },
  {
    id: "elvs-lace-panty",
    slot: "bottom",
    label: "Elvs lace panty",
    from: null,
  },
  {
    id: "jaldmic-stockings",
    slot: "bottom",
    label: "Jaldmic stockings",
    from: null,
  },
  {
    id: "mindfront-bikini-01",
    slot: "top",
    label: "Mindfront bikini 01",
    from: null,
  },
  {
    id: "punkduck-babydoll",
    slot: "dress",
    label: "Punkduck babydoll",
    from: null,
  },
  {
    id: "punkduck-bandeau-bikini-bra",
    slot: "top",
    label: "Punkduck bandeau bikini bra",
    from: null,
  },
  {
    id: "punkduck-bandeau-bikini-slip",
    slot: "bottom",
    label: "Punkduck bandeau bikini slip",
    from: null,
  },
  {
    id: "punkduck-bandeau-bra",
    slot: "top",
    label: "Punkduck bandeau bra",
    from: null,
  },
  {
    id: "punkduck-bikini02-bra",
    slot: "top",
    label: "Punkduck bikini02 bra",
    from: null,
  },
  {
    id: "punkduck-bikini02-slip",
    slot: "bottom",
    label: "Punkduck bikini02 slip",
    from: null,
  },
  {
    id: "punkduck-brazilian-bikini-bra",
    slot: "top",
    label: "Punkduck brazilian bikini bra",
    from: null,
  },
  {
    id: "punkduck-brazilian-bikini-slip",
    slot: "bottom",
    label: "Punkduck brazilian bikini slip",
    from: null,
  },
  {
    id: "punkduck-french-lingerie-bra",
    slot: "top",
    label: "Punkduck french lingerie bra",
    from: null,
  },
  {
    id: "punkduck-french-lingerie-mini-briefs",
    slot: "bottom",
    label: "Punkduck french lingerie mini briefs",
    from: null,
  },
  {
    id: "punkduck-french-lingerie-stockings",
    slot: "bottom",
    label: "Punkduck french lingerie stockings",
    from: null,
  },
  {
    id: "punkduck-french-lingerie-suspender-belt",
    slot: "bottom",
    label: "Punkduck french lingerie suspender belt",
    from: null,
  },
  {
    id: "punkduck-french-lingerie-thong",
    slot: "bottom",
    label: "Punkduck french lingerie thong",
    from: null,
  },
  {
    id: "punkduck-frill-bikini-bottom",
    slot: "bottom",
    label: "Punkduck frill bikini bottom",
    from: null,
  },
  {
    id: "punkduck-frill-bikini-top",
    slot: "top",
    label: "Punkduck frill bikini top",
    from: null,
  },
  {
    id: "punkduck-sport-bra",
    slot: "top",
    label: "Punkduck sport bra",
    from: null,
  },
  {
    id: "punkduck-sport-briefs",
    slot: "bottom",
    label: "Punkduck sport briefs",
    from: null,
  },
  {
    id: "punkduck-string-2",
    slot: "bottom",
    label: "Punkduck string 2",
    from: null,
  },
  {
    id: "punkduck-string-4",
    slot: "bottom",
    label: "Punkduck string 4",
    from: null,
  },
  {
    id: "punkduck-string-5",
    slot: "bottom",
    label: "Punkduck string 5",
    from: null,
  },
  {
    id: "punkduck-teddy-erotic-lingerie",
    slot: "dress",
    label: "Punkduck teddy erotic lingerie",
    from: null,
  },
  {
    id: "punkduck-transparent-bra",
    slot: "top",
    label: "Punkduck transparent bra",
    from: null,
  },
  {
    id: "elvs-all-tied-up-bikini",
    slot: "top",
    label: "Elvs all tied up bikini",
    from: null,
  },
  {
    id: "elvs-bandeau-swimwear-top-1",
    slot: "top",
    label: "Elvs bandeau swimwear top 1",
    from: null,
  },
  { id: "elvs-camisole1", slot: "top", label: "Elvs camisole1", from: null },
  {
    id: "elvs-swimwear-micro-shorts",
    slot: "bottom",
    label: "Elvs swimwear micro shorts",
    from: null,
  },
  {
    id: "elvs-vintage-swimwear1-50s-strapless",
    slot: "top",
    label: "Elvs vintage swimwear1 50s strapless",
    from: null,
  },
  {
    id: "joepal-plain-bra",
    slot: "top",
    label: "Joepal plain bra",
    from: null,
  },
  {
    id: "mindfront-f-one-piece-swimsuit-01",
    slot: "dress",
    label: "Mindfront f one piece swimsuit 01",
    from: null,
  },
  {
    id: "punkduck-female-strapless-bodysuit",
    slot: "dress",
    label: "Punkduck female strapless bodysuit",
    from: null,
  },
  {
    id: "punkduck-halterneck-romper",
    slot: "dress",
    label: "Punkduck halterneck romper",
    from: null,
  },
  {
    id: "punkduck-one-piece-bikini01",
    slot: "top",
    label: "Punkduck one piece bikini01",
    from: null,
  },
  {
    id: "punkduck-shapewear",
    slot: "top",
    label: "Punkduck shapewear",
    from: null,
  },
  {
    id: "joepal-crude-high-socks",
    slot: "top",
    label: "Joepal crude high socks",
    from: null,
  },
  {
    id: "joepal-crude-low-socks",
    slot: "top",
    label: "Joepal crude low socks",
    from: null,
  },
  {
    id: "toigo-lace-frill-socks",
    slot: "top",
    label: "Toigo lace frill socks",
    from: null,
  },
  {
    id: "toigo-leg-warmer-socks",
    slot: "top",
    label: "Toigo leg warmer socks",
    from: null,
  },
  { id: "flares", slot: "bottom", label: "Flares", from: "flares" },
  { id: "satin-mini", slot: "bottom", label: "Satin mini", from: "mini" },
  { id: "skinny-jeans", slot: "bottom", label: "Skinny jeans", from: "jeans" },
  { id: "denim-shorts", slot: "bottom", label: "Denim shorts", from: "shorts" },
  { id: "pencil-skirt", slot: "bottom", label: "Pencil skirt", from: "blouse" },
  {
    id: "track-pants",
    slot: "bottom",
    label: "Velour track pants",
    from: "tracksuit-y2k",
  },
  {
    id: "pleated-mini",
    slot: "bottom",
    label: "Pleated mini",
    from: "baby-tee-mini",
  },
  {
    id: "maxi-skirt",
    slot: "bottom",
    label: "Maxi skirt",
    from: "corset-maxi",
  },
  { id: "cargos", slot: "bottom", label: "Cargos", from: "cargo-crop" },
  {
    id: "bike-shorts",
    slot: "bottom",
    label: "Bike shorts",
    from: "hoodie-bikers",
  },
  {
    id: "straight-jeans",
    slot: "bottom",
    label: "Straight jeans",
    from: "white-tee",
  },
  { id: "suit-trousers", slot: "bottom", label: "Suit trousers", from: "suit" },
  // downloaded bottoms and skirts (garments.json), free to everyone
  { id: "bootcut-jeans", slot: "bottom", label: "Bootcut jeans", from: null },
  { id: "cargo-pants", slot: "bottom", label: "Cargo pants", from: null },
  { id: "floral-pants", slot: "bottom", label: "Floral pants", from: null },
  { id: "wide-leg-pants", slot: "bottom", label: "Wide-leg pants", from: null },
  { id: "slacks", slot: "bottom", label: "Slacks", from: null },
  { id: "harem-pants", slot: "bottom", label: "Harem pants", from: null },
  { id: "joggers", slot: "bottom", label: "Joggers", from: null },
  { id: "jean-shorts", slot: "bottom", label: "Jean shorts", from: null },
  { id: "leather-pants", slot: "bottom", label: "Leather pants", from: null },
  { id: "wool-pants", slot: "bottom", label: "Wool pants", from: null },
  { id: "mom-jeans", slot: "bottom", label: "Mom jeans", from: null },
  { id: "cutoff-shorts", slot: "bottom", label: "Cutoff shorts", from: null },
  { id: "leggings", slot: "bottom", label: "Leggings", from: null },
  { id: "retro-shorts", slot: "bottom", label: "Retro shorts", from: null },
  { id: "pajama-pants", slot: "bottom", label: "Pajama pants", from: null },
  { id: "boho-skirt", slot: "bottom", label: "Boho skirt", from: null },
  { id: "black-mini", slot: "bottom", label: "Mini skirt", from: null },
  { id: "midi-skirt", slot: "bottom", label: "Midi skirt", from: null },
  { id: "ruffle-skirt", slot: "bottom", label: "Ruffle skirt", from: null },
  {
    id: "fitted-pencil-skirt",
    slot: "bottom",
    label: "Fitted pencil skirt",
    from: null,
  },
  { id: "tennis-skirt", slot: "bottom", label: "Tennis skirt", from: null },
  { id: "denim-skirt", slot: "bottom", label: "Denim skirt", from: null },
  {
    id: "full-maxi-skirt",
    slot: "bottom",
    label: "Full maxi skirt",
    from: null,
  },
  { id: "pleated-skirt", slot: "bottom", label: "Pleated skirt", from: null },
  {
    id: "polka-dot-skirt",
    slot: "bottom",
    label: "Polka-dot skirt",
    from: null,
  },
  { id: "tiered-skirt", slot: "bottom", label: "Tiered skirt", from: null },
  { id: "tiered-mini", slot: "bottom", label: "Tiered mini", from: null },
  {
    id: "lace-ruffle-skirt",
    slot: "bottom",
    label: "Lace ruffle skirt",
    from: null,
  },
  { id: "sailor-skirt", slot: "bottom", label: "Sailor skirt", from: null },
  // fitted community pieces (garments.json), free to everyone
  { id: "tight-pants", slot: "bottom", label: "Tight pants", from: null },
  {
    id: "costume-leggings",
    slot: "bottom",
    label: "Costume leggings",
    from: null,
  },
  { id: "simple-pants", slot: "bottom", label: "Simple shorts", from: null },
  { id: "motorcycle-pants", slot: "bottom", label: "Moto pants", from: null },
  { id: "lara-shorts", slot: "bottom", label: "Fitted shorts", from: null },
  { id: "grey-shorts", slot: "bottom", label: "Lounge shorts", from: null },
  {
    id: "mini-skirt-one",
    slot: "bottom",
    label: "Mini skirt, straight",
    from: null,
  },
  {
    id: "mini-skirt-two",
    slot: "bottom",
    label: "Mini skirt, flared",
    from: null,
  },
  {
    id: "mini-skirt-three",
    slot: "bottom",
    label: "Mini skirt, short",
    from: null,
  },
  { id: "low-mini-skirt", slot: "bottom", label: "Low mini skirt", from: null },
  { id: "disco-mini", slot: "bottom", label: "Disco mini", from: null },
  {
    id: "asymmetrical-skirt",
    slot: "bottom",
    label: "Asymmetrical skirt",
    from: null,
  },
  { id: "kiki-skirt", slot: "bottom", label: "Kiki skirt", from: null },
  // more fitted community pieces (garments.json), free to everyone
  { id: "scrub-pants", slot: "bottom", label: "Scrub pants", from: null },
  { id: "swim-jammers", slot: "bottom", label: "Swim jammers", from: null },
  { id: "denim-mini", slot: "bottom", label: "Denim mini", from: null },
  { id: "plaid-mini", slot: "bottom", label: "Plaid mini", from: null },
  { id: "brown-mini", slot: "bottom", label: "Brown mini skirt", from: null },
  {
    id: "bikini-bottom-one",
    slot: "bottom",
    label: "Bikini bottom, shorts",
    from: null,
  },
  {
    id: "sequin-gown",
    slot: "dress",
    label: "Sequin gown",
    from: "sequin-slip",
  },
  { id: "sundress", slot: "dress", label: "Sundress", from: "sundress" },
  { id: "overalls", slot: "dress", label: "Overalls", from: "overalls" },
  // downloaded dresses and one-pieces (garments.json), free to everyone
  {
    id: "ruffle-sundress",
    slot: "dress",
    label: "Ruffle sundress",
    from: null,
  },
  { id: "skater-dress", slot: "dress", label: "Skater dress", from: null },
  { id: "cut-out-dress", slot: "dress", label: "Cut-out dress", from: null },
  { id: "tiered-dress", slot: "dress", label: "Tiered dress", from: null },
  { id: "sequin-bodycon", slot: "dress", label: "Sequin bodycon", from: null },
  { id: "shift-dress", slot: "dress", label: "Shift dress", from: null },
  {
    id: "strapless-ruffle-dress",
    slot: "dress",
    label: "Strapless ruffle dress",
    from: null,
  },
  { id: "halter-gown", slot: "dress", label: "Halter gown", from: null },
  { id: "keyhole-dress", slot: "dress", label: "Keyhole dress", from: null },
  { id: "halter-dress", slot: "dress", label: "Halter dress", from: null },
  {
    id: "midi-halter-dress",
    slot: "dress",
    label: "Midi halter dress",
    from: null,
  },
  { id: "ballgown", slot: "dress", label: "Ballgown", from: null },
  { id: "flapper-dress", slot: "dress", label: "Flapper dress", from: null },
  { id: "sixties-dress", slot: "dress", label: "Sixties dress", from: null },
  {
    id: "high-neck-dress",
    slot: "dress",
    label: "High-neck dress",
    from: null,
  },
  { id: "evening-gown", slot: "dress", label: "Evening gown", from: null },
  { id: "cocktail-dress", slot: "dress", label: "Cocktail dress", from: null },
  { id: "tube-dress", slot: "dress", label: "Tube dress", from: null },
  {
    id: "puff-sleeve-maxi",
    slot: "dress",
    label: "Puff-sleeve maxi",
    from: null,
  },
  { id: "babydoll-dress", slot: "dress", label: "Babydoll dress", from: null },
  { id: "hoodie-dress", slot: "dress", label: "Hoodie dress", from: null },
  { id: "romper", slot: "dress", label: "Romper", from: null },
  {
    id: "halter-jumpsuit",
    slot: "dress",
    label: "Halter jumpsuit",
    from: null,
  },
  { id: "harem-jumpsuit", slot: "dress", label: "Harem jumpsuit", from: null },
  // fitted community pieces (garments.json), free to everyone
  { id: "skinsuit", slot: "dress", label: "Skinsuit", from: null },
  {
    id: "classic-bodysuit",
    slot: "dress",
    label: "Classic bodysuit",
    from: null,
  },
  {
    id: "strapless-bodysuit",
    slot: "dress",
    label: "Strapless bodysuit",
    from: null,
  },
  { id: "short-bodysuit", slot: "dress", label: "Short bodysuit", from: null },
  { id: "catsuit", slot: "dress", label: "Catsuit", from: null },
  {
    id: "water-polo-swimsuit",
    slot: "dress",
    label: "Water polo swimsuit",
    from: null,
  },
  { id: "tennis-dress", slot: "dress", label: "Tennis dress", from: null },
  {
    id: "mini-dress-one",
    slot: "dress",
    label: "Mini dress, scoop",
    from: null,
  },
  {
    id: "mini-dress-two",
    slot: "dress",
    label: "Mini dress, fitted",
    from: null,
  },
  {
    id: "mini-dress-three",
    slot: "dress",
    label: "Mini dress, flared",
    from: null,
  },
  { id: "fashion-dress", slot: "dress", label: "Fashion dress", from: null },
  {
    id: "mini-halter-dress",
    slot: "dress",
    label: "Mini halter dress",
    from: null,
  },
  // more fitted community pieces (garments.json), free to everyone
  { id: "leotard", slot: "dress", label: "Leotard", from: null },
  {
    id: "lifeguard-swimsuit",
    slot: "dress",
    label: "Lifeguard swimsuit",
    from: null,
  },
  {
    id: "wrestling-singlet",
    slot: "dress",
    label: "Wrestling singlet",
    from: null,
  },
  { id: "coveralls", slot: "dress", label: "Coveralls", from: null },
  { id: "santa-dress", slot: "dress", label: "Santa dress", from: null },
  {
    id: "vintage-sweater-dress",
    slot: "dress",
    label: "Sweater dress",
    from: null,
  },
  {
    id: "long-sleeve-bodysuit",
    slot: "dress",
    label: "Long-sleeve bodysuit",
    from: null,
  },
  {
    id: "square-neck-bodysuit",
    slot: "dress",
    label: "Square-neck bodysuit",
    from: null,
  },
  {
    id: "short-sleeve-bodysuit",
    slot: "dress",
    label: "Short-sleeve bodysuit",
    from: null,
  },
  {
    id: "gloved-bodysuit",
    slot: "dress",
    label: "Gloved bodysuit",
    from: null,
  },
  {
    id: "high-neck-bodysuit",
    slot: "dress",
    label: "High-neck bodysuit",
    from: null,
  },
  {
    id: "cap-sleeve-bodysuit",
    slot: "dress",
    label: "Cap-sleeve bodysuit",
    from: null,
  },
  {
    id: "crew-neck-bodysuit",
    slot: "dress",
    label: "Crew-neck bodysuit",
    from: null,
  },
  {
    id: "tee-and-shorts-set",
    slot: "dress",
    label: "Tee and shorts set",
    from: null,
  },
  { id: "pajama-set", slot: "dress", label: "Pajama set", from: null },
  { id: "fur-jacket", slot: "outer", label: "Faux-fur jacket", from: "fur" },
  {
    id: "fur-wrap",
    slot: "outer",
    label: "Faux-fur wrap",
    from: "glam-faux-fur",
  },
  { id: "puffer", slot: "outer", label: "Puffer jacket", from: "puffer" },
  // downloaded outerwear (garments.json), free to everyone
  { id: "denim-jacket", slot: "outer", label: "Denim jacket", from: null },
  { id: "varsity-jacket", slot: "outer", label: "Varsity jacket", from: null },
  { id: "moto-jacket", slot: "outer", label: "Moto jacket", from: null },
  { id: "track-jacket", slot: "outer", label: "Track jacket", from: null },
  { id: "bomber", slot: "outer", label: "Bomber jacket", from: null },
  { id: "windbreaker", slot: "outer", label: "Windbreaker", from: null },
  { id: "blazer", slot: "outer", label: "Blazer", from: null },
  {
    id: "double-breasted-blazer",
    slot: "outer",
    label: "Double-breasted blazer",
    from: null,
  },
  { id: "trench-coat", slot: "outer", label: "Trench coat", from: null },
  { id: "quilted-puffer", slot: "outer", label: "Quilted puffer", from: null },
  { id: "duffle-coat", slot: "outer", label: "Duffle coat", from: null },
  { id: "shearling-coat", slot: "outer", label: "Shearling coat", from: null },
  { id: "bolero", slot: "outer", label: "Bolero", from: null },
  { id: "long-cardigan", slot: "outer", label: "Long cardigan", from: null },
  {
    id: "nordic-cardigan",
    slot: "outer",
    label: "Nordic cardigan",
    from: null,
  },
  { id: "kimono", slot: "outer", label: "Kimono", from: null },
  // fitted community pieces (garments.json), free to everyone
  { id: "leather-jacket", slot: "outer", label: "Leather jacket", from: null },
  {
    id: "hooded-cardigan",
    slot: "outer",
    label: "Hooded cardigan",
    from: null,
  },
  // more fitted community pieces (garments.json), free to everyone
  { id: "goth-jacket", slot: "outer", label: "Peplum jacket", from: null },
  { id: "waistcoat", slot: "outer", label: "Waistcoat", from: null },
  { id: "tights", slot: "legwear", label: "Opaque tights", from: null },
  { id: "sheer-tights", slot: "legwear", label: "Sheer tights", from: null },
  {
    id: "fishnet-tights",
    slot: "legwear",
    label: "Fishnet tights",
    from: null,
  },
  { id: "crew-socks", slot: "legwear", label: "Crew socks", from: null },
  { id: "knee-socks", slot: "legwear", label: "Knee socks", from: null },
  { id: "leg-warmers", slot: "legwear", label: "Leg warmers", from: null },
  { id: "cloche", slot: "hat", label: "Cloche", from: null },
  { id: "newsboy-cap", slot: "hat", label: "Newsboy cap", from: null },
  { id: "baseball-cap", slot: "hat", label: "Baseball cap", from: null },
  { id: "beanie", slot: "hat", label: "Beanie", from: null },
  { id: "bucket-hat", slot: "hat", label: "Bucket hat", from: null },
  { id: "patrol-cap", slot: "hat", label: "Patrol cap", from: null },
  { id: "headscarf", slot: "hat", label: "Headscarf", from: null },
  { id: "sun-visor", slot: "hat", label: "Sun visor", from: null },
  { id: "beret", slot: "hat", label: "Beret", from: null },
  { id: "sun-hat", slot: "hat", label: "Sun hat", from: null },
  { id: "cowboy-hat", slot: "hat", label: "Cowboy hat", from: null },
  // bags (MakeHuman's equipment03 pack, fitted by footwear.py)
  { id: "shoulder-bag", slot: "bag", label: "Shoulder bag", from: null },
  { id: "handbag", slot: "bag", label: "Handbag", from: null },
  { id: "shopping-bag", slot: "bag", label: "Shopping bag", from: null },
  // carried in the right hand (art/doll/blender/carried.py; GRIPS below)
  { id: "clutch", slot: "bag", label: "Woven clutch", from: null },
  { id: "tote", slot: "bag", label: "Tote", from: null },
  { id: "top-handle", slot: "bag", label: "Top-handle bag", from: null },
  { id: "bowl-bag", slot: "bag", label: "Bowl bag", from: null },
  { id: "hobo", slot: "bag", label: "Hobo bag", from: null },
  { id: "box-bag", slot: "bag", label: "Rattan box bag", from: null },
  { id: "basket-bag", slot: "bag", label: "Straw basket bag", from: null },
  { id: "briefcase", slot: "bag", label: "Briefcase", from: null },
  { id: "duffel", slot: "bag", label: "Gym duffel", from: null },
  // belts and scarves, built on the body (art/doll/blender/accessories.py)
  { id: "classic", slot: "belt", label: "Classic belt", from: null },
  { id: "skinny", slot: "belt", label: "Skinny belt", from: null },
  { id: "western", slot: "belt", label: "Western belt", from: null },
  { id: "studded", slot: "belt", label: "Studded belt", from: null },
  { id: "o-ring", slot: "belt", label: "O-ring belt", from: null },
  { id: "braided", slot: "belt", label: "Braided belt", from: null },
  { id: "chain", slot: "belt", label: "Chain belt", from: null },
  { id: "sash", slot: "belt", label: "Bow sash", from: null },
  { id: "knit-scarf", slot: "scarf", label: "Knit scarf", from: null },
  { id: "infinity-scarf", slot: "scarf", label: "Infinity scarf", from: null },
  { id: "neckerchief", slot: "scarf", label: "Silk neckerchief", from: null },
  { id: "skinny-scarf", slot: "scarf", label: "Skinny scarf", from: null },
  { id: "wrap-scarf", slot: "scarf", label: "Wrap scarf", from: null },
  { id: "hijab-wrap", slot: "hat", label: "Hijab", from: null },
] as const satisfies readonly {
  id: string;
  slot: Slot;
  label: string;
  from: Outfit | null;
}[];

export type Garment = (typeof GARMENTS)[number];
export type GarmentId = Garment["id"];

/** Garments repainted onto another's cloth (garments.json "fit"): the same
 * shape under a new texture, so they share its body tuck. */
const SHARED_TUCK: Partial<Record<GarmentId, GarmentId>> = {
  barong: "button-up",
  "football-jersey": "boat-neck-tee",
  "track-jacket": "moto-jacket",
  bomber: "moto-jacket",
  "varsity-jacket": "denim-jacket",
};

/** How the right hand holds a carried bag: closed round its handle, or
 * flat against a clutch (the client curls the fingers to match). */
export type Grip = "handle" | "clutch";
const GRIPS: Partial<Record<GarmentId, Grip>> = {
  clutch: "clutch",
  tote: "handle",
  "top-handle": "handle",
  "bowl-bag": "handle",
  hobo: "handle",
  "box-bag": "handle",
  "basket-bag": "handle",
  briefcase: "handle",
  duffel: "handle",
};

/** The grip a worn bag needs, or null when the hand stays open. */
export const gripOf = (id: GarmentId | undefined): Grip | null =>
  (id && GRIPS[id]) ?? null;

/** The fitted mesh and body tuck for a wardrobe entry. Fishnet and sheer
 * tights share their fit, repainted garments their source's tuck, and
 * accessories (hats, bags, belts, scarves) press into nothing. */
export function garmentAsset(slot: Slot, id: GarmentId) {
  const fit = id === "fishnet-tights" ? "sheer-tights" : id;
  return {
    model: id === "hijab-wrap" ? "hair-hijab" : `${slot}-${fit}`,
    tuck:
      ["hat", "bag", "belt", "scarf"].includes(slot) || fit === "sheer-tights"
        ? null
        : `tuck_${SHARED_TUCK[id] ?? fit}`,
  };
}

/** A garment worn, in its color (an RGB hex id, like OUTFIT_COLORS') and,
 * optionally, a fabric (fabrics.ts); without one it shows its own weave. */
export type Worn = { id: GarmentId; color: string; fabric?: string };
/** What a doll wears, by slot. Valid wear (isWearValid) has a one-piece or
 * both a top and a bottom, never a one-piece with either. */
export type Wear = Partial<Record<Slot, Worn>>;

/** The catalog entry for an id, if it is one. */
export const garment = (id: unknown): Garment | undefined =>
  GARMENTS.find((g) => g.id === id);

/** The garments for one slot, in catalog order. */
export const garmentsIn = (slot: Slot): Garment[] =>
  GARMENTS.filter((g) => g.slot === slot);

/** The garments each old outfit was: looks without a wear code wear these,
 * all in the outfit's color. The fur coats were worn over nothing seen, so
 * they get the satin bandeau and mini underneath. */
export const OUTFIT_WEAR: Record<Outfit, readonly GarmentId[]> = {
  flares: ["sport-crop", "flares"],
  mini: ["bandeau", "satin-mini"],
  fur: ["bandeau", "satin-mini", "fur-jacket"],
  jeans: ["tee", "skinny-jeans"],
  shorts: ["scoop-tee", "denim-shorts"],
  blouse: ["blouse", "pencil-skirt"],
  "tracksuit-y2k": ["velour-hoodie", "track-pants"],
  "baby-tee-mini": ["baby-tee", "pleated-mini"],
  "sequin-slip": ["sequin-gown"],
  "glam-faux-fur": ["bandeau", "satin-mini", "fur-wrap"],
  "corset-maxi": ["corset", "maxi-skirt"],
  "cargo-crop": ["tube-top", "cargos"],
  sundress: ["sundress"],
  "hoodie-bikers": ["cropped-hoodie", "bike-shorts"],
  "denim-shirt": ["denim-shirt", "straight-jeans"],
  "striped-shirt": ["striped-shirt", "straight-jeans"],
  puffer: ["white-tee", "straight-jeans", "puffer"],
  "white-tee": ["white-tee", "straight-jeans"],
  suit: ["suit-jacket", "suit-trousers"],
  overalls: ["overalls"],
};

/** An outfit's garments, all in one color. */
export function outfitWear(outfit: Outfit, color: string): Wear {
  const wear: Wear = {};
  for (const id of OUTFIT_WEAR[outfit]) {
    const g = garment(id);
    if (g) wear[g.slot] = { id: g.id, color };
  }
  return wear;
}

/** Whether wear follows the slot rules: each garment in its own slot, and a
 * one-piece or else both a top and a bottom. */
export function isWearValid(wear: Wear): boolean {
  for (const slot of SLOTS) {
    const worn = wear[slot];
    if (worn && (garment(worn.id)?.slot !== slot || !isColor(worn.color)))
      return false;
  }
  return wear.dress
    ? !wear.top && !wear.bottom
    : Boolean(wear.top && wear.bottom);
}

/** Wear as one short code, from the skin out: "<id><#color>[~<fabric>]"
 * joined by "+", e.g. "skinny-jeans#141018~denim+tee#ff2f9a". */
export function encodeWear(wear: Wear): string {
  return SLOTS.flatMap((slot) => {
    const worn = wear[slot];
    return worn
      ? [`${worn.id}${worn.color}${worn.fabric ? `~${worn.fabric}` : ""}`]
      : [];
  }).join("+");
}

/** The wear a code describes; null when malformed or against the rules. */
export function decodeWear(code: unknown): Wear | null {
  if (typeof code !== "string" || code.length > 400) return null;
  const wear: Wear = {};
  for (const part of code.split("+")) {
    const hash = part.indexOf("#");
    const g = garment(part.slice(0, hash));
    const [color = "", fab] = part.slice(hash).split("~");
    const f = fab === undefined ? undefined : fabric(fab);
    if (hash < 0 || !g || !isColor(color) || wear[g.slot]) return null;
    // an unknown fabric (a newer client's) just shows the garment's own weave
    wear[g.slot] = f ? { id: g.id, color, fabric: f.id } : { id: g.id, color };
  }
  return isWearValid(wear) ? wear : null;
}

/** What a look wears: its wear code, else its outfit's garments. */
export function wearOf(look: {
  outfit: Outfit;
  outfitColor: string;
  wear?: string | undefined;
}): Wear {
  return decodeWear(look.wear) ?? outfitWear(look.outfit, look.outfitColor);
}

/** Wear with a garment put on in `color` (and `fabricId`, if it is one). A one-piece takes off the top and
 * bottom; a top or bottom takes off a one-piece, and the half it leaves bare
 * is filled from the house look in the one-piece's color. Unknown garments
 * or colors change nothing. */
export function putOn(
  wear: Wear,
  id: string,
  color: string,
  fabricId?: string,
): Wear {
  const g = garment(id);
  if (!g || !isColor(color)) return wear;
  const f = fabric(fabricId);
  const next: Wear = {
    ...wear,
    [g.slot]: f ? { id: g.id, color, fabric: f.id } : { id: g.id, color },
  };
  if (g.slot === "dress") {
    delete next.top;
    delete next.bottom;
  } else if ((g.slot === "top" || g.slot === "bottom") && wear.dress) {
    const { top, bottom } = outfitWear("jeans", wear.dress.color);
    delete next.dress;
    if (!next.top && top) next.top = top;
    if (!next.bottom && bottom) next.bottom = bottom;
  }
  return next;
}

/** Wear with a layer (outerwear, legwear) or an accessory (a hat, a bag, a
 * belt, a scarf)
 * taken off. Tops, bottoms and one-pieces are only ever swapped, never left
 * bare. */
export function takeOff(wear: Wear, slot: Slot): Wear {
  if (!["outer", "legwear", "hat", "bag", "belt", "scarf"].includes(slot))
    return wear;
  const next = { ...wear };
  delete next[slot];
  return next;
}

/** Wear with every garment dyed `color` (the closet's outfit color). */
export function recolor(wear: Wear, color: string): Wear {
  if (!isColor(color)) return wear;
  const next: Wear = {};
  for (const slot of SLOTS) {
    const worn = wear[slot];
    if (worn) next[slot] = { ...worn, color };
  }
  return next;
}
