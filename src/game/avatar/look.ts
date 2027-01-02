// The doll's look: every closet catalog (skin, hair, makeup, shoes, face,
// piercings, swimsuits; the outfits and their garments are in wardrobe.ts),
// the Look type, its validator, and the short codes that pack a face, makeup,
// piercings, limbs and swimsuit into strings. Looks go over the network as
// flat maps of short strings, so new parts are optional fields with codes
// that older looks can omit. Catalog ids double as shop item ids (shop.ts).
// Codes are positional: add new catalog entries and parts only at the end.
// cspell:ignore sagerfrogs

import { isGait } from "./gaits.ts";
import {
  BROWS,
  BROW_TUNES,
  DEFAULT_BROW_TUNE,
  type BrowTune,
} from "./brows.ts";
import { isColor } from "../core/color.ts";
import { IRIS_PATTERNS, type IrisPattern } from "./irisPatterns.ts";
import {
  OUTFITS,
  decodeWear,
  garmentAsset,
  type GarmentId,
  type Outfit,
  type Slot,
} from "./wardrobe.ts";
import { decodeJewelry } from "./jewelry.ts";
import { decodeHair } from "./hairCode.ts";

export { BROWS, isColor, OUTFITS, type Outfit };

/** Skin tones; each id is the hex color the doll is tinted. */
export const SKINS = [
  { id: "#f8e4dc", label: "Very fair · neutral" },
  { id: "#f1d8d2", label: "Very fair · cool" },
  { id: "#f9dccf", label: "Very fair · pink" },
  { id: "#f3d4c4", label: "Porcelain" },
  { id: "#f5dab8", label: "Ivory" },
  { id: "#efd0b1", label: "Fair · warm" },
  { id: "#e7bfb0", label: "Fair · cool" },
  { id: "#f0c9a6", label: "Peach" },
  { id: "#dfbba0", label: "Light · neutral" },
  { id: "#e6b48e", label: "Golden" },
  { id: "#d9b596", label: "Sand" },
  { id: "#d4ac8a", label: "Light · olive" },
  { id: "#cdb089", label: "Light · green olive" },
  { id: "#c99b84", label: "Medium · cool" },
  { id: "#c49b72", label: "Medium · olive" },
  { id: "#d19b6d", label: "Honey" },
  { id: "#c48d68", label: "Caramel" },
  { id: "#b98a6c", label: "Medium · neutral" },
  { id: "#af7e63", label: "Tan · neutral" },
  { id: "#a97154", label: "Tan · warm" },
  { id: "#b57a4f", label: "Copper" },
  { id: "#9c6e60", label: "Brown · cool" },
  { id: "#94603f", label: "Mocha" },
  { id: "#8b5a3c", label: "Bronze" },
  { id: "#835b48", label: "Brown · neutral" },
  { id: "#7d4a37", label: "Mahogany" },
  { id: "#79513f", label: "Deep · warm" },
  { id: "#6c5049", label: "Deep · cool" },
  { id: "#5f3f31", label: "Cocoa" },
  { id: "#633c29", label: "Espresso" },
  { id: "#523b31", label: "Very deep · neutral" },
  { id: "#4b3326", label: "Umber" },
  { id: "#46342e", label: "Very deep · cool" },
  { id: "#38271f", label: "Very deep · warm" },
  { id: "#2e2220", label: "Ebony" },
] as const;

/**
 * Hair styles; each id names a doll hair model. Salon styles are locked until
 * bought. `sourceColor` marks a model that carries its own original color, so
 * the closet offers "original" for it (see `hasOriginalHairColor`).
 */
export const HAIR_STYLES = [
  { id: "sleek-side-bob", sourceColor: true, label: "Sleek side bob" },
  { id: "flip-layers", sourceColor: true, label: "Flipped layers" },
  { id: "swoop-bob", sourceColor: true, label: "Swoop bob" },
  { id: "center-bob", sourceColor: true, label: "Center bob" },
  { id: "loose-braids", sourceColor: true, label: "Loose braids" },
  { id: "fringe-bob", sourceColor: true, label: "Fringe bob" },
  { id: "flared-bob", sourceColor: true, label: "Flared bob" },
  { id: "long-bangs", sourceColor: true, label: "Long hair with bangs" },
  { id: "wispy-bob", sourceColor: true, label: "Wispy bob" },
  { id: "round-bob", sourceColor: true, label: "Round bob" },
  { id: "swept-lob", sourceColor: true, label: "Swept lob" },
  { id: "curly-top-bun", sourceColor: true, label: "Curled top bun" },
  { id: "waves", sourceColor: true, label: "Glossy waves" },
  { id: "ponytail", label: "Snatched pony" },
  { id: "buns", label: "Double buns" },
  // Salon styles: sold by the stylist, see shop.ts.
  { id: "sleek-bob", label: "Sleek bob" },
  { id: "curl-cloud", label: "Curl cloud" },
  { id: "bob", sourceColor: true, label: "Bob with bangs" },
  { id: "braids", label: "Knotless braids" },
  { id: "afro", label: "Afro" },
  { id: "ringlet-afro", sourceColor: true, label: "Victorian afro" },
  { id: "long-straight", sourceColor: true, label: "Sleek layers with bangs" },
  { id: "choppy-layers", sourceColor: true, label: "Choppy layers" },
  { id: "long-curly", label: "Long curls" },
  { id: "mid-straight", sourceColor: true, label: "Long straight layers" },
  { id: "mid-wavy", sourceColor: true, label: "Shoulder waves" },
  { id: "mid-curly", sourceColor: true, label: "Shoulder curls" },
  { id: "curly-bob", sourceColor: true, label: "Curly bob" },
  { id: "spiral-curls", sourceColor: true, label: "Spiral curls" },
  { id: "kinky-puff", sourceColor: true, label: "Kinky puff" },
  { id: "pixie", label: "Pixie" },
  { id: "mermaid", sourceColor: true, label: "Mermaid waves" },
  {
    id: "wispy-layers",
    sourceColor: true,
    label: "Long layers with wispy bangs",
  },
  { id: "shag", sourceColor: true, label: "Shaggy bob" },
  { id: "coils", sourceColor: true, label: "Fuzzy coils" },
  { id: "low-pony", label: "Twisted tie-back" },
  { id: "pigtails", sourceColor: true, label: "Twin braids" },
  { id: "top-knot", sourceColor: true, label: "Braided top knot" },
  // textured styles
  { id: "locs", label: "Locs" },
  { id: "box-braids", label: "Box braids" },
  { id: "cornrows", label: "Cornrows" },
  { id: "bantu-knots", label: "Bantu knots" },
  { id: "twist-out", label: "Twist-out" },
  { id: "puffs", sourceColor: true, label: "Puffs" },
  // braids built in Blender (art/doll/blender/hair_built.py, #396)
  { id: "knotless", label: "Small knotless braids" },
  { id: "knotless-waist", label: "Waist-length knotless" },
  { id: "jumbo-box", label: "Jumbo box braids" },
  { id: "goddess", label: "Goddess braids" },
  { id: "braid-pony", label: "Braided high pony" },
  { id: "braided-pigtails", sourceColor: true, label: "Braided pigtails" },
  { id: "bow-braids", sourceColor: true, label: "Braids with bows" },
  // createaccess's sculpt (art/doll/blender/refit_hair.py)
  { id: "braided-tieback", label: "Braided tie-back" },
  // head coverings: the hair color tints the cloth
  { id: "hijab", label: "Hijab" },
  { id: "head-wrap", label: "Head wrap" },
  { id: "turban", label: "Turban" },
  // short cuts
  { id: "crop", sourceColor: true, label: "Crop" },
  { id: "textured", sourceColor: true, label: "Textured top" },
  { id: "swept", sourceColor: true, label: "Side sweep" },
  { id: "fringe", sourceColor: true, label: "Fringe" },
  // close-cropped: a buzz cut, shaved sides over a short top, bald (no hair
  // model at all), and slicked edges with baby hairs along the hairline
  { id: "buzz", label: "Rounded crop" },
  { id: "shaved-sides", label: "Shaved sides" },
  { id: "bald", label: "Bald" },
  { id: "edges", label: "Edge-up" },
  // long and mid-length, ponytails and a bun, bobs
  { id: "rapunzel", sourceColor: true, label: "Long half-up knot" },
  { id: "long-waves", sourceColor: true, label: "Long waves" },
  { id: "polybit-waves", sourceColor: true, label: "Waist-length waves" },
  { id: "polybit-pony", sourceColor: true, label: "Elegant low ponytail" },
  { id: "fishtail", sourceColor: true, label: "French braid" },
  { id: "messy-french-braid", sourceColor: true, label: "Messy French braid" },
  { id: "spiky-pony", label: "Spiky high pony" },
  { id: "layered-long", sourceColor: true, label: "Layered waves" },
  { id: "sleek-side", sourceColor: true, label: "Side-swept long" },
  { id: "high-pony", label: "High ponytail" },
  { id: "twin-tails", label: "Twin tails" },
  { id: "lob", sourceColor: true, label: "Curled-under bob" },
  { id: "blunt-bob", sourceColor: true, label: "Blunt bob" },
  { id: "sidebob", sourceColor: true, label: "Inverted bob" },
  { id: "side-fringe", sourceColor: true, label: "Fringed bob" },
  { id: "messy-bun", sourceColor: true, label: "Sleek bun" },
  // and the short cuts and a mohawk
  { id: "quiff", sourceColor: true, label: "Quiff" },
  { id: "side-part", label: "Messy curly crop" },
  { id: "tousled", sourceColor: true, label: "Tousled" },
  { id: "messy-curls", label: "Messy shag" },
  { id: "crew", sourceColor: true, label: "Crew cut" },
  { id: "slick-back", sourceColor: true, label: "Slick back" },
  { id: "mop", label: "Mop top" },
  { id: "pompadour", label: "Pompadour" },
  { id: "mohawk", label: "Mohawk" },
  { id: "spiky-crop", label: "Spiky twin tufts" },
  // the cuts people ask for now (art/doll/blender/doll_hair.py COMMUNITY
  // and refit_hair.py): bobs, layers and updos
  { id: "italian-bob", sourceColor: true, label: "Italian bob" },
  { id: "french-bob", sourceColor: true, label: "French bob" },
  { id: "butterfly", label: "Butterfly cut" },
  { id: "wolf-cut", label: "Micro-bang crop" },
  { id: "bixie", label: "Bixie" },
  { id: "collarbone-lob", sourceColor: true, label: "Collarbone lob" },
  { id: "claw-clip", sourceColor: true, label: "Claw-clip updo" },
  { id: "messy-top-bun", sourceColor: true, label: "Messy top bun" },
  { id: "low-bun", label: "Low bun" },
  { id: "slick-pony", sourceColor: true, label: "Slick-back pony" },
  { id: "half-up-pony", sourceColor: true, label: "Half-up pony" },
  { id: "two-braids", label: "Boxer braids" },
  { id: "short-curls", label: "Short curls" },
  // miccall's "Female hairs" (refit_hair.py): hair-card styles
  { id: "wavy-fringe", sourceColor: true, label: "Wavy fringe long" },
  { id: "swept-waves", sourceColor: true, label: "Swept short waves" },
  { id: "face-frame", sourceColor: true, label: "Face-framing long" },
  { id: "curl-updo", sourceColor: true, label: "Curled half updo" },
  { id: "side-pony", sourceColor: true, label: "Swept-back waves" },
  { id: "hime-cut", sourceColor: true, label: "Hime cut" },
  { id: "high-bun-pony", sourceColor: true, label: "High bun and tail" },
  { id: "straight-bangs", sourceColor: true, label: "Straight with bangs" },
  // Vincent Page's "FREE 21 Realtime man Hairstyles collection" (women's
  // cuts; refit_hair.py)
  { id: "tousled-pony", sourceColor: true, label: "Tousled low ponytail" },
  { id: "choppy-half-bun", sourceColor: true, label: "Choppy half-up bun" },
  { id: "pony-bangs", sourceColor: true, label: "Long ponytail with bangs" },
  { id: "bangs-bob", sourceColor: true, label: "Bob with blunt bangs" },
  { id: "braid-tail", label: "Curled high pony" },
  { id: "layered-bangs", sourceColor: true, label: "Long layers with bangs" },
  { id: "rolled-updo", sourceColor: true, label: "Rolled low updo" },
  { id: "wavy-bob", sourceColor: true, label: "Half-up knot bob" },
  { id: "bangs-top-knot", label: "Bangs and top knot" },
  { id: "choppy-crop", sourceColor: true, label: "Choppy crop" },
  { id: "swept-curls", sourceColor: true, label: "Long side-swept layers" },
  { id: "side-tail", sourceColor: true, label: "Low side tail" },
  { id: "center-waves", sourceColor: true, label: "Center-part waves" },
  { id: "curled-ends", sourceColor: true, label: "Long with curled ends" },
  // five sculpts from his "12 Real-time woman Hairstyles collection 09"
  { id: "temple-braids", label: "Long with temple braids" },
  { id: "curl-locks", label: "Layered flip with curls" },
  { id: "crown-braid-curls", label: "Braided crown curls" },
  { id: "ringlets", label: "Ringlets with side bangs" },
  { id: "bubble-pigtails", label: "Bubble pigtails" },
  // and short cuts, locs and a man bun
  { id: "curtains", label: "Curtain bangs" },
  { id: "messy-fringe", sourceColor: true, label: "Messy fringe" },
  { id: "ivy-league", sourceColor: true, label: "Ivy League" },
  { id: "short-locs", label: "Short locs, taper" },
  { id: "man-bun", label: "Man bun" },
  // fourteen men's cuts from his "FREE Male Fashion Hair collection 01"
  { id: "faux-hawk", sourceColor: true, label: "Faux hawk" },
  { id: "mop-fringe", sourceColor: true, label: "Shaggy mop" },
  { id: "wavy-side-part", sourceColor: true, label: "Wavy side part" },
  { id: "middle-part-flow", sourceColor: true, label: "Middle-part flow" },
  { id: "bowl-cut", sourceColor: true, label: "Bowl cut" },
  { id: "center-curtains", sourceColor: true, label: "Center-part curtains" },
  { id: "slick-half-tail", sourceColor: true, label: "Slicked-back half tail" },
  { id: "swept-side-part", sourceColor: true, label: "Swept side part" },
  { id: "fade-crop", sourceColor: true, label: "Skin fade crop" },
  { id: "undercut-swoop", sourceColor: true, label: "Undercut swoop" },
  { id: "fade-quiff", sourceColor: true, label: "Quiff with fade" },
  { id: "textured-fade", sourceColor: true, label: "Textured crop fade" },
  { id: "tousled-fringe", sourceColor: true, label: "Tousled fringe" },
  { id: "curly-top", sourceColor: true, label: "Curly top" },
  { id: "coily-crop", sourceColor: true, label: "Coily crop" },
  { id: "tousled-flow", sourceColor: true, label: "Tousled flow" },
  { id: "shag-mullet", sourceColor: true, label: "Shaggy mullet" },
  { id: "messy-quiff", sourceColor: true, label: "Messy quiff" },
  { id: "slick-undercut", sourceColor: true, label: "Slicked-back undercut" },
  { id: "french-crop-fade", sourceColor: true, label: "French crop fade" },
  { id: "textured-crop", label: "Textured crop" },
  { id: "slick-side-part", sourceColor: true, label: "Slick side part" },
  { id: "swoop-fringe", label: "Side-swept fringe" },
  { id: "messy-crop", label: "Messy crop" },
  { id: "long-slick", label: "Long slicked back" },
  { id: "brushed-up", label: "Brushed-up crop" },
  { id: "braided-mohawk", sourceColor: true, label: "Braided mohawk" },
  { id: "curly-taper", sourceColor: true, label: "Curly taper" },
  { id: "long-half-up", label: "Long half up" },
  { id: "viking-undercut", label: "Viking undercut" },
  { id: "slicked-flow", label: "Slicked flow" },
] as const;

