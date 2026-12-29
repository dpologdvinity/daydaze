// The ready-made dolls the first-visit walkthrough offers (plus "customize",
// which opens the closet): a look for every skin tone, both builds
// and every figure, from straight hair to coils, locs and braids, short cuts,
// head coverings, glasses, freckles, vitiligo, hearing aids and beards, so most
// players find themselves without opening the closet. Only free pieces (no
// shop item), so a new player wears exactly what they picked.
import {
  DEFAULT_FACE,
  DEFAULT_MAKEUP,
  encodeFace,
  encodeMakeup,
  encodePiercings,
  type Face,
  type Look,
  type Makeup,
  NO_PIERCINGS,
} from "./look.ts";
import { encodeWear } from "./wardrobe.ts";

/** How a starter look's hair is grouped in the picker's filter. */
export const HAIR_TEXTURES = [
  { id: "straight", label: "Straight" },
  { id: "wavy", label: "Wavy" },
  { id: "curly", label: "Curly" },
  { id: "coily", label: "Coily and braided" },
  { id: "covered", label: "Covered" },
  { id: "short", label: "Short and shaved" },
] as const;
/** One hair group id. */
export type HairTexture = (typeof HAIR_TEXTURES)[number]["id"];

/** A ready-made doll: the picker's label, its hair group and the look. */
export type StarterLook = {
  label: string;
  texture: HairTexture;
  look: Look;
};

/** The picker's build filter: every look, or one body. */
export type BuildFilter = "all" | "feminine" | "masculine";

/** The starter looks matching a build and a hair texture ("all" is no filter). */
export function starterGroup(
  looks: readonly StarterLook[],
  build: BuildFilter,
  texture: HairTexture | "all",
): StarterLook[] {
  return looks.filter(
    (s) =>
      (build === "all" || (s.look.body ?? "feminine") === build) &&
      (texture === "all" || s.texture === texture),
  );
}

/** The fields that aren't style: they stay the player's when a starter is picked. */
const KEPT = [
  "pronouns",
  "gait",
  "swim",
  "limbs",
] as const satisfies readonly (keyof Look)[];

/**
 * The look a player wears after picking a starter: the starter's whole
 * appearance (so nothing of a closet tweak lingers, such as a beard on a
 * feminine doll), keeping the player's pronouns, walk, swimsuit and limbs. A
 * starter's own walk only fills in when the player has none.
 */
export function wearStarter(current: Look, starter: Look): Look {
  const { pronouns, gait, swim, limbs } = current;
  return {
    ...starter,
    ...(pronouns === undefined ? {} : { pronouns }),
    ...(gait === undefined ? {} : { gait }),
    ...(swim === undefined ? {} : { swim }),
    ...(limbs === undefined ? {} : { limbs }),
  };
}

/** A look's style: every field but the ones a starter leaves alone, in a fixed order. */
const styleOf = (look: Look): string =>
  JSON.stringify(
    Object.entries(look)
      .filter(([key]) => !KEPT.some((kept) => kept === key))
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );

/** Whether the look is the starter's, whatever the player's walk or pronouns:
 * any closet change to the style makes it no longer match. */
export const wearsStarter = (look: Look, starter: Look): boolean =>
  styleOf(look) === styleOf(starter);

// Free base pieces every row starts from.
const BASE = {
  hairColor: "#1b1014",
  lips: "lips-bare-balm",
  brows: "brows-sculpted-espresso",
  outfit: "jeans",
  outfitColor: "#e8e2ff",
  shadow: "#8a5a3c",
} as const satisfies Partial<Look>;

/** The face code for `DEFAULT_FACE` with a few sliders or presets changed. */
const face = (patch: Partial<Face>) =>
  encodeFace({ ...DEFAULT_FACE, ...patch });
/** The makeup code for `DEFAULT_MAKEUP` with a few choices changed. */
const makeup = (patch: Partial<Makeup>) =>
  encodeMakeup({ ...DEFAULT_MAKEUP, ...patch });
/** A silver nose ring: the one piercing starters wear. */
const ring = encodePiercings({ ...NO_PIERCINGS, nose: "silver-ring" });

/** One catalog row: the free base pieces under whatever the row sets. */
const row = (
  label: string,
  texture: HairTexture,
  look: Partial<Look> & Pick<Look, "skin" | "hairStyle">,
): StarterLook => ({ label, texture, look: { ...BASE, ...look } });

/**
 * The starter dolls, in picker order. Every piece is free (no shop item). The
 * last rows show off the newer skin tones, each with one of the newer face
 * and makeup choices.
 */
