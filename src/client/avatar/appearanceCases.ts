// The dev-only gallery catalog, generated from the same options as the mirror
// (the in-game appearance editor): one case per choosable option, on a plain
// base look, so each can be photographed alone. Read by `lineup.tsx`
// (`?appearance=<id>` / `?asset=<model>`) and the screenshot scripts; nothing
// in the game uses it. Every case exists for both bodies ("feminine-<key>",
// "masculine-<key>").
import {
  BODY_LABELS,
  BODY_TRAITS,
  DEFAULT_BODY,
  type BodyShape,
} from "../../game/avatar/body.ts";
import { BROW_COLORS } from "../../game/avatar/brows.ts";
import { GAITS } from "../../game/avatar/gaits.ts";
import {
  JEWELRY_GROUPS,
  JEWELRY_SIDES,
  METALS,
  NO_JEWELRY,
  STONES,
  encodeJewelry,
  piecesFor,
  slotsFor,
  type JewelrySide,
  wearIn,
} from "../../game/avatar/jewelry.ts";
import {
  BEARDS,
  BINDIS,
  BIRTHMARKS,
  BLUSHES,
  BODIES,
  BROWS,
  DEFAULT_FACE,
  DEFAULT_LOOK,
  DEFAULT_MAKEUP,
  DEFAULT_SWIM,
  EYESHADOWS,
  EYE_COLORS,
  FACE_PRESETS,
  FACE_SLIDERS,
  FIGURES,
  FRAME_COLORS,
  FRECKLES,
  UNDER_EYE,
  DIMPLES,
  SMILE_LINES,
  SKIN_TEXTURES,
  BLEMISHES,
  SCARS,
  GLASSES,
  GLOSSES,
  HAIR_COLORS,
  CLOSET_HAIR_STYLES,
  hairModelOf,
  HEARING_AIDS,
  HIGHLIGHTERS,
  LENSES,
  LIMB_SPOTS,
  LIMB_STYLES,
  LINERS,
  LOWER_LINERS,
  LINER_COLORS,
  LASH_COLORS,
  LOWER_LASHES,
  LASHES,
  AEGYO_SAL,
  BLUSH_STYLES,
  HIGHLIGHT_STYLES,
  BRONZERS,
  CONTOURS,
  LIPS,
  LIP_LINERS,
  LIP_STYLES,
  NATURAL_LIMBS,
  NO_PIERCINGS,
  OUTFIT_COLORS,
  OUTFITS,
  PIERCING_SPOTS,
  PIERCING_STYLES,
  SHADOW_STYLES,
  SHOES,
  SKINS,
  STRENGTHS,
  SWIMSUITS,
  VITILIGO,
  encodeFace,
  encodeLimbs,
  encodeMakeup,
  encodePiercings,
  type Look,
  type Body,
  type Makeup,
  type SwimLook,
} from "../../game/avatar/look.ts";
import {
  GARMENTS,
  garmentAvailable,
  garmentAsset,
  SLOTS,
  encodeWear,
  outfitWear,
  putOn,
  type Garment,
} from "../../game/avatar/wardrobe.ts";

/** A named camera framing for a case (the actual camera numbers are `FRAMING` in `lineup.tsx`). */
export type Framing =
  | "face"
  | "ear"
  | "other-ear"
  | "hair"
  | "hair-front"
  | "back"
  | "body"
  | "walk"
  | "feet"
  | "waist"
  | "wrist";
/** One photographable option. */
export type AppearanceCase = {
  /** "<body>-<key>", unique across the catalog. */
  id: string;
  /** The group it belongs to, e.g. "Skin tone". */
  feature: string;
  /** Its display name within the group. */
  option: string;
  look: Look;
  /** The slider shape (the default unless the case varies a body trait). */
  body: BodyShape;
  /** Worn instead of the outfit (for shots that need bare skin). */
  swim?: SwimLook;
  framing: Framing;
};

/** A choosable id with its display label (the shape the look tables share). */
type Option<T extends string> = { id: T; label: string };
/** What a case changes from the base: look fields, body shape, swimwear, framing. */
type Changes = {
  look?: Partial<Look>;
  body?: BodyShape;
  swim?: SwimLook;
  framing?: Framing;
};

// The look every case starts from: bald, in plain shorts, so each option shows by itself.
const BASE_LOOK: Look = {
  ...DEFAULT_LOOK,
  hairStyle: "bald",
  outfit: "shorts",
  outfitColor: "#565064",
};
// Swimwear that leaves skin visible, for body-shape, limb and ankle cases.
const REVEALING: SwimLook = { ...DEFAULT_SWIM, color: BASE_LOOK.outfitColor };

/** Every case, for both bodies: independent choices, including shop items. No
 * save or ownership is needed. Built on each call (it is only used in dev tools). */