/** Hair colors as hex ids; the Blowout Bar's are locked until bought. */
export const HAIR_COLORS = [
  { id: "#1b1014", label: "Ink" },
  { id: "#4a2a1c", label: "Espresso" },
  { id: "#b77a3e", label: "Honey" },
  { id: "#f1d78f", label: "Platinum" },
  { id: "#ff4fb3", label: "Bubblegum" },
  { id: "#7b4dff", label: "Ultraviolet" },
  { id: "#7ee8a2", label: "Mint soda" },
  // the Blowout Bar's colors, sold at the salon
  { id: "#c0c0c8", label: "Silver fox" },
  { id: "#ff8a3d", label: "Copper" },
  { id: "#3a6bff", label: "Sapphire" },
  { id: "#ffb3d9", label: "Cotton candy" },
] as const;

/** Lipsticks; `swatch` is the color the closet shows. */
export const LIPS = [
  { id: "lips-hot-pink-glam", label: "Hot pink glam", swatch: "#e8338a" },
  { id: "lips-burgundy-cherry", label: "Cherry", swatch: "#7d1030" },
  { id: "lips-nude-pink-gloss", label: "Nude gloss", swatch: "#d38f8a" },
  { id: "lips-90s-caramel-ombre", label: "90s caramel", swatch: "#b06a4a" },
  // Beauty supply testers, see shop.ts.
  { id: "lips-chrome-berry", label: "Chrome berry", swatch: "#9b2a6e" },
  {
    id: "lips-blue-raspberry-gloss",
    label: "Blue raspberry gloss",
    swatch: "#3d6fe0",
  },
  { id: "lips-red-carpet", label: "Red carpet", swatch: "#c8102e" },
  { id: "lips-mauve-velvet", label: "Mauve velvet", swatch: "#a0607a" },
  { id: "lips-coral-pop", label: "Coral pop", swatch: "#ff6f61" },
  { id: "lips-plum-noir", label: "Plum noir", swatch: "#4a1030" },
  { id: "lips-peach-fizz", label: "Peach fizz", swatch: "#f2a07b" },
  { id: "lips-brick-matte", label: "Brick matte", swatch: "#9c3b2a" },
  { id: "lips-bare-balm", label: "Bare balm", swatch: "#c98f86" },
  // nudes for every skin tone, fair to deep
  { id: "lips-petal-nude", label: "Petal nude", swatch: "#dba5a2" },
  { id: "lips-pink-champagne", label: "Pink champagne", swatch: "#e3aaa6" },
  { id: "lips-rosy-beige", label: "Rosy beige", swatch: "#c98a7e" },
  { id: "lips-warm-sand", label: "Warm sand", swatch: "#c49276" },
  { id: "lips-toffee", label: "Toffee", swatch: "#a8705a" },
  { id: "lips-cinnamon", label: "Cinnamon", swatch: "#8e5442" },
  { id: "lips-cocoa", label: "Cocoa", swatch: "#6e3d32" },
  { id: "lips-espresso-nude", label: "Espresso nude", swatch: "#4e2a24" },
  // pinks
  { id: "lips-ballet-pink", label: "Ballet pink", swatch: "#f0a6b8" },
  { id: "lips-dusty-rose", label: "Dusty rose", swatch: "#b8707a" },
  { id: "lips-rosewood", label: "Rosewood", swatch: "#9e4f5c" },
  { id: "lips-watermelon", label: "Watermelon", swatch: "#ff5c7a" },
  { id: "lips-doll-pink", label: "Doll pink", swatch: "#ff4fa3" },
  // reds
  { id: "lips-classic-red", label: "Classic red", swatch: "#b5121b" },
  { id: "lips-blue-red", label: "Blue red", swatch: "#a3001e" },
  { id: "lips-orange-red", label: "Orange red", swatch: "#e33b1f" },
  { id: "lips-raspberry", label: "Raspberry", swatch: "#b0154f" },
  { id: "lips-wine", label: "Wine", swatch: "#5c0a1e" },
  // corals and oranges
  { id: "lips-papaya", label: "Papaya", swatch: "#ff8a63" },
  { id: "lips-tangerine", label: "Tangerine", swatch: "#ff7a2f" },
  { id: "lips-terracotta", label: "Terracotta", swatch: "#b5543a" },
  // berries and browns
  { id: "lips-berry-crush", label: "Berry crush", swatch: "#8a1d4a" },
  { id: "lips-black-cherry", label: "Black cherry", swatch: "#3a0a18" },
  { id: "lips-90s-brown", label: "90s brown", swatch: "#7a4a3a" },
  { id: "lips-mocha", label: "Mocha", swatch: "#8a5a48" },
  { id: "lips-chocolate", label: "Chocolate", swatch: "#4a261c" },
  // bold and fantasy
  { id: "lips-grape-soda", label: "Grape soda", swatch: "#5e2a7a" },
  { id: "lips-electric-violet", label: "Electric violet", swatch: "#7b2fff" },
  { id: "lips-lilac", label: "Lilac", swatch: "#b89ae0" },
  { id: "lips-cobalt", label: "Cobalt", swatch: "#2a3fbf" },
  { id: "lips-navy", label: "Navy", swatch: "#1a2050" },
  { id: "lips-teal", label: "Teal", swatch: "#1f8a8a" },
  { id: "lips-emerald", label: "Emerald", swatch: "#1a7a4a" },
  { id: "lips-mint", label: "Mint", swatch: "#8fe3c0" },
  { id: "lips-neon-orange", label: "Neon orange", swatch: "#ff6a00" },
  { id: "lips-gold-leaf", label: "Gold leaf", swatch: "#c9a24a" },
  { id: "lips-silver", label: "Silver", swatch: "#b8b8c4" },
  { id: "lips-jet-black", label: "Jet black", swatch: "#15101a" },
] as const;

/** Outfit tints as hex ids; the Thrift Temple dyes are locked until bought. */
export const OUTFIT_COLORS = [
  { id: "#ff2f9a", label: "Fuchsia" },
  { id: "#ffb02e", label: "Amber" },
  { id: "#9b5cff", label: "Violet" },
  { id: "#e8e2ff", label: "Chrome" },
  { id: "#141018", label: "Midnight" },
  { id: "#3fe0d0", label: "Aqua" },
  // Thrift Temple dyes, see shop.ts.
  { id: "#c9a227", label: "Mustard" },
  { id: "#6b7a2a", label: "Olive" },
  { id: "#b5502a", label: "Rust" },
  { id: "#3a5a8a", label: "Faded denim" },
  { id: "#f2e6c8", label: "Cream" },
  { id: "#6a1a2a", label: "Burgundy" },
] as const;

/**
 * Eyeshadow colors as hex ids; the beauty supply testers are locked until
 * bought.
 */
export const EYESHADOWS = [
  { id: "#d23cff", label: "Orchid" },
  { id: "#ff2f9a", label: "Fuchsia" },
  { id: "#ffb02e", label: "Amber" },
  { id: "#3fe0d0", label: "Lagoon" },
  { id: "#8a5a3c", label: "Bronze" },
  // The prototype's space-buns regular wore this without it being pickable.
  { id: "#7b4dff", label: "Ultraviolet" },
  // Beauty supply testers, see shop.ts.
  { id: "#ffd1f0", label: "Cotton candy" },
  { id: "#2e7dff", label: "Electric blue" },
] as const;