export const STARTER_LOOKS: readonly StarterLook[] = [
  row("Night out", "coily", {
    skin: "#633c29",
    hairStyle: "braid-pony",
    lips: "lips-burgundy-cherry",
    outfit: "mini",
    outfitColor: "#9b5cff",
    shadow: "#ffb02e",
  }),
  row("Y2K sweetheart", "straight", {
    skin: "#f3d4c4",
    hairStyle: "buns",
    hairColor: "#4a2a1c",
    lips: "lips-nude-pink-gloss",
    brows: "brows-y2k-thin",
    outfit: "shorts",
    outfitColor: "#ff2f9a",
    shadow: "#ff2f9a",
  }),
  row("Off duty", "coily", {
    skin: "#c48d68",
    hairStyle: "coils",
    hairColor: "#4a2a1c",
    lips: "lips-90s-caramel-ombre",
    brows: "brows-feathered-honey",
    outfitColor: "#141018",
  }),
  row("Easy going", "short", {
    skin: "#94603f",
    hairStyle: "crop",
    outfit: "denim-shirt",
    body: "masculine",
    beard: "stubble",
    gait: "stride",
  }),
  row("Soft girl", "straight", {
    skin: "#f8e4dc",
    hairStyle: "bob",
    hairColor: "#ff4fb3",
    lips: "lips-ballet-pink",
    brows: "brows-soft-arch",
    outfit: "mini",
    shadow: "#ff2f9a",
    face: face({ figure: "slim", eyeColor: "#9fc8e8" }),
    makeup: makeup({ blush: "rose", blushStrength: "bold", freckles: "light" }),
  }),
  row("E-girl", "straight", {
    skin: "#f1d8d2",
    hairStyle: "twin-tails",
    lips: "lips-plum-noir",
    brows: "brows-angled",
    outfit: "mini",
    outfitColor: "#141018",
    shadow: "#7b4dff",
    wear: encodeWear({
      legwear: { id: "fishnet-tights", color: "#141018" },
      bottom: { id: "satin-mini", color: "#141018" },
      top: { id: "striped-shirt", color: "#e8e2ff" },
    }),
    makeup: makeup({ liner: "winged", shadowStyle: "cut-crease" }),
    piercings: ring,
  }),
  row("Preppy", "straight", {
    skin: "#efd0b1",
    hairStyle: "lob",
    hairColor: "#4a2a1c",
    lips: "lips-rosy-beige",
    brows: "brows-natural-straight",
    outfit: "blouse",
    face: face({ eyeColor: "#3f7a4a" }),
    makeup: makeup({ glasses: "round", frameColor: "gold" }),
  }),
  row("Boho", "wavy", {
    skin: "#e7bfb0",
    hairStyle: "mermaid",
    hairColor: "#b77a3e",
    lips: "lips-terracotta",
    outfit: "flares",
    outfitColor: "#ffb02e",
    shadow: "#ffb02e",
    face: face({ figure: "curvy", eyeColor: "#8a6a2e" }),
    makeup: makeup({ freckles: "lots", blush: "peach" }),
  }),
  row("Sporty", "straight", {
    skin: "#dfbba0",
    hairStyle: "high-pony",
    hairColor: "#4a2a1c",
    lips: "lips-bare-balm",
    outfit: "shorts",
    outfitColor: "#3fe0d0",
    wear: encodeWear({
      legwear: { id: "crew-socks", color: "#e8e2ff" },
      bottom: { id: "denim-shorts", color: "#141018" },
      top: { id: "sport-crop", color: "#3fe0d0" },
    }),
    face: face({ figure: "athletic" }),
  }),
  row("Glam night out", "wavy", {
    skin: "#e6b48e",
    hairStyle: "layered-long",
    hairColor: "#b77a3e",
    lips: "lips-hot-pink-glam",
    brows: "brows-fox-snatched",
    outfit: "mini",
    outfitColor: "#ffb02e",
    shadow: "#d23cff",
    face: face({ eyeColor: "#8a6a2e" }),
    makeup: makeup({
      liner: "winged",
      gloss: "glossy",
      highlight: "champagne",
    }),
  }),
  row("Power suit", "straight", {
    skin: "#d4ac8a",
    hairStyle: "sleek-side",
    lips: "lips-classic-red",
    brows: "brows-high-arch",
    outfit: "suit",
    outfitColor: "#141018",
    makeup: makeup({ glasses: "cat-eye", frameColor: "pink" }),
  }),
  row("Modest and chic", "covered", {
    skin: "#c99b84",
    hairStyle: "hijab",
    hairColor: "#7b4dff",
    lips: "lips-dusty-rose",
    brows: "brows-rounded",
    outfit: "denim-shirt",
    face: face({ eyeColor: "#3a2216" }),
  }),
  row("Tomboy", "short", {
    skin: "#af7e63",
    hairStyle: "crew",
    hairColor: "#4a2a1c",
    outfit: "striped-shirt",
    outfitColor: "#e8e2ff",
    gait: "stride",
    face: face({ figure: "athletic", jaw: 0.3 }),
  }),
  row("Curls", "curly", {
    skin: "#a97154",
    hairStyle: "long-curly",
    hairColor: "#4a2a1c",
    lips: "lips-toffee",
    brows: "brows-full-straight",
    outfit: "flares",
    outfitColor: "#9b5cff",
    shadow: "#ff2f9a",
    face: face({ figure: "curvy" }),
  }),
  row("Head wrap", "covered", {
    skin: "#9c6e60",
    hairStyle: "head-wrap",
    hairColor: "#ffb02e",
    lips: "lips-cinnamon",
    outfit: "overalls",
    outfitColor: "#3fe0d0",
    shadow: "#ffb02e",
    face: face({ figure: "curvy", eyeColor: "#3a2216" }),
    makeup: makeup({ highlight: "bronze" }),
  }),
  row("Easy chair", "short", {
    skin: "#835b48",
    hairStyle: "buzz",
    outfit: "puffer",
    outfitColor: "#ffb02e",
    body: "masculine",
    beard: "full",
    face: face({ figure: "plus", eyeColor: "#3a2216" }),
    makeup: makeup({ hearing: "teal" }),
  }),
  row("Short locs", "coily", {
    skin: "#6c5049",
    hairStyle: "short-locs",
    lips: "lips-mocha",
    outfit: "blouse",
    outfitColor: "#ffb02e",
    shadow: "#ffb02e",
    face: face({ figure: "plus", eyeColor: "#3a2216" }),
    makeup: makeup({ glasses: "cat-eye", frameColor: "pink" }),
  }),
  row("Afro glam", "coily", {
    skin: "#523b31",
    hairStyle: "afro",
    lips: "lips-hot-pink-glam",
    brows: "brows-fox-snatched",
    outfit: "fur",
    outfitColor: "#ff2f9a",
    shadow: "#ff2f9a",
    face: face({ eyeColor: "#3a2216" }),
    makeup: makeup({ gloss: "glossy", highlight: "rose-gold" }),
  }),
  row("Streetwear", "coily", {
    skin: "#46342e",
    hairStyle: "cornrows",
    outfit: "white-tee",
    body: "masculine",
    beard: "stubble",
    face: face({ figure: "athletic", eyeColor: "#3a2216" }),
  }),
  row("Cloud puffs", "coily", {
    skin: "#38271f",
    hairStyle: "puffs",
    lips: "lips-berry-crush",
    outfit: "flares",
    outfitColor: "#3fe0d0",
    shadow: "#3fe0d0",
    face: face({ eyeColor: "#3a2216" }),
    makeup: makeup({ vitiligo: "patchy" }),
  }),
  row("Boardroom", "straight", {
    skin: "#c49b72",
    hairStyle: "slick-back",
    outfit: "suit",
    outfitColor: "#141018",
    body: "masculine",
    beard: "short",
    makeup: makeup({ glasses: "square" }),
  }),
  row("Soft boy", "curly", {
    skin: "#d4ac8a",
    hairStyle: "messy-curls",
    hairColor: "#4a2a1c",
    lips: "lips-petal-nude",
    brows: "brows-feathered-honey",
    outfit: "striped-shirt",
    body: "masculine",
    beard: "none",
    face: face({ figure: "slim", eyeColor: "#8a6a2e" }),
    makeup: makeup({ freckles: "light" }),
  }),
  row("Androgynous", "short", {
    skin: "#79513f",
    hairStyle: "shaved-sides",
    outfit: "white-tee",
    outfitColor: "#e8e2ff",
    face: face({ figure: "slim", eyeColor: "#3a2216" }),
    makeup: makeup({ shadowStyle: "wash" }),
  }),
  row("Punk", "short", {
    skin: "#e6b48e",
    hairStyle: "mohawk",
    hairColor: "#7b4dff",
    outfit: "denim-shirt",
    outfitColor: "#141018",
    body: "masculine",
    beard: "none",
    piercings: ring,
    makeup: makeup({ liner: "smoky" }),
  }),
  // the newer skin tones, each wearing one of the newer face choices
  row("Soft glam", "wavy", {
    skin: "#f9dccf",
    hairStyle: "layered-long",
    hairColor: "#b77a3e",
    lips: "lips-dusty-rose",
    brows: "brows-pencil",
    outfit: "blouse",
    makeup: makeup({ lashes: "wispy", blushStyle: "lifted", blush: "rose" }),
  }),
  row("Clean girl", "straight", {
    skin: "#f5dab8",
    hairStyle: "sleek-side",
    hairColor: "#4a2a1c",
    lips: "lips-petal-nude",
    brows: "brows-bleached",
    outfit: "white-tee",
    makeup: makeup({ highlightStyle: "glazed", highlight: "champagne" }),
  }),
  row("Sunburn blush", "curly", {
    skin: "#f0c9a6",
    hairStyle: "messy-curls",
    lips: "lips-ballet-pink",
    brows: "brows-soft-arch",
    outfit: "overalls",
    makeup: makeup({
      blush: "coral",
      blushStyle: "sunburn",
      blushStrength: "medium",
      freckles: "light",
    }),
  }),
  row("Puppy liner", "straight", {
    skin: "#d9b596",
    hairStyle: "twin-tails",
    hairColor: "#1b1014",
    lips: "lips-rosy-beige",
    brows: "brows-natural-straight",
    outfit: "shorts",
    makeup: makeup({ liner: "puppy", lipStyle: "gradient", lashes: "doll" }),
  }),
  row("Gradient lip", "straight", {
    skin: "#cdb089",
    hairStyle: "bob",
    hairColor: "#4a2a1c",
    lips: "lips-classic-red",
    brows: "brows-upswept",
    outfit: "jeans",
    makeup: makeup({ lipStyle: "gradient", lashes: "cat" }),
  }),
  row("Bronzed", "wavy", {
    skin: "#d19b6d",
    hairStyle: "mermaid",
    hairColor: "#ffb02e",
    lips: "lips-toffee",
    brows: "brows-bushy",
    outfit: "flares",
    makeup: makeup({ bronzer: "golden", contour: "sculpted" }),
  }),
  row("Cat eye", "straight", {
    skin: "#b98a6c",
    hairStyle: "high-pony",
    lips: "lips-hot-pink-glam",
    brows: "brows-angled",
    outfit: "mini",
    outfitColor: "#ff2f9a",
    makeup: makeup({ liner: "cat", lashes: "spiky", lipStyle: "two-tone" }),
  }),
  row("Draped", "coily", {
    skin: "#b57a4f",
    hairStyle: "puffs",
    lips: "lips-berry-crush",
    brows: "brows-rounded",
    outfit: "striped-shirt",
    makeup: makeup({
      blush: "berry",
      blushStyle: "draped",
      blushStrength: "bold",
    }),
  }),
  row("Boxy brow", "short", {
    skin: "#8b5a3c",
    hairStyle: "crop",
    outfit: "suit",
    outfitColor: "#141018",
    body: "masculine",
    beard: "none",
    brows: "brows-boxy",
    makeup: makeup({ contour: "chiseled" }),
  }),
  row("Rimmed", "coily", {
    skin: "#7d4a37",
    hairStyle: "locs",
    lips: "lips-mocha",
    brows: "brows-downturned",
    outfit: "denim-shirt",
    makeup: makeup({ liner: "rimmed", lashes: "full" }),
  }),
  row("Dark edge", "coily", {
    skin: "#5f3f31",
    hairStyle: "cornrows",
    lips: "lips-90s-caramel-ombre",
    brows: "brows-fox-snatched",
    outfit: "fur",
    makeup: makeup({ lipStyle: "dark-edge", lipLiner: "contrast" }),
  }),
  row("Inner glow", "covered", {
    skin: "#4b3326",
    hairStyle: "head-wrap",
    lips: "lips-cinnamon",
    brows: "brows-high-arch",
    outfit: "blouse",
    outfitColor: "#ffb02e",
    makeup: makeup({
      highlight: "bronze",
      highlightStyle: "inner-glow",
      bronzer: "deep",
    }),
  }),
  row("Floating liner", "coily", {
    skin: "#2e2220",
    hairStyle: "afro",
    lips: "lips-plum-noir",
    brows: "brows-sculpted-espresso",
    outfit: "mini",
    outfitColor: "#3fe0d0",
    shadow: "#3fe0d0",
    makeup: makeup({ liner: "floating", lashes: "doll", bronzer: "rosy" }),
  }),
];