export function appearanceCases(): AppearanceCase[] {
  return BODIES.flatMap(({ id: body }) => {
    const cases: AppearanceCase[] = [];
    // `add` appends one case; `options` adds one per entry of a table;
    // `makeup` adds one per value of a field of the encoded makeup code.
    const add = (
      feature: string,
      key: string,
      option: string,
      change: Changes = {},
    ) => {
      cases.push({
        id: `${body}-${key.toLowerCase().replaceAll("#", "")}`,
        feature,
        option,
        look: { ...BASE_LOOK, ...change.look, body },
        body: change.body ?? DEFAULT_BODY,
        ...(change.swim ? { swim: change.swim } : {}),
        framing: change.framing ?? "face",
      });
    };
    const options = <T extends string>(
      feature: string,
      key: string,
      list: readonly Option<T>[],
      change: (id: T) => Changes,
    ) => {
      for (const { id, label } of list)
        add(feature, `${key}-${id}`, label, change(id));
    };
    const makeup = <K extends keyof Makeup>(
      feature: string,
      field: K,
      list: readonly Option<Makeup[K]>[],
      base: Partial<Makeup> = {},
      look: Partial<Look> = {},
      framing: Framing = "face",
    ) =>
      options(feature, field, list, (id) => ({
        look: {
          ...look,
          makeup: encodeMakeup({ ...DEFAULT_MAKEUP, ...base, [field]: id }),
        },
        framing,
      }));

    options("Skin tone", "skin", SKINS, (skin) => ({ look: { skin } }));
    const faceLabels = {
      eye: "Eye shape",
      nose: "Nose shape",
      lips: "Lip shape",
      face: "Face shape",
    };
    for (const { field, key, options: variants } of FACE_PRESETS) {
      options<string>(faceLabels[key], field, variants, (id) => ({
        look: { face: encodeFace({ ...DEFAULT_FACE, [field]: id }) },
      }));
    }
    options("Eye color", "eyes", EYE_COLORS, (eyeColor) => ({
      look: { face: encodeFace({ ...DEFAULT_FACE, eyeColor }) },
    }));
    add("Eye color", "eyes-two-colors", "Heterochromia", {
      look: {
        face: encodeFace({
          ...DEFAULT_FACE,
          eyeColor: "#6b3f22",
          eyeColorRight: "#3f7a4a",
        }),
      },
    });
    const samples = ["Minimum", "Midpoint", "Maximum"];
    for (const { id, label } of FACE_SLIDERS) {
      for (const [i, option] of samples.entries())
        add(label, `face-${id}-${i}`, option, {
          look: { face: encodeFace({ ...DEFAULT_FACE, [id]: i - 1 }) },
        });
    }
    for (const trait of BODY_TRAITS) {
      for (const [i, option] of samples.entries())
        add(BODY_LABELS[trait], `body-${trait}-${i}`, option, {
          body: { ...DEFAULT_BODY, [trait]: i * 50 },
          swim: REVEALING,
          framing: "body",
        });
    }
    options("Figure", "figure", FIGURES, (figure) => ({
      look: { face: encodeFace({ ...DEFAULT_FACE, figure }) },
      swim: REVEALING,
      framing: "body",
    }));
    options("Lipstick", "lipstick", LIPS, (lips) => ({ look: { lips } }));
    options("Brow shape", "brow", BROWS, (brows) => ({ look: { brows } }));
    options("Brow color", "brow-color", BROW_COLORS, (browColor) => ({
      look: { browColor },
    }));
    options("Eyeshadow color", "shadow-color", EYESHADOWS, (shadow) => ({
      look: {
        shadow,
        makeup: encodeMakeup({ ...DEFAULT_MAKEUP, shadowStyle: "cut-crease" }),
      },
    }));
    makeup(
      "Eyeshadow style",
      "shadowStyle",
      SHADOW_STYLES,
      {},
      { shadow: "#7457ca" },
    );
    makeup("Eyeliner", "liner", LINERS);
    makeup("Lower liner", "lowerLiner", LOWER_LINERS, { liner: "thin" });
    makeup("Liner color", "linerColor", LINER_COLORS, { liner: "winged" });
    makeup("Lashes", "lashes", LASHES);
    makeup("Mascara color", "lashColor", LASH_COLORS, { lashes: "full" });
    makeup("Lower lashes", "lowerLashes", LOWER_LASHES);
    makeup("Aegyo sal", "aegyoSal", AEGYO_SAL);
    const lipstick = { lips: "lips-hot-pink-glam" };
    makeup("Lip finish", "gloss", GLOSSES, {}, lipstick);
    makeup("Lip liner", "lipLiner", LIP_LINERS, {}, lipstick);
    makeup("Lip style", "lipStyle", LIP_STYLES, {}, lipstick);
    makeup("Blush color", "blush", BLUSHES, { blushStrength: "medium" });
    makeup("Blush strength", "blushStrength", STRENGTHS, { blush: "rose" });
    makeup("Highlighter", "highlight", HIGHLIGHTERS);
    makeup("Blush style", "blushStyle", BLUSH_STYLES, {
      blush: "rose",
      blushStrength: "medium",
    });
    makeup("Highlighter style", "highlightStyle", HIGHLIGHT_STYLES, {
      highlight: "champagne",
    });
    makeup("Bronzer", "bronzer", BRONZERS);
    makeup("Contour", "contour", CONTOURS);
    makeup("Freckles", "freckles", FRECKLES);
    makeup("Under-eye", "underEye", UNDER_EYE);
    makeup("Dimples", "dimples", DIMPLES);
    makeup("Smile lines", "smileLines", SMILE_LINES);
    makeup("Skin texture", "skinTexture", SKIN_TEXTURES);
    makeup("Blemishes", "blemishes", BLEMISHES);
    makeup("Scar", "scar", SCARS);
    makeup("Vitiligo", "vitiligo", VITILIGO);
    makeup("Birthmarks", "birthmark", BIRTHMARKS);
    makeup("Glasses", "glasses", GLASSES);
    makeup("Frame color", "frameColor", FRAME_COLORS, { glasses: "round" });
    makeup("Lens tint", "lens", LENSES, { glasses: "round" });
    makeup("Bindi", "bindi", BINDIS);
    makeup("Hearing aids", "hearing", HEARING_AIDS, {}, {}, "ear");

    const frontHair: readonly Look["hairStyle"][] = [
      "bob",
      "sleek-bob",
      "fringe",
      "side-fringe",
      "edges",
      "slick-back",
      "bald",
      "hijab",
      "head-wrap",
      "turban",
    ];
    options("Hair style", "hair", CLOSET_HAIR_STYLES, (hairStyle) => ({
      look: { hairStyle, hairColor: "#4a2a1c" },
      framing: frontHair.includes(hairStyle) ? "hair-front" : "hair",
    }));
    options("Hair color", "hair-color", HAIR_COLORS, (hairColor) => ({
      look: { hairStyle: "long-waves", hairColor },
      framing: "hair",
    }));
    options("Facial hair", "beard", BEARDS, (beard) => ({ look: { beard } }));
    options(
      "Walk style",
      "gait",
      GAITS.filter((g) => g.id !== "carrying"),
      (gait) => ({
        look: { gait, hairStyle: "crop" },
        framing: "walk",
      }),
    );

    for (const spot of LIMB_SPOTS) {
      options(spot.label, `limb-${spot.id}`, LIMB_STYLES, (id) => ({
        look: { limbs: encodeLimbs({ ...NATURAL_LIMBS, [spot.id]: id }) },
        swim: REVEALING,
        framing: "feet",
      }));
    }
    for (const spot of PIERCING_SPOTS) {
      options(
        `${spot.label} piercing`,
        `piercing-${spot.id}`,
        PIERCING_STYLES,
        (id) => ({
          look: {
            piercings: encodePiercings({ ...NO_PIERCINGS, [spot.id]: id }),
          },
          ...(spot.id === "navel" ? { framing: "waist", swim: REVEALING } : {}),
        }),
      );
    }

    const jewelryFraming: Record<
      (typeof JEWELRY_GROUPS)[number]["id"],
      Framing
    > = {
      lobe: "ear",
      upper: "ear",
      collar: "face",
      necklace: "waist",
      wrist: "wrist",
      hand: "wrist",
      ankle: "feet",
      crown: "hair-front",
      hairBack: "back",
      hairSide: "ear",
      forehead: "face",
      septum: "face",
    };
    for (const group of JEWELRY_GROUPS) {
      const pieces = piecesFor(group.id);
      const jewelry = (
        piece: string,
        metal = "gold",
        stone = "none",
        side: JewelrySide = "both",
      ): Changes => ({
        look: {
          jewelry: encodeJewelry(
            wearIn(NO_JEWELRY, slotsFor(group.id, side), {
              piece,
              metal,
              stone,
            }),
          ),
          ...(group.id === "hairBack" ? { hairStyle: "ponytail" } : {}),
        },
        framing:
          jewelryFraming[group.id] === "ear" && side === "right"
            ? "other-ear"
            : jewelryFraming[group.id],
        ...(group.id === "ankle" ? { swim: REVEALING } : {}),
      });
      add(group.label, `jewel-${group.id}-none`, "None", {
        framing: jewelryFraming[group.id],
        ...(group.id === "ankle" ? { swim: REVEALING } : {}),
      });
      for (const piece of pieces)
        add(
          group.label,
          `jewel-${group.id}-${piece.id}`,
          piece.label,
          jewelry(piece.id),
        );
      const plain =
        pieces.find((piece) => piece.id === "chain-choker") ??
        pieces.find((piece) => !piece.stone) ??
        pieces[0];
      if (plain && group.slots.length > 1) {
        options(
          `${group.label} side`,
          `jewel-side-${group.id}`,
          JEWELRY_SIDES,
          (side) => jewelry(plain.id, "gold", "none", side),
        );
      }
      if (plain)
        options(`${group.label} metal`, `metal-${group.id}`, METALS, (metal) =>
          jewelry(plain.id, metal),
        );
      for (const finish of [true, "color"] as const) {
        const setting = pieces.find((piece) => piece.stone === finish);
        if (!setting) continue;
        const isGem = finish === true;
        options(
          `${group.label} ${isGem ? "stone" : "color"}`,
          `${isGem ? "stone" : "fabric"}-${group.id}`,
          STONES,
          (stone) => jewelry(setting.id, "gold", stone),
        );
      }
    }

    options("Outfit", "outfit", OUTFITS, (outfit) => ({
      look: { outfit, hairStyle: "crop" },
      framing: "body",
    }));
    options("Outfit color", "outfit-color", OUTFIT_COLORS, (outfitColor) => ({
      look: { outfitColor },
      framing: "body",
    }));
    const wear = outfitWear(BASE_LOOK.outfit, BASE_LOOK.outfitColor);
    const garment = (g: Garment, color: string): Changes => ({
      look: { wear: encodeWear(putOn(wear, g.id, color)) },
      framing:
        g.slot === "hat"
          ? "hair-front"
          : g.slot === "legwear"
            ? "feet"
            : "body",
    });
    for (const g of GARMENTS.filter(garmentAvailable))
      add(
        `Garment · ${g.slot}`,
        `garment-${g.id}`,
        g.label,
        garment(g, "#736280"),
      );
    for (const slot of SLOTS) {
      const sample = GARMENTS.find(
        (g) => g.slot === slot && garmentAvailable(g),
      );
      if (sample)
        options(
          `Garment color · ${slot}`,
          `garment-color-${slot}`,
          OUTFIT_COLORS,
          (color) => garment(sample, color),
        );
      if (slot === "top" || slot === "bottom" || slot === "dress") continue;
      add(`Garment · ${slot}`, `garment-none-${slot}`, "None", {
        framing: "body",
      });
    }
    add("Shoes", "shoe-outfit", "With the outfit", { framing: "feet" });
    options("Shoes", "shoe", SHOES, (shoes) => ({
      look: { shoes },
      framing: "feet",
    }));
    // The imported boots have shoe-specific garment morphs. Capture their
    // fit with existing jeans as well as the standalone shoe appearance.
    options(
      "Boot fit",
      "boot-fit",
      SHOES.filter(({ id }) =>
        /^(hero(?:ine)?-boots-|male-boots$|pirate-boots$)/.test(id),
      ),
      (shoes) => ({
        look: {
          shoes,
          wear: encodeWear(putOn(wear, "skinny-jeans", "#736280")),
        },
        framing: "body",
      }),
    );
    options("Swimwear", "swim", SWIMSUITS, (style) => ({
      swim: { ...REVEALING, style },
      framing: "body",
    }));
    options("Swimwear color", "swim-color", OUTFIT_COLORS, (color) => ({
      swim: { ...REVEALING, color },
      framing: "body",
    }));
    return cases;
  });
}