/** Idle animations a doll can hold. */
export const MOODS = [
  { id: "idle", label: "Idle" },
  { id: "pose", label: "Pose" },
  { id: "dance", label: "Dance" },
  { id: "sit", label: "Sit" },
  { id: "lean", label: "Lean" },
] as const;

type Option = { readonly id: string; readonly label: string };
type IdOf<T extends readonly Option[]> = T[number]["id"];

/** One of HAIR_STYLES' ids. */
export type HairStyle = IdOf<typeof HAIR_STYLES>;

/**
 * Styles taken out of the closet because their models were beyond saving, and
 * the style each now wears. The ids stay valid, so saves and online looks that
 * wear one keep working; their models are kept in archive/hair/ in case they
 * can be improved later.
 */
export const ARCHIVED_HAIR = {
  ponytail: "pony-bangs",
  braids: "braid-pony",
  "box-braids": "two-braids",
  locs: "short-locs",
  // the same MakeHuman model as layered-long (#1157)
  butterfly: "layered-long",
} as const satisfies Partial<Record<HairStyle, HairStyle>>;

/** The styles the closet offers: every style but the archived ones. */
export const CLOSET_HAIR_STYLES = HAIR_STYLES.filter(
  ({ id }) => !Object.hasOwn(ARCHIVED_HAIR, id),
);

/** Styles that wear another style's model: the two salon styles share their
 * neighbor's, and archived styles wear their replacement's. */
export const HAIR_MODEL: Partial<Record<HairStyle, HairStyle>> = {
  "sleek-bob": "bob",
  "curl-cloud": "mid-curly",
  ...ARCHIVED_HAIR,
};

/** The style whose model file (`hair-<id>.glb`) a style wears. */
export const hairModelOf = (style: HairStyle): HairStyle =>
  HAIR_MODEL[style] ?? style;

/** Authored defaults of models whose separate bow can take an independent dye. */
const HAIR_BOW_COLORS: Partial<Record<HairStyle, string>> = {
  "bow-braids": "#d15463",
  "polybit-pony": "#2e2e2e",
};

/** The authored color of a hair model's separate bow, if it has one. */
export function hairBowColor(style: HairStyle): string | undefined {
  return HAIR_BOW_COLORS[hairModelOf(style)];
}

/** Original-color selection follows the actual source-backed model, including aliases. */
export function hasOriginalHairColor(style: HairStyle): boolean {
  return HAIR_STYLES.some(
    (entry) => entry.id === hairModelOf(style) && "sourceColor" in entry,
  );
}

/** A saved original-color selection has a dye fallback on a model without it. */
export function hairColorForStyle(style: HairStyle, color: string): string {
  return color === "original" && !hasOriginalHairColor(style)
    ? "#1b1014"
    : color;
}

/** Shoes: sneakers for everyone, the rest from Platform Palace. */
export const SHOES = [
  { id: "sneakers", label: "Sneakers" },
  { id: "platforms", label: "Platforms" },
  { id: "boots", label: "Boots" },
  { id: "low-top-sneakers", label: "Low-top sneakers" },
  { id: "high-top-sneakers", label: "High-top sneakers" },
  { id: "chunky-sneakers", label: "Chunky sneakers" },
  { id: "running-shoes", label: "Running shoes" },
  { id: "tennis-shoes", label: "Tennis shoes" },
  { id: "loafers", label: "Loafers" },
  { id: "oxfords", label: "Oxfords" },
  { id: "monk-straps", label: "Monk straps" },
  { id: "saddle-shoes", label: "Saddle shoes" },
  { id: "mary-janes", label: "Mary Janes" },
  { id: "t-bar-shoes", label: "T-bar shoes" },
  { id: "ballet-flats", label: "Ballet flats" },
  { id: "bow-flats", label: "Bow ballet flats" },
  { id: "floral-flats", label: "Floral ballet flats" },
  { id: "ankle-boots", label: "Ankle boots" },
  { id: "foldover-boots", label: "Foldover boots" },
  { id: "rain-boots", label: "Rain boots" },
  { id: "stiletto-booties", label: "Stiletto booties" },
  { id: "slingback-heels", label: "Slingback heels" },
  { id: "go-go-platforms", label: "Go-go platforms" },
  { id: "block-heel-boots", label: "Block-heel boots" },
  { id: "biker-boots", label: "Biker boots" },
  { id: "riding-boots", label: "Riding boots" },
  { id: "winter-boots", label: "Winter boots" },
  { id: "knee-high-boots", label: "Knee-high boots" },
  { id: "gladiator-sandals", label: "Gladiator sandals" },
  { id: "flip-flops", label: "Flip-flops" },
  { id: "hero-boots-1", label: "Hero boots 1" },
  { id: "hero-boots-2", label: "Hero boots 2" },
  { id: "hero-boots-3", label: "Hero boots 3" },
  { id: "hero-boots-4", label: "Hero boots 4" },
  { id: "hero-boots-5", label: "Hero boots 5" },
  { id: "heroine-boots-1", label: "Heroine boots 1" },
  { id: "heroine-boots-2", label: "Heroine boots 2" },
  { id: "heroine-boots-3", label: "Heroine boots 3" },
  { id: "heroine-boots-4", label: "Heroine boots 4" },
  { id: "male-boots", label: "Male boots" },
  { id: "pirate-boots", label: "Pirate boots" },
  { id: "toigo-flats", label: "Toigo flats" },
] as const;
/** One of SHOES' ids. */
export type Shoe = IdOf<typeof SHOES>;
/** Whether a value is one of SHOES' ids. */
export const isShoe = (value: unknown): value is Shoe =>
  SHOES.some((s) => s.id === value);

/** The shoes each outfit comes with, when the look picks none. */
const OUTFIT_SHOES: Record<Outfit, Shoe> = {
  flares: "sneakers",
  mini: "platforms",
  fur: "boots",
  jeans: "sneakers",
  shorts: "sneakers",
  blouse: "platforms",
  "tracksuit-y2k": "sneakers",
  "baby-tee-mini": "platforms",
  "sequin-slip": "platforms",
  "glam-faux-fur": "boots",
  "corset-maxi": "platforms",
  "cargo-crop": "sneakers",
  sundress: "platforms",
  "hoodie-bikers": "sneakers",
  "denim-shirt": "sneakers",
  "striped-shirt": "sneakers",
  puffer: "sneakers",
  "white-tee": "sneakers",
  suit: "sneakers",
  overalls: "sneakers",
  "night-runner": "sneakers",
  "filipiniana-terno": "platforms",
};

/** The shoes a look wears: its own pick, else the outfit's. */
export const shoesOf = (look: Look): Shoe =>
  isShoe(look.shoes) ? look.shoes : OUTFIT_SHOES[look.outfit];

/** One of MOODS' ids. */
export type Mood = IdOf<typeof MOODS>;

/** Eye colors for the 3D doll's irises. */
export const EYE_COLORS = [
  { id: "#6b3f22", label: "Brown" },
  { id: "#3a2216", label: "Deep brown" },
  { id: "#8a6a2e", label: "Hazel" },
  { id: "#3f7a4a", label: "Green" },
  { id: "#3d6fa8", label: "Blue" },
  { id: "#7d8790", label: "Gray" },
  { id: "#8e4dff", label: "Violet" },
  { id: "#b5762a", label: "Honey amber" },
  { id: "#9fc8e8", label: "Ice blue" },
  { id: "#1f8a5a", label: "Emerald" },
] as const;

/** Body shapes; the index travels in the face code. */
export const FIGURES = [
  { id: "classic", label: "Hourglass" },
  { id: "curvy", label: "Curvy" },
  { id: "slim", label: "Slim" },
  { id: "athletic", label: "Athletic" },
  { id: "plus", label: "Plus-size" },
] as const;

/** The original slider order remains stable in saved face codes. */
const BASE_FACE_SLIDERS = [
  { id: "eyeSize", label: "Eye size" },
  { id: "eyeTilt", label: "Eye tilt" },
  { id: "nose", label: "Nose width" },
  { id: "lips", label: "Lip fullness" },
  { id: "cheeks", label: "Cheekbones" },
  { id: "jaw", label: "Jaw" },
] as const;

/** Independent anatomy adjustments, stored after the original face code. */
const FINE_FACE_SLIDERS = [
  { id: "noseLength", label: "Nose length" },
  { id: "noseBridge", label: "Nose bridge" },
  { id: "noseTip", label: "Nose tip angle" },
  { id: "mouthWidth", label: "Mouth width" },
  { id: "chinHeight", label: "Chin height" },
  { id: "chinDepth", label: "Chin depth" },
  // appended later: never reorder, saved codes are positional
  { id: "faceWidth", label: "Face width" },
  { id: "lipCorners", label: "Lip corners" },
  { id: "upperLip", label: "Upper lip" },
  { id: "lowerLip", label: "Lower lip" },
  { id: "eyeSpacing", label: "Eye spacing" },
  { id: "eyeHeight", label: "Eye height" },
  { id: "foreheadHeight", label: "Forehead" },
  { id: "cheekFullness", label: "Cheek fullness" },
  // the eye shader, not a shape key: iris radius about ±15%, and the dark
  // limbal rim (-1 none, 0 subtle, 1 strong) (#1689)
  { id: "irisSize", label: "Iris size" },
  { id: "limbalRing", label: "Limbal ring" },
] as const;

/** Face sliders, -1..1; ids are the doll model's shape-key names. */
export const FACE_SLIDERS = [
  ...BASE_FACE_SLIDERS,
  ...FINE_FACE_SLIDERS,
] as const;

/** Face presets: the first of each group is the base face (no shape key);
 * the rest are the doll model's keys `<group>_<id>`. */
export const EYE_SHAPES = [
  { id: "almond", label: "Almond" },
  { id: "round", label: "Round" },
  { id: "hooded", label: "Hooded" },
  { id: "upturned", label: "Upturned" },
  { id: "downturned", label: "Downturned" },
  // a smooth lid with no crease (HumanDoll maps it onto the hooded key)
  { id: "monolid", label: "Monolid" },
  { id: "narrow", label: "Narrow" },
  { id: "open", label: "Open" },
  { id: "soft-almond", label: "Soft almond" },
] as const;
/** Nose presets; see EYE_SHAPES. */
export const NOSES = [
  { id: "straight", label: "Straight" },
  { id: "button", label: "Button" },
  { id: "narrow", label: "Narrow" },
  { id: "wide", label: "Wide" },
  { id: "roman", label: "Roman" },
] as const;
/** Lip shape presets; see EYE_SHAPES. */
export const LIP_SHAPES = [
  { id: "natural", label: "Natural" },
  { id: "full", label: "Full" },
  { id: "thin", label: "Thin" },
  { id: "heart", label: "Heart" },
  { id: "wide", label: "Wide" },
  { id: "rounded", label: "Rounded" },
  { id: "cupid", label: "Defined Cupid’s bow" },
  { id: "top-full", label: "Fuller upper lip" },
  { id: "bottom-full", label: "Fuller lower lip" },
] as const;
/** Face shape presets; see EYE_SHAPES. */
export const FACE_SHAPES = [
  { id: "oval", label: "Oval" },
  { id: "round", label: "Round" },
  { id: "heart", label: "Heart" },
  { id: "square", label: "Square" },
  { id: "diamond", label: "Diamond" },
] as const;

/** Each preset group, its face field and its shape-key prefix. */
export const FACE_PRESETS = [
  { field: "eyeShape", key: "eye", options: EYE_SHAPES },
  { field: "noseShape", key: "nose", options: NOSES },
  { field: "lipShape", key: "lips", options: LIP_SHAPES },
  { field: "faceShape", key: "face", options: FACE_SHAPES },
] as const;

