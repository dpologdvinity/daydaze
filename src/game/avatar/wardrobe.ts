// The mix-and-match wardrobe: every garment by slot, the layering rules, and
// the short wear code a look carries. Each garment is its own doll model
// (`<slot>-<id>.glb`, art/doll/blender/doll_outfits.py); looks from before
// the wardrobe wear their outfit's garments (OUTFIT_WEAR).
import { activeTier, allows } from "../core/age.ts";
import { isColor } from "../core/color.ts";
import { fabric } from "./fabrics.ts";

/** The courier job's uniform outfit id (the Night runner); not sold, worn on shifts. */
export const COURIER_OUTFIT = "night-runner";

/** The whole outfits: closet presets and shop items, each a set of
 * garments (OUTFIT_WEAR) in one color. `thumbnail: false` marks outfits with
 * no rendered picker tile. */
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
  { id: "overalls", label: "Bib overalls", thumbnail: false },
  { id: COURIER_OUTFIT, label: "Night runner", thumbnail: false },
  { id: "filipiniana-terno", label: "Filipiniana terno", thumbnail: false },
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
  "glove",
] as const;
/** One wardrobe slot id. */
export type Slot = (typeof SLOTS)[number];

/**
 * Every garment: its slot, and the old outfit it was split from (whose shop
 * price unlocks it); `from: null` is free to everyone. `adultOnly` garments
 * exist only at the adult tier (see `garmentAvailable`). The id is also the
 * model name (`<slot>-<id>.glb`), so renaming one means renaming its asset.
 */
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
  { id: "pajama-top", slot: "top", label: "Pajama top", from: null },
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
    id: "frankyaye-mini-skirt-01",
    slot: "bottom",
    label: "Mini skirt 01",
    from: null,
  },
  {
    id: "frankyaye-mini-skirt-02",
    slot: "bottom",
    label: "Mini skirt 02",
    from: null,
  },
  {
    id: "toigo-long-full-skirt",
    slot: "bottom",
    label: "Long full skirt",
    from: null,
  },
  {
    id: "toigo-skirt-with-lace-ruffle",
    slot: "bottom",
    label: "Skirt with lace ruffle",
    from: null,
  },
  {
    id: "toigo-tiered-mini-skirt",
    slot: "bottom",
    label: "Tiered mini skirt",
    from: null,
  },
  {
    id: "toigo-tiered-skirt",
    slot: "bottom",
    label: "Tiered skirt (Toigo)",
    from: null,
  },
  {
    id: "callharvey3d-harvey-pskirt01",
    slot: "bottom",
    label: "Harvey pskirt01",
    from: null,
  },
  {
    id: "elvs-asymmetrical-skirt",
    slot: "bottom",
    label: "Asymmetrical skirt (Elvaerwyn)",
    from: null,
  },
  {
    id: "elvs-disco-mini-skirt",
    slot: "bottom",
    label: "Disco mini skirt",
    from: null,
  },
  {
    id: "elvs-gored-midi-skirt",
    slot: "bottom",
    label: "Gored midi skirt",
    from: null,
  },
  {
    id: "elvs-pencil-skirt",
    slot: "bottom",
    label: "Pencil skirt (Elvaerwyn)",
    from: null,
  },
  {
    id: "elvs-pleated-plaid-mini-skirt",
    slot: "bottom",
    label: "Pleated plaid mini skirt",
    from: null,
  },
  {
    id: "mtknife-low-mini-skirt",
    slot: "bottom",
    label: "Low mini skirt (MtKnife)",
    from: null,
  },
  {
    id: "mtknife-pleated-mini-skirt",
    slot: "bottom",
    label: "Pleated mini skirt",
    from: null,
  },
  {
    id: "punkduck-black-mini-skirt",
    slot: "bottom",
    label: "Black mini skirt",
    from: null,
  },
  {
    id: "punkduck-jeans-skirt",
    slot: "bottom",
    label: "Jeans skirt",
    from: null,
  },
  {
    id: "punkduck-retro-polka-dot-skirt",
    slot: "bottom",
    label: "Retro polka dot skirt",
    from: null,
  },
  {
    id: "punkduck-skirt-native-american-fashion",
    slot: "bottom",
    label: "Skirt native american fashion",
    from: null,
  },
  {
    id: "scsouza-mini-denin-skirt",
    slot: "bottom",
    label: "Mini denin skirt",
    from: null,
  },
  {
    id: "cortu-cargo-pants",
    slot: "bottom",
    label: "Cargo pants (Cortu)",
    from: null,
  },
  {
    id: "cortu-jeans-shorts",
    slot: "bottom",
    label: "Jeans shorts",
    from: null,
  },
  {
    id: "toigo-harem-pants",
    slot: "bottom",
    label: "Harem pants (Toigo)",
    from: null,
  },
  {
    id: "toigo-wool-pants",
    slot: "bottom",
    label: "Wool pants (Toigo)",
    from: null,
  },
  {
    id: "elvs-disco-pants-double-ruffles",
    slot: "bottom",
    label: "Disco pants double ruffles",
    from: null,
  },
  {
    id: "elvs-disco-pants-single-ruffles",
    slot: "bottom",
    label: "Disco pants single ruffles",
    from: null,
  },
  {
    id: "elvs-disco-pants-skinny",
    slot: "bottom",
    label: "Disco pants skinny",
    from: null,
  },
  {
    id: "elvs-gored-elephant-pants",
    slot: "bottom",
    label: "Gored elephant pants",
    from: null,
  },
  {
    id: "elvs-jeans-bootcut",
    slot: "bottom",
    label: "Jeans bootcut",
    from: null,
  },
  {
    id: "elvs-jeans-straight-leg",
    slot: "bottom",
    label: "Jeans straight leg",
    from: null,
  },
  {
    id: "elvs-male-trouser",
    slot: "bottom",
    label: "Male trouser",
    from: null,
  },
  {
    id: "elvs-male-trouser-with-chain",
    slot: "bottom",
    label: "Male trouser with chain",
    from: null,
  },
  {
    id: "mindfront-female-trousers-1",
    slot: "bottom",
    label: "Female trousers 1",
    from: null,
  },
  {
    id: "mindfront-male-trousers-1",
    slot: "bottom",
    label: "Male trousers 1",
    from: null,
  },
  {
    id: "mindfront-male-trousers-2",
    slot: "bottom",
    label: "Male trousers 2",
    from: null,
  },
  {
    id: "punkduck-female-tight-jeans",
    slot: "bottom",
    label: "Female tight jeans",
    from: null,
  },
  {
    id: "punkduck-male-classic-jeans",
    slot: "bottom",
    label: "Male classic jeans",
    from: null,
  },
  {
    id: "elvs-male-swim-shorts1",
    slot: "bottom",
    label: "Male swim shorts1",
    from: null,
  },
  {
    id: "elvs-male-trouser-short-1",
    slot: "bottom",
    label: "Male trouser short 1",
    from: null,
  },
  {
    id: "elvs-male-trouser-short-2",
    slot: "bottom",
    label: "Male trouser short 2",
    from: null,
  },
  {
    id: "elvs-retro-girly-shorts1",
    slot: "bottom",
    label: "Retro girly shorts1",
    from: null,
  },
  {
    id: "mindfront-male-swimming-trunks-01",
    slot: "bottom",
    label: "Male swimming trunks 01",
    from: null,
  },
  {
    id: "mindfront-male-swimming-trunks-02",
    slot: "bottom",
    label: "Male swimming trunks 02",
    from: null,
  },
  {
    id: "mindfront-male-swimming-trunks-03",
    slot: "bottom",
    label: "Male swimming trunks 03",
    from: null,
  },
  {
    id: "punkduck-female-short-jeans",
    slot: "bottom",
    label: "Female short jeans",
    from: null,
  },
  {
    id: "elvs-crude-t-shirt-male",
    slot: "top",
    label: "Crude t shirt male",
    from: null,
  },
  {
    id: "joepal-crude-t-shirt-female",
    slot: "top",
    label: "Crude t shirt female",
    from: null,
  },
  {
    id: "namuhekam-male-polo-shirt",
    slot: "top",
    label: "Male polo shirt",
    from: null,
  },
  {
    id: "skalldyrssuppe-tube-top-funky-colors",
    slot: "top",
    label: "Tube top funky colors",
    from: null,
  },
  {
    id: "toigo-basic-tucked-t-shirt",
    slot: "top",
    label: "Basic tucked t shirt",
    from: null,
  },
  {
    id: "toigo-bodice-style-top",
    slot: "top",
    label: "Bodice style top",
    from: null,
  },
  { id: "toigo-camisole-top", slot: "top", label: "Camisole top", from: null },
  {
    id: "toigo-fisherman-sweater",
    slot: "top",
    label: "Fisherman sweater (Toigo)",
    from: null,
  },
  {
    id: "toigo-keyhole-tank-top",
    slot: "top",
    label: "Keyhole tank top",
    from: null,
  },
  {
    id: "toigo-turtleneck-halter-top",
    slot: "top",
    label: "Turtleneck halter top",
    from: null,
  },
  {
    id: "elvs-hooded-sweat-jacket1",
    slot: "outer",
    label: "Hooded sweat jacket1",
    from: null,
  },
  {
    id: "elvs-male-boho-top1",
    slot: "top",
    label: "Male boho top1",
    from: null,
  },
  {
    id: "elvs-male-shirt-tie-tucked1",
    slot: "top",
    label: "Male shirt tie tucked1",
    from: null,
  },
  {
    id: "elvs-male-shirt-untucked-bd1",
    slot: "top",
    label: "Male shirt untucked bd1",
    from: null,
  },
  {
    id: "ews-striped-shirt",
    slot: "top",
    label: "Stripe-print shirt",
    from: null,
  },
  {
    id: "janexx-old-female-sweater",
    slot: "top",
    label: "Old female sweater",
    from: null,
  },
  {
    id: "mindfront-cardigan-long-open-front",
    slot: "outer",
    label: "Cardigan long open front",
    from: null,
  },
  {
    id: "mindfront-knitted-sweater-01",
    slot: "top",
    label: "Knitted sweater 01",
    from: null,
  },
  {
    id: "mindfront-knitted-sweater-02",
    slot: "top",
    label: "Knitted sweater 02",
    from: null,
  },
  { id: "mindfront-lusekofta", slot: "top", label: "Lusekofta", from: null },
  {
    id: "punkduck-lace-up-blouse",
    slot: "top",
    label: "Lace up blouse",
    from: null,
  },
  {
    id: "punkduck-off-shoulder-long-sleeve-top",
    slot: "top",
    label: "Off shoulder long sleeve top",
    from: null,
  },
  {
    id: "drednicolson-asymmetric-tunic-and-sash",
    slot: "top",
    label: "Asymmetric tunic and sash",
    from: null,
  },
  {
    id: "drednicolson-short-tail-camo-tee",
    slot: "top",
    label: "Short tail camo tee",
    from: null,
  },
  { id: "elvs-disco-top2", slot: "top", label: "Disco top2", from: null },
  {
    id: "elvs-disco-top-1-butterfly",
    slot: "top",
    label: "Disco top 1 butterfly",
    from: null,
  },
  { id: "elvs-ladies-tank1", slot: "top", label: "Ladies tank1", from: null },
  {
    id: "elvs-male-athletic-tank1",
    slot: "top",
    label: "Male athletic tank1",
    from: null,
  },
  {
    id: "elvs-male-muscle-shirt1",
    slot: "top",
    label: "Male muscle shirt1",
    from: null,
  },
  {
    id: "elvs-male-tankshirt1",
    slot: "top",
    label: "Male tankshirt1",
    from: null,
  },
  {
    id: "elvs-ruffle-sleeve-peasant-blouse-1",
    slot: "top",
    label: "Ruffle sleeve peasant blouse 1",
    from: null,
  },
  {
    id: "mindfront-tank-top-01",
    slot: "top",
    label: "Tank top 01",
    from: null,
  },
  {
    id: "punkduck-high-neck-crop-top",
    slot: "top",
    label: "High neck crop top",
    from: null,
  },
  { id: "punkduck-retro-top", slot: "top", label: "Retro top", from: null },
  {
    id: "punkduck-sleeveless-crop-top",
    slot: "top",
    label: "Sleeveless crop top (Punkduck)",
    from: null,
  },
  {
    id: "punkduck-sleeveless-shirt",
    slot: "top",
    label: "Sleeveless shirt",
    from: null,
  },
  {
    id: "punkduck-spaghetti-strap-tank-top",
    slot: "top",
    label: "Spaghetti strap tank top",
    from: null,
  },
  {
    id: "punkduck-tube-top",
    slot: "top",
    label: "Tube top (Punkduck)",
    from: null,
  },
  { id: "punkduck-v-neck-top", slot: "top", label: "V neck top", from: null },
  {
    id: "aethelraed-flapper-dress",
    slot: "dress",
    label: "Flapper dress (Aethelraed)",
    from: null,
  },
  { id: "mindfront-kimono", slot: "dress", label: "Kimono", from: null },
  {
    id: "toigo-bodice-dress-with-lace-ruffle-skirt",
    slot: "dress",
    label: "Bodice dress with lace ruffle skirt",
    from: null,
  },
  {
    id: "toigo-camisole-dress-with-full-skirt",
    slot: "dress",
    label: "Camisole dress with full skirt",
    from: null,
  },
  {
    id: "toigo-cut-out-dress",
    slot: "dress",
    label: "Cut out dress",
    from: null,
  },
  {
    id: "toigo-dress-with-tiered-skirt",
    slot: "dress",
    label: "Dress with tiered skirt",
    from: null,
  },
  {
    id: "toigo-halter-dress-knee-length",
    slot: "dress",
    label: "Halter dress knee length (Toigo)",
    from: null,
  },
  {
    id: "toigo-halter-dress-midi",
    slot: "dress",
    label: "Halter dress midi",
    from: null,
  },
  {
    id: "toigo-halter-dress-with-fluted-skirt",
    slot: "dress",
    label: "Halter dress with fluted skirt",
    from: null,
  },
  {
    id: "toigo-keyhole-neck-dress",
    slot: "dress",
    label: "Keyhole neck dress",
    from: null,
  },
  {
    id: "toigo-shift-dress",
    slot: "dress",
    label: "Shift dress (Toigo)",
    from: null,
  },
  {
    id: "toigo-strapless-ruffle-top-dress",
    slot: "dress",
    label: "Strapless ruffle top dress",
    from: null,
  },
  {
    id: "wdg-mycenaean-tunic",
    slot: "dress",
    label: "Mycenaean tunic",
    from: null,
  },
  {
    id: "elvs-crochet-baby-doll",
    slot: "dress",
    label: "Crochet baby doll",
    from: null,
  },
  {
    id: "elvs-double-handkerchief-halter-dress",
    slot: "dress",
    label: "Double handkerchief halter dress",
    from: null,
  },
  {
    id: "elvs-fashion-stylized-qipoa",
    slot: "dress",
    label: "Fashion stylized qipoa",
    from: null,
  },
  {
    id: "elvs-frilled-party-dress",
    slot: "dress",
    label: "Frilled party dress",
    from: null,
  },
  {
    id: "elvs-fringe-hippy-dress",
    slot: "dress",
    label: "Fringe hippy dress",
    from: null,
  },
  {
    id: "elvs-fringe-leather-dress",
    slot: "dress",
    label: "Fringe leather dress",
    from: null,
  },
  {
    id: "elvs-fringe-off-shoulder-dress",
    slot: "dress",
    label: "Fringe off shoulder dress",
    from: null,
  },
  {
    id: "elvs-goddess-dress1",
    slot: "dress",
    label: "Goddess dress1",
    from: null,
  },
  {
    id: "elvs-goddess-dress2",
    slot: "dress",
    label: "Goddess dress2",
    from: null,
  },
  {
    id: "elvs-goddess-dress3",
    slot: "dress",
    label: "Goddess dress3",
    from: null,
  },
  {
    id: "elvs-goddess-dress4",
    slot: "dress",
    label: "Goddess dress4",
    from: null,
  },
  {
    id: "elvs-goddess-dress5",
    slot: "dress",
    label: "Goddess dress5",
    from: null,
  },
  {
    id: "elvs-goddess-dress6",
    slot: "dress",
    label: "Goddess dress6",
    from: null,
  },
  {
    id: "elvs-goddess-dress7",
    slot: "dress",
    label: "Goddess dress7",
    from: null,
  },
  {
    id: "elvs-goddess-dress8",
    slot: "dress",
    label: "Goddess dress8",
    from: null,
  },
  {
    id: "elvs-halter-dress-knee-length",
    slot: "dress",
    label: "Halter dress knee length (Elvaerwyn)",
    from: null,
  },
  {
    id: "elvs-halter-dress-long",
    slot: "dress",
    label: "Halter dress long",
    from: null,
  },
  {
    id: "elvs-halter-dress-mini",
    slot: "dress",
    label: "Halter dress mini",
    from: null,
  },
  {
    id: "elvs-halter-dress-tiered",
    slot: "dress",
    label: "Halter dress tiered",
    from: null,
  },
  { id: "elvs-ladies-apron", slot: "outer", label: "Ladies apron", from: null },
  {
    id: "elvs-sarong-cover-up",
    slot: "bottom",
    label: "Sarong cover up",
    from: null,
  },
  {
    id: "elvs-simple-60s-dress",
    slot: "dress",
    label: "Simple 60s dress",
    from: null,
  },
  {
    id: "elvs-simple-fashion-dress-1",
    slot: "dress",
    label: "Simple fashion dress 1",
    from: null,
  },
  {
    id: "elvs-simple-fashion-dress-2",
    slot: "dress",
    label: "Simple fashion dress 2",
    from: null,
  },
  {
    id: "mindfront-ballet-dress-the-swan",
    slot: "dress",
    label: "Ballet dress the swan",
    from: null,
  },
  {
    id: "mindfront-f-dress-01",
    slot: "dress",
    label: "F dress 01",
    from: null,
  },
  {
    id: "mindfront-f-dress-02",
    slot: "dress",
    label: "F dress 02",
    from: null,
  },
  {
    id: "mindfront-f-dress-03",
    slot: "dress",
    label: "F dress 03",
    from: null,
  },
  {
    id: "mindfront-f-dress-04",
    slot: "dress",
    label: "F dress 04",
    from: null,
  },
  {
    id: "mindfront-f-dress-05",
    slot: "dress",
    label: "F dress 05",
    from: null,
  },
  {
    id: "mindfront-f-dress-06",
    slot: "dress",
    label: "F dress 06",
    from: null,
  },
  {
    id: "mindfront-f-dress-07",
    slot: "dress",
    label: "F dress 07",
    from: null,
  },
  {
    id: "mindfront-f-dress-08",
    slot: "dress",
    label: "F dress 08",
    from: null,
  },
  {
    id: "mindfront-f-dress-09",
    slot: "dress",
    label: "F dress 09",
    from: null,
  },
  {
    id: "mindfront-f-dress-10",
    slot: "dress",
    label: "F dress 10",
    from: null,
  },
  {
    id: "mindfront-f-dress-11",
    slot: "dress",
    label: "F dress 11",
    from: null,
  },
  {
    id: "punkduck-black-cocktail-dress",
    slot: "dress",
    label: "Black cocktail dress",
    from: null,
  },
  {
    id: "punkduck-evening-gown",
    slot: "dress",
    label: "Evening gown (Punkduck)",
    from: null,
  },
  {
    id: "punkduck-figure-skating-dress",
    slot: "dress",
    label: "Figure skating dress",
    from: null,
  },
  {
    id: "punkduck-medieval-dress",
    slot: "dress",
    label: "Medieval dress",
    from: null,
  },
  {
    id: "punkduck-middle-length-qipao",
    slot: "dress",
    label: "Middle length qipao",
    from: null,
  },
  {
    id: "punkduck-tube-dress",
    slot: "dress",
    label: "Tube dress (Punkduck)",
    from: null,
  },
  {
    id: "punkduck-winter-coat",
    slot: "outer",
    label: "Winter coat",
    from: null,
  },
  {
    id: "kwnet-at-pantyhose01",
    slot: "legwear",
    label: "At pantyhose01",
    from: null,
  },
  {
    id: "marco-105-armsleeve02",
    slot: "glove",
    label: "105 armsleeve02",
    from: null,
  },
  {
    id: "marco-105-stocking01",
    slot: "legwear",
    label: "105 stocking01",
    from: null,
  },
  {
    id: "marco-105-stocking02",
    slot: "legwear",
    label: "105 stocking02",
    from: null,
  },
  {
    id: "punkduck-strappy-lace-thong",
    slot: "bottom",
    label: "Strappy lace thong",
    from: null,
    adultOnly: true,
  },
  {
    id: "v0rt3x-armsleeves-black-fishnet-large",
    slot: "glove",
    label: "Armsleeves black fishnet large",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-black-fishnet-medium",
    slot: "glove",
    label: "Armsleeves black fishnet medium",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-black-fishnet-small",
    slot: "glove",
    label: "Armsleeves black fishnet small",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-white-fishnet-large",
    slot: "glove",
    label: "Armsleeves white fishnet large",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-white-fishnet-medium",
    slot: "glove",
    label: "Armsleeves white fishnet medium",
    from: null,
  },
  {
    id: "v0rt3x-armsleeves-white-fishnet-small",
    slot: "glove",
    label: "Armsleeves white fishnet small",
    from: null,
  },
  {
    id: "v0rt3x-stockings-black-fishnet-large",
    slot: "legwear",
    label: "Stockings black fishnet large",
    from: null,
  },
  {
    id: "v0rt3x-stockings-black-fishnet-medium",
    slot: "legwear",
    label: "Stockings black fishnet medium",
    from: null,
  },
  {
    id: "v0rt3x-stockings-black-fishnet-small",
    slot: "legwear",
    label: "Stockings black fishnet small",
    from: null,
  },
  {
    id: "v0rt3x-stockings-white-fishnet-large",
    slot: "legwear",
    label: "Stockings white fishnet large",
    from: null,
  },
  {
    id: "v0rt3x-stockings-white-fishnet-medium",
    slot: "legwear",
    label: "Stockings white fishnet medium",
    from: null,
  },
  {
    id: "v0rt3x-stockings-white-fishnet-small",
    slot: "legwear",
    label: "Stockings white fishnet small",
    from: null,
  },
  {
    id: "wolgade-female-panties-01",
    slot: "bottom",
    label: "Female panties 01",
    from: null,
    adultOnly: true,
  },
  {
    id: "wolgade-female-top-01",
    slot: "top",
    label: "Female top 01",
    from: null,
    adultOnly: true,
  },
  {
    id: "elvs-bow-bottom-panty",
    slot: "bottom",
    label: "Bow bottom panty",
    from: null,
    adultOnly: true,
  },
  {
    id: "elvs-bow-front-bra",
    slot: "top",
    label: "Bow front bra",
    from: null,
    adultOnly: true,
  },
  {
    id: "elvs-crude-bootyshorts",
    slot: "bottom",
    label: "Crude bootyshorts",
    from: null,
    adultOnly: true,
  },
  {
    id: "elvs-lace-panty",
    slot: "bottom",
    label: "Lace panty",
    from: null,
    adultOnly: true,
  },
  { id: "jaldmic-stockings", slot: "legwear", label: "Stockings", from: null },
  { id: "mindfront-bikini-01", slot: "dress", label: "Bikini 01", from: null },
  {
    id: "punkduck-babydoll",
    slot: "dress",
    label: "Babydoll",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-bandeau-bikini-bra",
    slot: "top",
    label: "Bandeau bikini bra",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-bandeau-bikini-slip",
    slot: "bottom",
    label: "Bandeau bikini slip",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-bandeau-bra",
    slot: "top",
    label: "Bandeau bra",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-bikini02-bra",
    slot: "top",
    label: "Bikini02 bra",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-bikini02-slip",
    slot: "bottom",
    label: "Bikini02 slip",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-brazilian-bikini-bra",
    slot: "top",
    label: "Brazilian bikini bra",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-brazilian-bikini-slip",
    slot: "bottom",
    label: "Brazilian bikini slip",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-french-lingerie-bra",
    slot: "top",
    label: "French lingerie bra",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-french-lingerie-mini-briefs",
    slot: "bottom",
    label: "French lingerie mini briefs",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-french-lingerie-stockings",
    slot: "legwear",
    label: "French lingerie stockings",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-french-lingerie-suspender-belt",
    slot: "legwear",
    label: "French lingerie suspender belt",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-french-lingerie-thong",
    slot: "bottom",
    label: "French lingerie thong",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-frill-bikini-bottom",
    slot: "bottom",
    label: "Frill bikini bottom",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-frill-bikini-top",
    slot: "top",
    label: "Frill bikini top",
    from: null,
    adultOnly: true,
  },
  { id: "punkduck-sport-bra", slot: "top", label: "Sport bra", from: null },
  {
    id: "punkduck-sport-briefs",
    slot: "bottom",
    label: "Sport briefs",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-string-2",
    slot: "bottom",
    label: "String 2",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-string-4",
    slot: "bottom",
    label: "String 4",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-string-5",
    slot: "bottom",
    label: "String 5",
    from: null,
    adultOnly: true,
  },
  {
    id: "elvs-all-tied-up-bikini",
    slot: "dress",
    label: "All tied up bikini",
    from: null,
    adultOnly: true,
  },
  {
    id: "elvs-bandeau-swimwear-top-1",
    slot: "top",
    label: "Bandeau swimwear top 1",
    from: null,
    adultOnly: true,
  },
  {
    id: "elvs-camisole1",
    slot: "top",
    label: "Camisole1",
    from: null,
    adultOnly: true,
  },
  {
    id: "elvs-swimwear-micro-shorts",
    slot: "bottom",
    label: "Swimwear micro shorts",
    from: null,
    adultOnly: true,
  },
  {
    id: "elvs-vintage-swimwear1-50s-strapless",
    slot: "dress",
    label: "Vintage swimwear1 50s strapless",
    from: null,
  },
  {
    id: "joepal-plain-bra",
    slot: "top",
    label: "Plain bra",
    from: null,
    adultOnly: true,
  },
  {
    id: "mindfront-f-one-piece-swimsuit-01",
    slot: "dress",
    label: "F one piece swimsuit 01",
    from: null,
  },
  {
    id: "punkduck-female-strapless-bodysuit",
    slot: "dress",
    label: "Female strapless bodysuit",
    from: null,
    adultOnly: true,
  },
  {
    id: "punkduck-halterneck-romper",
    slot: "dress",
    label: "Halterneck romper",
    from: null,
  },
  {
    id: "punkduck-one-piece-bikini01",
    slot: "dress",
    label: "One piece bikini01",
    from: null,
  },
  {
    id: "punkduck-shapewear",
    slot: "dress",
    label: "Shapewear",
    from: null,
    adultOnly: true,
  },
  {
    id: "joepal-crude-high-socks",
    slot: "legwear",
    label: "Crude high socks",
    from: null,
  },
  {
    id: "toigo-lace-frill-socks",
    slot: "legwear",
    label: "Lace frill socks",
    from: null,
  },
  {
    id: "culturalibre-hero-heroine-gloves-1",
    slot: "glove",
    label: "Hero heroine gloves 1",
    from: null,
  },
  {
    id: "culturalibre-hero-heroine-gloves-2",
    slot: "glove",
    label: "Hero heroine gloves 2",
    from: null,
  },
  {
    id: "culturalibre-hero-heroine-gloves-3",
    slot: "glove",
    label: "Hero heroine gloves 3",
    from: null,
  },
  {
    id: "culturalibre-hero-heroine-gloves-4",
    slot: "glove",
    label: "Hero heroine gloves 4",
    from: null,
  },
  {
    id: "culturalibre-hero-heroine-gloves-5",
    slot: "glove",
    label: "Hero heroine gloves 5",
    from: null,
  },
  {
    id: "learning-mma-fighting-gloves",
    slot: "glove",
    label: "Mma fighting gloves",
    from: null,
  },
  { id: "toigo-gloves-long", slot: "glove", label: "Gloves long", from: null },
  {
    id: "toigo-gloves-medium",
    slot: "glove",
    label: "Gloves medium",
    from: null,
  },
  {
    id: "toigo-gloves-short",
    slot: "glove",
    label: "Gloves short",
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
  { id: "overalls", slot: "dress", label: "Bib overalls", from: "overalls" },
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
  { id: "bathrobe", slot: "dress", label: "Bathrobe", from: null },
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
  {
    id: "courier-jacket",
    slot: "outer",
    label: "Night runner jacket",
    from: COURIER_OUTFIT,
  },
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
  {
    id: "thorn-crown",
    slot: "hat",
    label: "Thorn crown",
    from: null,
  },
  { id: "xmas-cap", slot: "hat", label: "Christmas cap", from: null },
  { id: "bag-on-head", slot: "hat", label: "Paper bag costume", from: null },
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
  adultOnly?: true;
}[];