/** The same complete look used by the gallery, selected from a fitted model
 * name such as "hair-bob", "<slot>-<garment id>", "shoes-<id>" or "swim-<id>"
 * (the public/models file names). Undefined when no case matches. */
export function appearanceCaseForModel(
  model: string,
  body: Body,
): AppearanceCase | undefined {
  const split = model.indexOf("-");
  if (split < 0) return undefined;
  const category = model.slice(0, split);
  const id = model.slice(split + 1);
  const garment =
    GARMENTS.find(
      (g) => g.id === id && garmentAsset(g.slot, g.id).model === model,
    ) ?? GARMENTS.find((g) => garmentAsset(g.slot, g.id).model === model);
  const hair =
    category === "hair"
      ? (CLOSET_HAIR_STYLES.find((style) => style.id === id) ??
        CLOSET_HAIR_STYLES.find((style) => hairModelOf(style.id) === id))
      : undefined;
  const key = hair
    ? `hair-${hair.id}`
    : garment
      ? `garment-${garment.id}`
      : category === "shoes" && SHOES.some((shoe) => shoe.id === id)
        ? `shoe-${id}`
        : category === "swim" && SWIMSUITS.some((swim) => swim.id === id)
          ? `swim-${id}`
          : undefined;
  return key
    ? appearanceCases().find((entry) => entry.id === `${body}-${key}`)
    : undefined;
}