/** One of FACE_SLIDERS' ids. */
export type FaceSlider = IdOf<typeof FACE_SLIDERS>;
/** One of FIGURES' ids. */
export type Figure = IdOf<typeof FIGURES>;

/**
 * Everything the face code carries: slider values in -1..1, figure, eye color
 * and the four presets.
 */
export type Face = Record<FaceSlider, number> & {
  figure: Figure;
  eyeColor: string;
  /** The right eye's own color (heterochromia); unset means both eyes wear
   * `eyeColor`. */
  eyeColorRight?: string;
  /** The iris's pattern (irisPatterns.ts); the eye color tints it. */
  irisPattern: IrisPattern;
  eyeShape: IdOf<typeof EYE_SHAPES>;
  noseShape: IdOf<typeof NOSES>;
  lipShape: IdOf<typeof LIP_SHAPES>;
  faceShape: IdOf<typeof FACE_SHAPES>;
};

/** The base face: gently softened features, with a little definition in the
 * eyes and cheeks. The closet can take every feature further in either
 * direction; the starting face should feel polished before makeup. */
export const DEFAULT_FACE: Face = {
  eyeSize: 0.2,
  eyeTilt: 0.1,
  nose: -0.1,
  lips: 0.1,
  cheeks: 0.1,
  jaw: -0.1,
  noseLength: 0,
  noseBridge: 0,
  noseTip: 0,
  mouthWidth: 0,
  chinHeight: 0,
  chinDepth: 0,
  faceWidth: 0,
  lipCorners: 0,
  upperLip: 0,
  lowerLip: 0,
  eyeSpacing: 0,
  eyeHeight: 0,
  foreheadHeight: 0,
  cheekFullness: 0,
  irisSize: 0,
  limbalRing: 0,
  figure: "classic",
  eyeColor: "#6b3f22",
  irisPattern: "painted",
  eyeShape: "almond",
  noseShape: "straight",
  lipShape: "natural",
  faceShape: "oval",
};

// A face travels inside the look as one short string, because looks go over
// the network as flat maps of short strings. One letter per slider (a..u is
// -1..1 in steps of 0.1), then the body shape's and eye color's indexes.
const STEPS = "abcdefghijklmnopqrstu";

/**
 * Packs a face into its short code: a letter per slider (rounded to 0.1,
 * clamped to -1..1), then single-digit indexes for figure, eye color and each
 * preset. Catalog indexes stay single-digit. Optional anatomy adjustments
 * follow `~`; an RGB iris color follows `|`, and a second `|` color is the
 * right eye's own (the left segment may be empty when the left eye wears a
 * catalog color). A textured iris pattern follows `^` as its base-36 catalog
 * index, after the fine letters and before any `|`; the painted iris writes
 * nothing. Original codes stay readable.
 */
export function encodeFace(face: Face): string {
  const slider = (v: number) =>
    STEPS[Math.round((Math.max(-1, Math.min(1, v)) + 1) * 10)];
  return (
    BASE_FACE_SLIDERS.map((s) => slider(face[s.id])).join("") +
    FIGURES.findIndex((b) => b.id === face.figure) +
    Math.max(
      0,
      EYE_COLORS.findIndex((c) => c.id === face.eyeColor),
    ) +
    FACE_PRESETS.map((g) =>
      Math.max(
        0,
        g.options.findIndex((o) => o.id === face[g.field]),
      ),
    ).join("") +
    fineCode(face, slider) +
    irisPatternCode(face) +
    eyeColorCode(face)
  );
}

/** `^` and the pattern's base-36 index; "" for the painted iris, so every face
 * saved before patterns existed encodes as it did. */
function irisPatternCode(face: Face): string {
  const i = IRIS_PATTERNS.findIndex((p) => p.id === face.irisPattern);
  return i > 0 ? `^${i.toString(36)}` : "";
}

/** The `|left|right` iris colors: nothing for catalog eyes alike, `|left` for
 * a custom color, `|left|right` (left possibly empty) for two colors. */
function eyeColorCode(face: Face): string {
  const left = EYE_COLORS.some((c) => c.id === face.eyeColor)
    ? ""
    : face.eyeColor;
  const right = face.eyeColorRight ?? "";
  if (right) return `|${left}|${right}`;
  return left ? `|${left}` : "";
}

/** `~` and the fine slider letters up to the last nonzero one ("" when all
 * are 0): trailing zeros stay off the wire, decode treats them as missing. */
function fineCode(face: Face, slider: (v: number) => string): string {
  const letters = FINE_FACE_SLIDERS.map((s) => slider(face[s.id]));
  while (letters.length && letters[letters.length - 1] === STEPS[10])
    letters.pop();
  return letters.length ? `~${letters.join("")}` : "";
}

/** The brow sliders as one letter each (a-u, like the face sliders). */
export function encodeBrowTune(tune: BrowTune): string {
  return BROW_TUNES.map(
    (s) => STEPS[Math.round((Math.max(-1, Math.min(1, tune[s.id])) + 1) * 10)],
  ).join("");
}

/** The brow sliders a code describes; null when malformed. */
export function decodeBrowTune(value: unknown): BrowTune | null {
  if (typeof value !== "string" || !/^[a-u]{4}$/.test(value)) return null;
  const tune: BrowTune = { ...DEFAULT_BROW_TUNE };
  for (const [i, s] of BROW_TUNES.entries())
    tune[s.id] = (STEPS.indexOf(value[i]) - 10) / 10;
  return tune;
}

/** A look's brow sliders, or none for looks that never touched them. */
export function browTuneOf(look: { browTune?: string | undefined }): BrowTune {
  return decodeBrowTune(look.browTune) ?? DEFAULT_BROW_TUNE;
}

/** The face a look's code describes; null when the code is malformed. */
export function decodeFace(value: unknown): Face | null {
  if (typeof value !== "string") return null;
  const [packed, color, right, ...extra] = value.split("|");
  const [head, pattern, ...carets] = packed.split("^");
  const [code, fine, ...tail] = head.split("~");
  // a pattern index is one or two base-36 digits, never 0 (painted writes none)
  const irisPattern =
    pattern === undefined
      ? IRIS_PATTERNS[0]
      : /^[1-9a-z][0-9a-z]?$/.test(pattern)
        ? IRIS_PATTERNS[parseInt(pattern, 36)]
        : undefined;
  if (
    !irisPattern ||
    carets.length ||
    tail.length ||
    (fine !== undefined &&
      // older saves wrote fewer fine sliders: the rest stay 0
      (fine.length > FINE_FACE_SLIDERS.length || !/^[a-u]+$/.test(fine)))
  )
    return null;
  // an empty left color is only a placeholder before a right eye color
  if (
    extra.length ||
    (color !== undefined && !isColor(color) && !(color === "" && right)) ||
    (right !== undefined && !isColor(right))
  )
    return null;
  const base = BASE_FACE_SLIDERS.length + 2;
  // codes from before the face presets stop after the eye color
  if (
    typeof code !== "string" ||
    (code.length !== base && code.length !== base + FACE_PRESETS.length) ||
    !/^[a-u]+[0-9]+$/.test(code)
  )
    return null;
  const face: Face = { ...DEFAULT_FACE };
  for (const [i, s] of BASE_FACE_SLIDERS.entries()) {
    const step = STEPS.indexOf(code[i]);
    if (step < 0) return null;
    face[s.id] = (step - 10) / 10;
  }
  const body = FIGURES[Number(code[BASE_FACE_SLIDERS.length])];
  const eye = EYE_COLORS[Number(code[BASE_FACE_SLIDERS.length + 1])];
  if (!body || !eye) return null;
  if (fine)
    for (const [i, letter] of [...fine].entries())
      face[FINE_FACE_SLIDERS[i].id] = (STEPS.indexOf(letter) - 10) / 10;
  face.figure = body.id;
  face.eyeColor = color || eye.id;
  face.irisPattern = irisPattern.id;
  if (right) face.eyeColorRight = right;
  for (const [i, g] of FACE_PRESETS.entries()) {
    if (code.length === base) break;
    const option = g.options[Number(code[base + i])];
    if (!option) return null;
    Object.assign(face, { [g.field]: option.id });
  }
  return face;
}

/**
 * A face for a doll whose look has none (NPCs), varied by its seed so a crowd
 * does not share one face. Same seed, same face.
 */
export function seededFace(seed: number): Face {
  let x = Math.floor(seed * 9301 + 49297) >>> 0 || 1;
  const next = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
  const pick = <T>(list: readonly T[]): T =>
    list[Math.floor(next() * list.length)];
  const face: Face = { ...DEFAULT_FACE };
  // Keep the range around a softly polished face so random variation does
  // not produce extreme proportions; the closet still allows the full range.
  for (const s of FACE_SLIDERS) {
    const variation = next() * 0.4 - 0.2;
    face[s.id] = Math.round((DEFAULT_FACE[s.id] + variation) * 10) / 10;
  }
  face.figure = pick(FIGURES).id;
  // natural eye colors only; violet is a closet pick
  face.eyeColor = pick(EYE_COLORS.filter((c) => c.id !== "#8e4dff")).id;
  face.eyeShape = pick(["almond", "upturned", "round"] as const);
  face.noseShape = pick(["straight", "button", "narrow"] as const);
  face.lipShape = pick(["natural", "full", "heart"] as const);
  face.faceShape = pick(["oval", "heart", "diamond", "round"] as const);
  return face;
}