/** One catalog row. */
export type Garment = (typeof GARMENTS)[number];
/** One garment id from `GARMENTS`. */
export type GarmentId = Garment["id"];

/** Garments repainted onto another's cloth (garments.json "fit"): the same
 * shape under a new texture, so they share its body tuck. */
const SHARED_TUCK: Partial<Record<GarmentId, GarmentId>> = {
  barong: "button-up",
  "football-jersey": "boat-neck-tee",
  "track-jacket": "moto-jacket",
  bomber: "moto-jacket",
  "courier-jacket": "moto-jacket",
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
  GARMENTS.find((g) => g.id === id && garmentAvailable(g));

/** Whether a garment is available at the active age tier. */
export function garmentAvailable(g: Garment): boolean {
  return !("adultOnly" in g) || allows(activeTier(), "adult-clothing");
}

/** The garments for one slot, in catalog order. */
export const garmentsIn = (slot: Slot): Garment[] =>
  GARMENTS.filter((g) => g.slot === slot && garmentAvailable(g));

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
  [COURIER_OUTFIT]: ["classic-tee", "cargo-pants", "courier-jacket"],
  "filipiniana-terno": ["filipiniana", "full-maxi-skirt"],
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

/** Longest wear code decodeWear accepts. The network look check
 * (isLookShape) uses the same limit, so a look that validates also travels. */
export const MAX_WEAR_CODE = 400;

/** The wear a code describes; null when malformed or against the rules. */
export function decodeWear(code: unknown): Wear | null {
  if (typeof code !== "string" || code.length > MAX_WEAR_CODE) return null;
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

/** Render-only fitted shorts for short or open-front dresses whose hems can
 * lift in seated poses. Saved wear and the closet slot rules stay independent. */
export function liningOf(wear: Wear): Worn | undefined {
  const dress = wear.dress;
  if (wear.bottom || (dress?.id !== "sundress" && dress?.id !== "bathrobe")) {
    return undefined;
  }
  return { id: "bikini-bottom-one", color: dress.color };
}

/** Wear with a garment put on in `color` (and `fabricId`, if it is one). A
 * one-piece takes off the top and bottom; a top or bottom takes off a one-piece, and the half it leaves bare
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

/** Wear with a layer (outerwear, legwear, gloves) or an accessory (a hat, a
 * bag, a belt, a scarf) taken off. Tops, bottoms and one-pieces are only ever
 * swapped, never left bare. */
export function takeOff(wear: Wear, slot: Slot): Wear {
  if (
    !["outer", "legwear", "hat", "bag", "belt", "scarf", "glove"].includes(slot)
  )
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