/** Light makeup for an NPC: a polished look, varied by seed. */
export function seededMakeup(seed: number): Makeup {
  // Scramble the seed across 32 bits (mulberry32 integer hash) so small NPC
  // seeds (1..500) distribute evenly across low and high bit ranges.
  let t = (Math.floor(seed) + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const n = (t ^ (t >>> 14)) >>> 0;
  const more = Math.imul(n ^ (n >>> 16), 0x45d9f3b) >>> 0;
  return {
    liner: (["none", "thin", "thin", "winged"] as const)[n % 4],
    gloss: (["matte", "satin", "satin", "glossy"] as const)[(n >>> 2) % 4],
    blush: (["rose", "peach", "berry", "coral"] as const)[(n >>> 4) % 4],
    blushStrength: "soft",
    highlight: (["champagne", "rose-gold", "icy"] as const)[(n >>> 6) % 3],
    shadowStyle: (["none", "none", "wash", "wash", "halo"] as const)[
      (n >>> 8) % 5
    ],
    // some strangers have freckles, a few wear glasses
    freckles: (["none", "none", "none", "light", "lots"] as const)[
      (n >>> 10) % 5
    ],
    glasses: (
      [
        "none",
        "none",
        "none",
        "none",
        "none",
        "none",
        "round",
        "cat-eye",
        "square",
        "wayfarer",
        "aviator",
        "panto",
        "oval",
      ] as const
    )[(n >>> 13) % 13],
    // strangers come with marks too, now and then
    vitiligo: (
      ["none", "none", "none", "none", "none", "light", "patchy"] as const
    )[(n >>> 16) % 7],
    birthmark: (
      [
        "none",
        "none",
        "none",
        "none",
        "port-wine",
        "cafe-au-lait",
        "moles",
      ] as const
    )[(n >>> 19) % 7],
    // a few strangers wear a bindi or hearing aids
    bindi: (["none", "none", "none", "none", "none", "red", "gold"] as const)[
      (n >>> 22) % 7
    ],
    hearing: (
      ["none", "none", "none", "none", "none", "none", "beige", "pink"] as const
    )[(n >>> 25) % 8],
    // mostly a plain lip, sometimes ombre or a blurred stain
    lipLiner: "soft",
    lipStyle: (["full", "full", "full", "ombre", "blurred"] as const)[
      (n >>> 28) % 5
    ],
    // their frames come in a few colors, and some are sunglasses (the bits
    // above are spent, so these take a second mix of the seed)
    frameColor: (
      [
        "black",
        "black",
        "tortoise",
        "gold",
        "silver",
        "clear",
        "white",
        "red",
      ] as const
    )[more % 8],
    lens: (
      [
        "clear",
        "clear",
        "clear",
        "smoke",
        "brown",
        "gradient-brown",
        "rose",
        "gold-mirror",
      ] as const
    )[(more >>> 3) % 8],
    // strangers wear natural lashes, cheeks and contour; the choices are
    // for players at the mirror
    lashes: (["natural", "natural", "wispy", "full"] as const)[
      (more >>> 6) % 4
    ],
    blushStyle: "apples",
    highlightStyle: "classic",
    bronzer: "none",
    contour: "soft",
    aegyoSal: "none",
    lowerLiner: "none",
    linerColor: "black",
    lashColor: "black",
    lowerLashes: "none",
    underEye: "none",
    dimples: "none",
    smileLines: "none",
    skinTexture: "smooth",
    blemishes: "none",
    scar: "none",
    redness: "none",
    pigment: "none",
    tanLines: "none",
  };
}

/** A look's face, or the default for looks from before the 3D doll. */
export function faceOf(look: Look): Face {
  return decodeFace(look.face) ?? DEFAULT_FACE;
}

/** Eyeliner styles. */
export const LINERS = [
  { id: "none", label: "No liner" },
  { id: "thin", label: "Thin line" },
  { id: "winged", label: "Winged" },
  { id: "smoky", label: "Smoky" },
  { id: "graphic", label: "Graphic" },
  { id: "bold", label: "Bold" },
  { id: "cat", label: "Cat eye" },
  { id: "puppy", label: "Puppy" },
  { id: "rimmed", label: "Rimmed" },
  { id: "floating", label: "Floating" },
] as const;

/** Liner on the lower lid: the waterline (dark, or white to open the eye)
 * and the inner corner, worn with or without an upper liner. */
export const LOWER_LINERS = [
  { id: "none", label: "None" },
  { id: "waterline", label: "Dark waterline" },
  { id: "white-waterline", label: "White waterline" },
  { id: "inner-corner", label: "Inner corner" },
  { id: "inner-wing", label: "Inner corner wing" },
  { id: "full-rim", label: "Waterline + inner corner" },
] as const;

/** Eyeliner colors, for the upper and lower liner; `swatch` is the closet
 * chip. Black is the ink every liner wore before the choice. */
export const LINER_COLORS = [
  { id: "black", label: "Black", swatch: "#0e060a" },
  { id: "brown", label: "Brown", swatch: "#4a2a1c" },
  { id: "white", label: "White", swatch: "#f4eae8" },
  { id: "navy", label: "Navy", swatch: "#1a2050" },
  { id: "cobalt", label: "Cobalt", swatch: "#2a3fbf" },
  { id: "emerald", label: "Emerald", swatch: "#1a7a4a" },
  { id: "purple", label: "Purple", swatch: "#6a2fbf" },
  { id: "burgundy", label: "Burgundy", swatch: "#6a1830" },
  { id: "pink", label: "Hot pink", swatch: "#ff4fa3" },
  { id: "silver", label: "Silver", swatch: "#b8b8c4" },
] as const;

/** Mascara colors for the lash cards; black is what every doll wore. */
export const LASH_COLORS = [
  { id: "black", label: "Black", swatch: "#0d0609" },
  { id: "brown", label: "Brown", swatch: "#4a2a1c" },
  { id: "navy", label: "Navy", swatch: "#1a2050" },
  { id: "burgundy", label: "Burgundy", swatch: "#6a1830" },
  { id: "blue", label: "Electric blue", swatch: "#2a6fdf" },
  { id: "purple", label: "Purple", swatch: "#6a2fbf" },
  { id: "green", label: "Green", swatch: "#1a7a4a" },
  { id: "pink", label: "Hot pink", swatch: "#ff4fa3" },
  { id: "white", label: "White", swatch: "#e8e0e0" },
] as const;

/** Under-eye shadow: circles as a soft or deep shade, or bags, a shadowed
 * pouch with a lit ridge (unlike aegyo sal, which is only the lit puff). */
export const UNDER_EYE = [
  { id: "none", label: "None" },
  { id: "soft", label: "Soft circles" },
  { id: "deep", label: "Deep circles" },
  { id: "bags", label: "Eye bags" },
] as const;

/** Dimples: a soft shadow dot beside each mouth corner, on the chin, or both. */
export const DIMPLES = [
  { id: "none", label: "None" },
  { id: "cheeks", label: "Cheek dimples" },
  { id: "chin", label: "Chin dimple" },
  { id: "both", label: "Cheeks and chin" },
] as const;

/** Smile lines: the folds from the nose wings around the mouth. */
export const SMILE_LINES = [
  { id: "none", label: "None" },
  { id: "soft", label: "Soft" },
  { id: "defined", label: "Defined" },
] as const;

/** Skin texture: how much the baked pores and a fine grain show. */
export const SKIN_TEXTURES = [
  { id: "smooth", label: "Smooth" },
  { id: "soft-pores", label: "Soft pores" },
  { id: "pores", label: "Visible pores" },
] as const;

/** Blemishes: small reddened spots on the forehead, cheeks and chin. */
export const BLEMISHES = [
  { id: "none", label: "None" },
  { id: "few", label: "A few" },
  { id: "some", label: "Some" },
  { id: "breakout", label: "Breakout" },
] as const;

/** A scar: a thin pale line, where it sits. */
export const SCARS = [
  { id: "none", label: "None" },
  { id: "brow", label: "Through the brow" },
  { id: "cheek", label: "Cheek" },
  { id: "chin", label: "Chin" },
  { id: "lip", label: "Upper lip" },
] as const;

/** Persistent redness, the skin's own and not blush: rosy cheeks and nose,
 * rosacea's blotches with fine broken capillaries, or the butterfly across
 * the nose bridge and upper cheeks. */
export const REDNESS = [
  { id: "none", label: "None" },
  { id: "rosy", label: "Rosy" },
  { id: "rosacea", label: "Rosacea" },
  { id: "butterfly", label: "Butterfly" },
] as const;

/** Hyperpigmentation: darker patches where sun and hormones leave them. */
export const PIGMENT = [
  { id: "none", label: "None" },
  { id: "melasma", label: "Melasma" },
  { id: "sun-spots", label: "Sun spots" },
  { id: "lip-shadow", label: "Upper lip shadow" },
] as const;

/** Tan lines on the face: paler skin where something kept the sun off. */
export const TAN_LINES = [
  { id: "none", label: "None" },
  { id: "sunglasses", label: "Sunglasses" },
  { id: "cap", label: "Cap" },
] as const;

/** Lower lashes, painted under the lower lid (the lash card is upper only). */
export const LOWER_LASHES = [
  { id: "none", label: "None" },
  { id: "soft", label: "Soft" },
  { id: "doll", label: "Doll" },
  { id: "spiky", label: "Spiky" },
] as const;

/** Lash looks: the card texture every doll wears (natural is the one every
 * look wore before the choice). */
export const LASHES = [
  { id: "natural", label: "Natural" },
  { id: "wispy", label: "Wispy" },
  { id: "full", label: "Full volume" },
  { id: "doll", label: "Doll" },
  { id: "cat", label: "Cat flick" },
  { id: "spiky", label: "Spiky" },
  // real strand meshes (MakeHuman's CC0 eyelash packs, fitted in Blender by
  // art/doll/blender/eyelashes.py): the painted card is hidden for these
  { id: "mh-natural", label: "Strands: natural" },
  { id: "mh-thick", label: "Strands: thick" },
  { id: "mh-wispy", label: "Strands: wispy" },
  { id: "mh-default", label: "Classic cards" },
  { id: "mh-default-2", label: "Classic cards, long" },
] as const;

/** The lash looks that are fitted meshes rather than the painted card. */
export type MeshLashId = Extract<IdOf<typeof LASHES>, `mh-${string}`>;

/** Whether a lash look is a fitted mesh (its `mh-` ids) and not the card. */
export function isMeshLash(id: IdOf<typeof LASHES>): id is MeshLashId {
  return id.startsWith("mh-");
}

/** Lip finishes. */
export const GLOSSES = [
  { id: "matte", label: "Matte" },
  { id: "satin", label: "Satin" },
  { id: "glossy", label: "Glossy" },
  { id: "glass", label: "Glass" },
  { id: "metallic", label: "Metallic" },
  { id: "glitter", label: "Glitter" },
] as const;

/** Lip liner: soft is a gentle deepening at the edge (every look before the
 * liner choice wore it); contrast is a 90s brown edge whatever the lipstick. */
export const LIP_LINERS = [
  { id: "soft", label: "Soft" },
  { id: "none", label: "No liner" },
  { id: "defined", label: "Defined" },
  { id: "overlined", label: "Overlined" },
  { id: "contrast", label: "90s brown" },
] as const;

/** How lipstick is laid on: all over, deeper at the edges fading to a light
 * center (ombre), or a just-bitten stain in the middle (blurred). */
export const LIP_STYLES = [
  { id: "full", label: "Full" },
  { id: "ombre", label: "Ombre" },
  { id: "blurred", label: "Blurred" },
  { id: "gradient", label: "Gradient" },
  { id: "two-tone", label: "Two-tone" },
  { id: "dark-edge", label: "Dark edge" },
] as const;

/** Where blush sits; apples is the cheek mask every look wore before the
 * choice. */
export const BLUSH_STYLES = [
  { id: "apples", label: "Apples" },
  { id: "draped", label: "Draped" },
  { id: "lifted", label: "Lifted" },
  { id: "sunburn", label: "Sunburn" },
  { id: "doll", label: "Doll circles" },
  { id: "igari", label: "Under-eye (igari)" },
  { id: "c-shape", label: "C-shape halo" },
  { id: "flush", label: "All-over flush" },
  { id: "stripe", label: "80s stripe" },
  { id: "pop", label: "Cheek pop" },
  { id: "sculpt", label: "Blush contour" },
] as const;

/** Where highlighter sits; classic is the placement every look wore before
 * the choice. */
export const HIGHLIGHT_STYLES = [
  { id: "classic", label: "Classic" },
  { id: "beam", label: "Cheekbone beam" },
  { id: "glazed", label: "Glazed" },
  { id: "inner-glow", label: "Inner glow" },
] as const;

/** Bronzer shades, warmed at the temples, under the cheekbones and along
 * the jaw; `swatch` is the closet chip, transparent for none. */
export const BRONZERS = [
  { id: "none", label: "No bronzer", swatch: "#00000000" },
  { id: "golden", label: "Golden", swatch: "#c98a52" },
  { id: "warm", label: "Warm tan", swatch: "#a8663c" },
  { id: "deep", label: "Deep", swatch: "#7a4426" },
  { id: "rosy", label: "Rosy bronze", swatch: "#b86a4e" },
] as const;

/** How hard the cheek, nose and jaw contour is sculpted; soft is the
 * contour every look wore before the choice. */
export const CONTOURS = [
  { id: "soft", label: "Soft" },
  { id: "none", label: "None" },
  { id: "sculpted", label: "Sculpted" },
  { id: "chiseled", label: "Chiseled" },
] as const;

/** Blush colors; `swatch` is the closet chip, transparent for none. */
export const BLUSHES = [
  { id: "none", label: "No blush", swatch: "#00000000" },
  { id: "rose", label: "Rose", swatch: "#ff6c9a" },
  { id: "peach", label: "Peach", swatch: "#ff9a76" },
  { id: "berry", label: "Berry", swatch: "#c2306e" },
  { id: "coral", label: "Coral", swatch: "#ff5a5a" },
  { id: "bronze", label: "Bronze", swatch: "#b5653a" },
  { id: "pink", label: "Baby pink", swatch: "#ff8fb8" },
  { id: "mauve", label: "Mauve", swatch: "#c98aa8" },
  { id: "plum", label: "Plum", swatch: "#8a3f6a" },
  { id: "terracotta", label: "Terracotta", swatch: "#c7684a" },
  { id: "apricot", label: "Apricot", swatch: "#ffb07a" },
  { id: "cherry", label: "Cherry", swatch: "#d8304c" },
  { id: "lilac", label: "Lilac", swatch: "#c9a0e8" },
  { id: "fuchsia", label: "Fuchsia", swatch: "#ff2fa0" },
  { id: "brick", label: "Brick", swatch: "#a9442f" },
  { id: "nude", label: "Nude", swatch: "#c9907a" },
] as const;

/** How strongly blush is painted. */
export const STRENGTHS = [
  { id: "soft", label: "Soft" },
  { id: "medium", label: "Medium" },
  { id: "bold", label: "Bold" },
] as const;

/** Highlighter shades; `swatch` is the closet chip, transparent for none. */
export const HIGHLIGHTERS = [
  { id: "none", label: "No highlighter", swatch: "#00000000" },
  { id: "champagne", label: "Champagne", swatch: "#f7e2b5" },
  { id: "rose-gold", label: "Rose gold", swatch: "#f2b8a2" },
  { id: "icy", label: "Icy pearl", swatch: "#e6f2ff" },
  { id: "bronze", label: "Bronze glow", swatch: "#d79a5c" },
  { id: "pearl", label: "Pearl", swatch: "#f3f0ea" },
  { id: "gold", label: "Gold", swatch: "#f0cf7a" },
  { id: "peach", label: "Peach glow", swatch: "#ffcfae" },
  { id: "lilac", label: "Lilac pearl", swatch: "#e2cdf5" },
  { id: "opal", label: "Opal", swatch: "#e8f6ee" },
  { id: "copper", label: "Copper", swatch: "#d98a5a" },
] as const;

/** How eyeshadow is placed around the eye. */
export const SHADOW_STYLES = [
  { id: "wash", label: "Wash" },
  { id: "cut-crease", label: "Cut crease" },
  { id: "smoky", label: "Smoky" },
  { id: "halo", label: "Halo" },
  { id: "none", label: "No eyeshadow" },
] as const;

/** Freckle amounts. */
export const FRECKLES = [
  { id: "none", label: "None" },
  { id: "light", label: "A few" },
  { id: "lots", label: "Lots" },
  { id: "bridge", label: "Nose bridge" },
  { id: "scattered", label: "Scattered" },
  { id: "dense", label: "Dense" },
] as const;

/** Aegyo sal: the soft puff under the eye lit up, with its crease below. */
export const AEGYO_SAL = [
  { id: "none", label: "None" },
  { id: "soft", label: "Soft" },
  { id: "defined", label: "Defined" },
] as const;

/** Vitiligo: patches of skin without pigment, painted on the face. */
export const VITILIGO = [
  { id: "none", label: "None" },
  { id: "light", label: "A few patches" },
  { id: "patchy", label: "Patchy" },
] as const;

/** Birthmarks, painted on the face. */
export const BIRTHMARKS = [
  { id: "none", label: "None" },
  { id: "port-wine", label: "Port-wine stain" },
  { id: "cafe-au-lait", label: "Café-au-lait patch" },
  { id: "moles", label: "Beauty marks" },
  { id: "mole-lip-l", label: "Lip mole · left" },
  { id: "mole-lip-r", label: "Lip mole · right" },
  { id: "mole-eye", label: "Under-eye mole" },
  { id: "mole-cheek", label: "Cheek mole" },
  { id: "mole-chin", label: "Chin mole" },
  { id: "mole-brow", label: "Brow mole" },
] as const;

/** Glasses frames (art/doll/blender/eyewear.py fits each to the doll; one
 * base-36 code character; new ones go on the end). */
export const GLASSES = [
  { id: "none", label: "No glasses" },
  { id: "round", label: "Round" },
  { id: "cat-eye", label: "Cat-eye" },
  { id: "square", label: "Square" },
  { id: "wayfarer", label: "Wayfarer" },
  { id: "aviator", label: "Aviator" },
  { id: "panto", label: "Panto" },
  { id: "oval", label: "Oval" },
  { id: "sport", label: "Sport wrap" },
  { id: "shield", label: "Shield" },
  { id: "round-goggles", label: "Round goggles" },
  { id: "sagerfrogs-02", label: "Sagerfrog glasses 02" },
  { id: "sagerfrogs-03", label: "Sagerfrog glasses 03" },
  { id: "sagerfrogs-04", label: "Sagerfrog glasses 04" },
  { id: "covid-goggles", label: "Protective goggles" },
  { id: "goggles", label: "Goggles" },
] as const;

/** What a frame is made in. */
export const FRAME_COLORS = [
  { id: "black", label: "Black", swatch: "#141414" },
  { id: "tortoise", label: "Tortoiseshell", swatch: "#5b3418" },
  { id: "gold", label: "Gold", swatch: "#c9a24a" },
  { id: "silver", label: "Silver", swatch: "#b8bcc2" },
  { id: "rose-gold", label: "Rose gold", swatch: "#c98f7a" },
  { id: "clear", label: "Clear", swatch: "#d9dde0" },
  { id: "white", label: "White", swatch: "#f2f0ec" },
  { id: "red", label: "Red", swatch: "#a3162c" },
  { id: "pink", label: "Pink", swatch: "#e58fb0" },
  { id: "navy", label: "Navy", swatch: "#1d2a4a" },
] as const;

/** Lens tints: clear for glasses, the rest make any frame sunglasses. */
export const LENSES = [
  { id: "clear", label: "Clear", swatch: "#e8eef2" },
  { id: "smoke", label: "Smoke", swatch: "#2b2d31" },
  { id: "brown", label: "Brown", swatch: "#5a3a22" },
  { id: "gradient-brown", label: "Brown fade", swatch: "#8a6040" },
  { id: "rose", label: "Rose", swatch: "#d98a9a" },
  { id: "blue", label: "Blue", swatch: "#3d6fb0" },
  { id: "green", label: "Green", swatch: "#3f6b46" },
  { id: "yellow", label: "Yellow", swatch: "#e6c84a" },
  { id: "gold-mirror", label: "Gold mirror", swatch: "#d4af37" },
  { id: "silver-mirror", label: "Silver mirror", swatch: "#c0c6cc" },
] as const;

/** Bindis: a dot between the brows (swatch colors live in faceCanvas.ts). */
export const BINDIS = [
  { id: "none", label: "None" },
  { id: "red", label: "Red" },
  { id: "gold", label: "Gold" },
  { id: "black", label: "Black" },
  { id: "plum", label: "Plum" },
] as const;

/** Hearing aids worn behind both ears, in a shell color. */
export const HEARING_AIDS = [
  { id: "none", label: "None" },
  { id: "beige", label: "Beige" },
  { id: "pink", label: "Pink" },
  { id: "teal", label: "Teal" },
] as const;

/**
 * The makeup bag's choices, one id per catalog. `blush`, `highlight`,
 * `linerColor` and `lashColor` may instead hold a custom `#rrggbb` color.
 */
export type Makeup = {
  liner: IdOf<typeof LINERS>;
  gloss: IdOf<typeof GLOSSES>;
  blush: string;
  blushStrength: IdOf<typeof STRENGTHS>;
  highlight: string;
  shadowStyle: IdOf<typeof SHADOW_STYLES>;
  freckles: IdOf<typeof FRECKLES>;
  glasses: IdOf<typeof GLASSES>;
  vitiligo: IdOf<typeof VITILIGO>;
  birthmark: IdOf<typeof BIRTHMARKS>;
  bindi: IdOf<typeof BINDIS>;
  hearing: IdOf<typeof HEARING_AIDS>;
  lipLiner: IdOf<typeof LIP_LINERS>;
  lipStyle: IdOf<typeof LIP_STYLES>;
  frameColor: IdOf<typeof FRAME_COLORS>;
  lens: IdOf<typeof LENSES>;
  lashes: IdOf<typeof LASHES>;
  blushStyle: IdOf<typeof BLUSH_STYLES>;
  highlightStyle: IdOf<typeof HIGHLIGHT_STYLES>;
  bronzer: IdOf<typeof BRONZERS>;
  contour: IdOf<typeof CONTOURS>;
  aegyoSal: IdOf<typeof AEGYO_SAL>;
  lowerLiner: IdOf<typeof LOWER_LINERS>;
  linerColor: string;
  lashColor: string;
  lowerLashes: IdOf<typeof LOWER_LASHES>;
  underEye: IdOf<typeof UNDER_EYE>;
  dimples: IdOf<typeof DIMPLES>;
  smileLines: IdOf<typeof SMILE_LINES>;
  skinTexture: IdOf<typeof SKIN_TEXTURES>;
  blemishes: IdOf<typeof BLEMISHES>;
  scar: IdOf<typeof SCARS>;
  redness: IdOf<typeof REDNESS>;
  pigment: IdOf<typeof PIGMENT>;
  tanLines: IdOf<typeof TAN_LINES>;
};

/** Makeup for looks without a makeup code. */
export const DEFAULT_MAKEUP: Makeup = {
  liner: "none",
  gloss: "satin",
  blush: "none",
  blushStrength: "soft",
  highlight: "none",
  shadowStyle: "none",
  freckles: "none",
  glasses: "none",
  vitiligo: "none",
  birthmark: "none",
  bindi: "none",
  hearing: "none",
  lipLiner: "soft",
  lipStyle: "full",
  frameColor: "black",
  lens: "clear",
  lashes: "natural",
  blushStyle: "apples",
  highlightStyle: "classic",
  bronzer: "none",
  contour: "soft",
  aegyoSal: "none",
  lowerLiner: "none",
  linerColor: "black",
  lashColor: "black",
  lowerLashes: "none",
  underEye: "none",
  dimples: "none",
  smileLines: "none",
  skinTexture: "smooth",
  blemishes: "none",
  scar: "none",
  redness: "none",
  pigment: "none",
  tanLines: "none",
};

// Makeup travels as one short code, like the face: one base-36 digit per
// choice (0-9 then a-z), each the option's index in its catalog. Once any
// catalog passes 36 options the code starts with MAKEUP_WIDE and spends two
// digits a choice (1296 options), so catalogs have no practical cap. Parts
// added later go on the end, so older, shorter codes still decode (the new
// parts at their defaults).
const MAKEUP_PARTS = [
  ["liner", LINERS],
  ["gloss", GLOSSES],
  ["blush", BLUSHES],
  ["blushStrength", STRENGTHS],
  ["highlight", HIGHLIGHTERS],
  ["shadowStyle", SHADOW_STYLES],
  ["freckles", FRECKLES],
  ["glasses", GLASSES],
  ["vitiligo", VITILIGO],
  ["birthmark", BIRTHMARKS],
  ["bindi", BINDIS],
  ["hearing", HEARING_AIDS],
  ["lipLiner", LIP_LINERS],
  ["lipStyle", LIP_STYLES],
  ["frameColor", FRAME_COLORS],
  ["lens", LENSES],
  ["lashes", LASHES],
  ["blushStyle", BLUSH_STYLES],
  ["highlightStyle", HIGHLIGHT_STYLES],
  ["bronzer", BRONZERS],
  ["contour", CONTOURS],
  ["aegyoSal", AEGYO_SAL],
  ["lowerLiner", LOWER_LINERS],
  ["linerColor", LINER_COLORS],
  ["lashColor", LASH_COLORS],
  ["lowerLashes", LOWER_LASHES],
  ["underEye", UNDER_EYE],
  ["dimples", DIMPLES],
  ["smileLines", SMILE_LINES],
  ["skinTexture", SKIN_TEXTURES],
  ["blemishes", BLEMISHES],
  ["scar", SCARS],
  ["redness", REDNESS],
  ["pigment", PIGMENT],
  ["tanLines", TAN_LINES],
] as const;
/** Where the frame color sits in the code, and the colors the frames came in
 * before it did. */
const FRAME_COLOR_AT = MAKEUP_PARTS.findIndex(([key]) => key === "frameColor");
const OLD_FRAME_COLORS: Partial<
  Record<Makeup["glasses"], Makeup["frameColor"]>
> = { round: "gold", "cat-eye": "pink" };
/** The code's length before freckles, glasses, bindis and hearing aids. */
const MAKEUP_V1 = 6;
/** Marks a wide code: two base-36 digits per part. */
const MAKEUP_WIDE = "!";

/**
 * Packs makeup into its code: one base-36 digit per catalog part, followed by optional
 * RGB blush and highlighter values (and optional liner and mascara RGB values).
 * Older catalog-only and 2-color codes stay readable.
 */
export function encodeMakeup(m: Makeup): string {
  const indexes = MAKEUP_PARTS.map(([key, list]) =>
    Math.max(
      0,
      list.findIndex((o) => o.id === m[key]),
    ),
  );
  const wide = indexes.some((i) => i >= 36);
  const code =
    (wide ? MAKEUP_WIDE : "") +
    indexes.map((i) => i.toString(36).padStart(wide ? 2 : 1, "0")).join("");
  const blush = isColor(m.blush) ? m.blush : "";
  const highlight = isColor(m.highlight) ? m.highlight : "";
  const liner = isColor(m.linerColor) ? m.linerColor : "";
  const lash = isColor(m.lashColor) ? m.lashColor : "";
  if (liner || lash) return `${code}|${blush}|${highlight}|${liner}|${lash}`;
  if (blush || highlight) return `${code}|${blush}|${highlight}`;
  return code;
}

/**
 * The makeup a code describes; null when malformed. Codes from before freckles
 * and glasses (6 digits) or before skin marks (8) decode with the missing
 * parts at their defaults.
 */
export function decodeMakeup(value: unknown): Makeup | null {
  if (typeof value !== "string") return null;
  const [code, ...colors] = value.split("|");
  if (
    colors.length !== 0 &&
    ((colors.length !== 2 && colors.length !== 4) ||
      colors.some((c) => c !== "" && !isColor(c)))
  )
    return null;
  if (typeof code !== "string") return null;
  const wide = code.startsWith(MAKEUP_WIDE);
  const digits = wide ? code.slice(1) : code;
  const width = wide ? 2 : 1;
  if (
    digits.length % width !== 0 ||
    digits.length < MAKEUP_V1 * width ||
    digits.length > MAKEUP_PARTS.length * width
  )
    return null;
  // how many parts the code carries; the rest keep their defaults
  const carried = digits.length / width;
  const out: Makeup = { ...DEFAULT_MAKEUP };
  for (const [i, [key, list]] of MAKEUP_PARTS.entries()) {
    if (i >= carried) break;
    const digit = digits.slice(i * width, (i + 1) * width);
    if (!/^[0-9a-z]+$/.test(digit)) return null;
    const option = list[Number.parseInt(digit, 36)];
    if (!option) return null;
    Object.assign(out, { [key]: option.id });
  }
  if (colors[0]) out.blush = colors[0];
  if (colors[1]) out.highlight = colors[1];
  if (colors[2]) out.linerColor = colors[2];
  if (colors[3]) out.lashColor = colors[3];
  // codes from before frame colors: the old frames keep the color they were
  // made in (gold rounds, pink cat-eyes)
  if (carried <= FRAME_COLOR_AT)
    out.frameColor = OLD_FRAME_COLORS[out.glasses] ?? "black";
  return out;
}

/** A look's makeup, or the default for looks from before the makeup bag. */
export function makeupOf(look: {
  makeup?: Look["makeup"] | undefined;
}): Makeup {
  return decodeMakeup(look.makeup) ?? DEFAULT_MAKEUP;
}

/** Piercing spots on the doll; each takes one of PIERCING_STYLES. */
export const PIERCING_SPOTS = [
  { id: "lip", label: "Lip" },
  { id: "nose", label: "Nose" },
  { id: "brow", label: "Eyebrow" },
  { id: "navel", label: "Belly button" },
] as const;

/**
 * Jewelry for any piercing spot; Ink & Needle's fine pieces are locked until
 * bought.
 */
export const PIERCING_STYLES = [
  { id: "none", label: "None" },
  { id: "silver-stud", label: "Silver stud" },
  { id: "silver-ring", label: "Silver ring" },
  { id: "gold-stud", label: "Gold stud" },
  { id: "gold-ring", label: "Gold ring" },
  // Ink & Needle's fine jewelry, sold at the piercing parlor
  { id: "rose-gold-stud", label: "Rose gold stud" },
  { id: "rose-gold-ring", label: "Rose gold ring" },
  { id: "diamond-stud", label: "Diamond stud" },
  { id: "opal-stud", label: "Opal stud" },
] as const;

/** One of PIERCING_SPOTS' ids. */
export type PiercingSpot = IdOf<typeof PIERCING_SPOTS>;
/** One of PIERCING_STYLES' ids. */
export type PiercingStyle = IdOf<typeof PIERCING_STYLES>;
/** The jewelry at every spot; "none" for an empty one. */
export type Piercings = Record<PiercingSpot, PiercingStyle>;

/** Every spot empty. */
export const NO_PIERCINGS: Piercings = {
  lip: "none",
  nose: "none",
  brow: "none",
  navel: "none",
};

/** One digit per spot: the style's index in PIERCING_STYLES. */
export function encodePiercings(p: Piercings): string {
  return PIERCING_SPOTS.map((s) =>
    Math.max(
      0,
      PIERCING_STYLES.findIndex((o) => o.id === p[s.id]),
    ),
  ).join("");
}

/**
 * The piercings a code describes; null unless it has exactly one valid digit
 * per spot.
 */
export function decodePiercings(code: unknown): Piercings | null {
  if (typeof code !== "string" || !/^[0-9]+$/.test(code)) return null;
  if (code.length !== PIERCING_SPOTS.length) return null;
  const out: Piercings = { ...NO_PIERCINGS };
  for (const [i, s] of PIERCING_SPOTS.entries()) {
    const style = PIERCING_STYLES[Number(code[i])];
    if (!style) return null;
    out[s.id] = style.id;
  }
  return out;
}

/** A look's piercings, or none when it has no valid code. */
export function piercingsOf(look: {
  piercings?: Look["piercings"] | undefined;
}): Piercings {
  return decodePiercings(look.piercings) ?? NO_PIERCINGS;
}

/** The limbs a doll can have a prosthesis on; each takes one of LIMB_STYLES. */
export const LIMB_SPOTS = [
  { id: "legL", label: "Left leg" },
  { id: "legR", label: "Right leg" },
] as const;

/** What a limb can be. */
export const LIMB_STYLES = [
  { id: "natural", label: "Natural" },
  { id: "prosthetic", label: "Prosthetic" },
] as const;

/** One of LIMB_SPOTS' ids. */
export type LimbSpot = IdOf<typeof LIMB_SPOTS>;
/** One of LIMB_STYLES' ids. */
export type LimbStyle = IdOf<typeof LIMB_STYLES>;
/** What each limb is; "natural" for the one she was born with. */
export type Limbs = Record<LimbSpot, LimbStyle>;

/** Every limb natural. */
export const NATURAL_LIMBS: Limbs = { legL: "natural", legR: "natural" };

/** One digit per spot: the style's index in LIMB_STYLES. */
export function encodeLimbs(l: Limbs): string {
  return LIMB_SPOTS.map((s) =>
    Math.max(
      0,
      LIMB_STYLES.findIndex((o) => o.id === l[s.id]),
    ),
  ).join("");
}

/** The limbs a code describes; null unless it has one valid digit per spot. */
export function decodeLimbs(code: unknown): Limbs | null {
  if (typeof code !== "string" || code.length !== LIMB_SPOTS.length)
    return null;
  const out: Limbs = { ...NATURAL_LIMBS };
  for (const [i, s] of LIMB_SPOTS.entries()) {
    const style = LIMB_STYLES[Number(code[i])];
    if (!style || !/^[0-9]$/.test(code[i])) return null;
    out[s.id] = style.id;
  }
  return out;
}

/** A look's limbs, all natural when it has no valid code. */
export function limbsOf(look: Pick<Look, "limbs">): Limbs {
  return decodeLimbs(look.limbs) ?? NATURAL_LIMBS;
}

/**
 * Everything a doll wears and is. The catalog fields are required; the code
 * fields are optional so older looks stay valid.
 */
export type Look = {
  /** A SKINS tone, or any RGB color a player picked (#1669). */
  skin: string;
  hairStyle: HairStyle;
  /** `#rrggbb`, or "original" for a model that keeps its own color. */
  hairColor: string;
  /** Optional RGB bow color; absent keeps the source material color. */
  tieColor?: string;
  /** A LIPS id, or a custom RGB color. */
  lips: string;
  brows: IdOf<typeof BROWS>;
  outfit: Outfit;
  /** `#rrggbb` tint for the outfit. */
  outfitColor: string;
  /** Eyeshadow color, `#rrggbb`. */
  shadow: string;
  /** encodeFace's code for the face sliders, body shape and eye color;
   * looks from before the 3D doll have none and wear DEFAULT_FACE. */
  face?: string;
  /** Custom RGB eyebrow color; looks without one use the brow design's ink. */
  browColor?: string;
  /** encodeBrowTune's code for the brow sliders; looks without one wear the
   * design as drawn. */
  browTune?: string;
  /** encodeMakeup's code; looks without one wear DEFAULT_MAKEUP. */
  makeup?: string;
  /** encodePiercings' code; looks without one have none. */
  piercings?: string;
  /** encodeJewelry's code (jewelry.ts); looks without one wear none. */
  jewelry?: string;
  /** A walk style from GAITS; looks without one walk naturally. */
  gait?: string;
  /** Shoes from SHOES; looks without them wear the outfit's own. */
  shoes?: string;
  /** encodeSwim's code: sent online so others see the swimsuit in swimwear
   * rooms. Saves keep the swimsuit apart, in `swim`. */
  swim?: string;
  /** From PRONOUNS, shown on your card online; looks without them show none. */
  pronouns?: string;
  /** The build: looks without one are feminine (the house doll). */
  body?: Body;
  /** Facial hair from BEARDS; looks without one have none. */
  beard?: Beard;
  /** encodeLimbs' code (prostheses); looks without one are all natural. */
  limbs?: string;
  /** encodeWear's code (wardrobe.ts): the garments worn, slot by slot;
   * looks without one wear their outfit's top and bottom. */
  wear?: string;
  /** encodeHair's code (hair.ts): curl, length, part, fringe and color
   * technique; looks without one wear their style's own hair. */
  hair?: string;
};

/** The two builds: separate dolls, each with its own body, skeleton and
 * fitted hair, clothes and shoes (see modelSuffix). */
export const BODIES = [
  { id: "feminine", label: "Feminine" },
  { id: "masculine", label: "Masculine" },
] as const;
export type Body = IdOf<typeof BODIES>;

/** Facial hair, painted on the face. */
export const BEARDS = [
  { id: "none", label: "None" },
  { id: "stubble", label: "Stubble" },
  { id: "short", label: "Short beard" },
  { id: "full", label: "Full beard" },
] as const;
export type Beard = IdOf<typeof BEARDS>;

/** A look's build. */
export const bodyOf = (look: Look): Body => look.body ?? "feminine";

/** Women and men are separate dolls (art/doll/blender/build_doll.py builds
 * each): a man's body, hair, clothes and shoes are the `-m` files. */
export const modelSuffix = (look: Look): "" | "-m" =>
  bodyOf(look) === "masculine" ? "-m" : "";

/** The short cuts, which the closet and shop group together. */
export const SHORT_CUTS: readonly HairStyle[] = [
  "crop",
  "textured",
  "swept",
  "fringe",
  "coils",
  "buzz",
  "shaved-sides",
  "quiff",
  "side-part",
  "tousled",
  "messy-curls",
  "crew",
  "mop",
  "pompadour",
  "spiky-crop",
];

/** Pronouns to pick from; a fixed list, so nothing else reaches others. */
export const PRONOUNS: readonly string[] = [
  "she/her",
  "they/them",
  "he/him",
  "she/they",
  "he/they",
  "they/she",
  "they/he",
  "any pronouns",
  "ask me",
];

/** The catalogs `validateLook` checks the required fields against (the
 * optional code fields are validated by their decoders instead). */
const LOOK_CATALOGS: {
  [
    K in Exclude<
      keyof Look,
      | "face"
      | "browColor"
      | "browTune"
      | "makeup"
      | "piercings"
      | "jewelry"
      | "gait"
      | "swim"
      | "shoes"
      | "pronouns"
      | "body"
      | "beard"
      | "limbs"
      | "wear"
      | "hair"
      | "tieColor"
    >
  ]: readonly {
    readonly id: Look[K];
    readonly label: string;
  }[];
} = {
  skin: SKINS,
  hairStyle: HAIR_STYLES,
  hairColor: HAIR_COLORS,
  lips: LIPS,
  brows: BROWS,
  outfit: OUTFITS,
  outfitColor: OUTFIT_COLORS,
  shadow: EYESHADOWS,
};

/** Whether `value` is the id of an entry in `catalog`. */
function isId(catalog: readonly Option[], value: unknown): boolean {
  return catalog.some((option) => option.id === value);
}

/**
 * Whether storage or network data is a valid Look: own fields only, catalog
 * entries or RGB colors, valid optional codes, and no extra fields. The
 * skin, like the other colors, may be any RGB value (#1669).
 */
export function validateLook(value: unknown): value is Look {
  if (typeof value !== "object" || value === null) return false;
  // Own enumerable fields only, so prototypes and arrays cannot sneak through.
  const fields = new Map<string, unknown>(Object.entries(value));
  const catalogs = Object.entries(LOOK_CATALOGS);
  const hasFace = fields.has("face");
  const hasBrowColor = fields.has("browColor");
  const hasBrowTune = fields.has("browTune");
  const hasMakeup = fields.has("makeup");
  const hasPiercings = fields.has("piercings");
  const hasJewelry = fields.has("jewelry");
  const hasGait = fields.has("gait");
  const hasSwim = fields.has("swim");
  const hasShoes = fields.has("shoes");
  const hasPronouns = fields.has("pronouns");
  const hasBody = fields.has("body");
  const hasBeard = fields.has("beard");
  const hasLimbs = fields.has("limbs");
  const hasWear = fields.has("wear");
  const hasHair = fields.has("hair");
  const hasTieColor = fields.has("tieColor");
  return (
    fields.size ===
      catalogs.length +
        (hasFace ? 1 : 0) +
        (hasBrowColor ? 1 : 0) +
        (hasBrowTune ? 1 : 0) +
        (hasMakeup ? 1 : 0) +
        (hasPiercings ? 1 : 0) +
        (hasJewelry ? 1 : 0) +
        (hasGait ? 1 : 0) +
        (hasSwim ? 1 : 0) +
        (hasShoes ? 1 : 0) +
        (hasPronouns ? 1 : 0) +
        (hasBody ? 1 : 0) +
        (hasBeard ? 1 : 0) +
        (hasLimbs ? 1 : 0) +
        (hasWear ? 1 : 0) +
        (hasHair ? 1 : 0) +
        (hasTieColor ? 1 : 0) &&
    (!hasWear || decodeWear(fields.get("wear")) !== null) &&
    (!hasHair || decodeHair(fields.get("hair")) !== null) &&
    (!hasTieColor || isColor(fields.get("tieColor"))) &&
    (!hasBrowColor || isColor(fields.get("browColor"))) &&
    (!hasBrowTune || decodeBrowTune(fields.get("browTune")) !== null) &&
    (!hasLimbs || decodeLimbs(fields.get("limbs")) !== null) &&
    (!hasBody || isId(BODIES, fields.get("body"))) &&
    (!hasBeard || isId(BEARDS, fields.get("beard"))) &&
    (!hasShoes || isShoe(fields.get("shoes"))) &&
    (!hasPronouns || PRONOUNS.some((p) => p === fields.get("pronouns"))) &&
    (!hasSwim || decodeSwim(fields.get("swim")) !== null) &&
    (!hasGait || isGait(fields.get("gait"))) &&
    (!hasPiercings || decodePiercings(fields.get("piercings")) !== null) &&
    (!hasJewelry || decodeJewelry(fields.get("jewelry")) !== null) &&
    (!hasFace || decodeFace(fields.get("face")) !== null) &&
    (!hasMakeup || decodeMakeup(fields.get("makeup")) !== null) &&
    catalogs.every(
      ([key, catalog]) =>
        (["skin", "hairColor", "outfitColor", "lips", "shadow"].includes(key) &&
          isColor(fields.get(key))) ||
        (key === "hairColor" && fields.get(key) === "original") ||
        isId(catalog, fields.get(key)),
    )
  );
}

/** Swimsuit styles for the Water Park and other swimwear rooms. */
export const SWIMSUITS = [
  { id: "one-piece", label: "One-piece" },
  { id: "bikini", label: "Bikini" },
  { id: "high-waist", label: "High-waisted bikini" },
  { id: "tankini", label: "Tankini" },
  { id: "racer", label: "Racer one-piece" },
  { id: "water-polo", label: "Water polo one-piece", thumbnail: false },
  { id: "lifeguard", label: "Lifeguard one-piece", thumbnail: false },
  { id: "shorts-bikini", label: "Bikini with swim shorts", thumbnail: false },
  { id: "rash-guard", label: "Long-sleeve rash guard", thumbnail: false },
  { id: "trunks", label: "Swim trunks", thumbnail: false },
  { id: "board-shorts", label: "Board shorts", thumbnail: false },
] as const;

/** One of SWIMSUITS' ids. */
export type Swimsuit = IdOf<typeof SWIMSUITS>;

/** The fitted models and body coverage for a swim look. Reuse the existing
 * community garment fits for the new styles, including the same body masks
 * and distant models. Shorts-only options include a swim top on the feminine
 * build so every style can be worn on either body. */
export function swimAssets(style: Swimsuit, body: Body) {
  const part = (key: Slot, id: GarmentId) => ({
    key,
    ...garmentAsset(key, id),
  });
  switch (style) {
    case "water-polo":
      return [part("dress", "water-polo-swimsuit")];
    case "lifeguard":
      return [part("dress", "lifeguard-swimsuit")];
    case "shorts-bikini":
      return [
        part("top", "gathered-bandeau"),
        part("bottom", "bikini-bottom-one"),
      ];
    case "rash-guard":
      return [
        part("top", "fitted-long-sleeve"),
        part("bottom", "swim-jammers"),
      ];
    case "trunks":
    case "board-shorts":
      return [
        ...(body === "feminine" ? [part("top", "gathered-bandeau")] : []),
        part(
          "bottom",
          style === "trunks"
            ? "mindfront-male-swimming-trunks-01"
            : "elvs-male-swim-shorts1",
        ),
      ];
    default:
      return [{ key: "swim", model: `swim-${style}`, tuck: `tuck_${style}` }];
  }
}

/** The Water Park look: its own save slot, so the outfit is never touched. */
export type SwimLook = {
  style: Swimsuit;
  color: string;
};

/** The swimsuit a new save starts with. */
export const DEFAULT_SWIM: SwimLook = { style: "bikini", color: "#3fe0d0" };

/** Whether a value is a valid SwimLook with exactly its two fields. */
export function validateSwim(value: unknown): value is SwimLook {
  if (typeof value !== "object" || value === null) return false;
  const fields = new Map<string, unknown>(Object.entries(value));
  return (
    fields.size === 2 &&
    isId(SWIMSUITS, fields.get("style")) &&
    isColor(fields.get("color"))
  );
}

/** A swimsuit as one short code for the online look: "style|color". */
export function encodeSwim(swim: SwimLook): string {
  return `${swim.style}|${swim.color}`;
}

/** The swimsuit a "style|color" code describes; null when malformed. */
export function decodeSwim(code: unknown): SwimLook | null {
  if (typeof code !== "string") return null;
  const [style, color, ...rest] = code.split("|");
  const swim = { style, color };
  return rest.length === 0 && validateSwim(swim) ? swim : null;
}

/** What the doll wears in a room: the swimsuit in swimwear rooms, else null. */
export function swimFor(
  room: { swimwear?: boolean },
  swim: SwimLook,
): SwimLook | null {
  return room.swimwear ? swim : null;
}

/** Whether a value is one of MOODS' ids. */
export function isMood(value: unknown): value is Mood {
  return isId(MOODS, value);
}

/** The look a new save starts with; uses only free options. */
export const DEFAULT_LOOK: Look = {
  skin: "#e6b48e",
  hairStyle: "long-waves",
  hairColor: "#1b1014",
  lips: "lips-bare-balm",
  brows: "brows-sculpted-espresso",
  outfit: "flares",
  outfitColor: "#ff2f9a",
  shadow: "#8a5a3c",
};

/**
 * Velvet Room regulars from the prototype: each look, idle mood, position
 * (`at` is [x, y, z] in meters, y the feet) and facing `rot` (radians).
 */
export const NPC_LOOKS: readonly {
  look: Look;
  mood: Mood;
  at: readonly [number, number, number];
  rot: number;
}[] = [
  {
    look: {
      skin: "#633c29",
      hairStyle: "ponytail",
      hairColor: "#f1d78f",
      lips: "lips-burgundy-cherry",
      brows: "brows-fox-snatched",
      outfit: "mini",
      outfitColor: "#ffb02e",
      shadow: "#ffb02e",
    },
    mood: "lean",
    at: [2.9, 0, -3.8],
    rot: 0.35,
  },
  {
    look: {
      skin: "#f3d4c4",
      hairStyle: "buns",
      hairColor: "#ff4fb3",
      lips: "lips-nude-pink-gloss",
      brows: "brows-feathered-honey",
      outfit: "fur",
      outfitColor: "#e8e2ff",
      shadow: "#7b4dff",
    },
    mood: "sit",
    // on the Velvet Room banquette's cushion (game/venues/nightlife/velvetRoom.ts): hips 0.48 m
    // above her origin, so the origin is the cushion's 0.55 m less that
    at: [5.1, 0.07, 1.45],
    rot: -Math.PI / 2,
  },
  {
    look: {
      skin: "#c48d68",
      hairStyle: "waves",
      hairColor: "#7b4dff",
      lips: "lips-90s-caramel-ombre",
      brows: "brows-sculpted-espresso",
      outfit: "flares",
      outfitColor: "#3fe0d0",
      shadow: "#3fe0d0",
    },
    mood: "dance",
    at: [-2.7, 0.025, 1.3],
    rot: 0.6,
  },
];
