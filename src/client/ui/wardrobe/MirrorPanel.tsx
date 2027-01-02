// The closet's Mirror: the face, makeup, hair, body and outfit tabs inside the
// dressing room drawer (`Dressing.tsx`). Split out of `hud/Overlay.tsx` and
// loaded the first time the drawer opens, so the first load stays small. Every
// control edits the look through `setLook` (face, makeup, jewelry and the like
// are stored as encoded strings on the Look); the catalogs and option lists come
// from `src/game/avatar/`, and prices and ownership from `src/game/economy/shop.ts`.
// The tab decides the camera framing (see `hud/Overlay.tsx`).

import { hairTiePicker } from "../../../game/avatar/hair.ts";
import { encodeWear, recolor, wearOf } from "../../../game/avatar/wardrobe.ts";
import { SavedLooks } from "./SavedLooks.tsx";
import { WardrobePicker } from "./WardrobePicker.tsx";
import {
  COLOR_FAMILIES,
  STYLES,
  favoriteKey,
  filterClosetItems,
  toggleItemFavorite,
  type ClosetCategory,
  type ClosetSave,
  type ColorFamily,
  type Style,
} from "../../../game/avatar/closet.ts";
import { activeTier, allows } from "../../../game/core/age.ts";
import {
  JEWELRY,
  JEWELRY_GROUPS,
  JEWELRY_SIDES,
  METALS,
  STONES,
  encodeJewelry,
  jewelryOf,
  piecesFor,
  refinish,
  slotsFor,
  stoneWorn,
  wearIn,
  type JewelryKind,
  type JewelrySide,
} from "../../../game/avatar/jewelry.ts";
import {
  FABRIC_NONE,
  METAL_COLORS,
  STONE_COLORS,
  metalColor,
} from "../../avatar/human/jewelryParts.ts";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import {
  FIGURES,
  PIERCING_SPOTS,
  PIERCING_STYLES,
  encodePiercings,
  piercingsOf,
  EYE_SHAPES,
  FACE_SHAPES,
  LIP_SHAPES,
  NOSES,
  BLUSHES,
  GLOSSES,
  HIGHLIGHTERS,
  FRECKLES,
  UNDER_EYE,
  DIMPLES,
  SMILE_LINES,
  SKIN_TEXTURES,
  BLEMISHES,
  SCARS,
  REDNESS,
  PIGMENT,
  TAN_LINES,
  LIMB_SPOTS,
  LIMB_STYLES,
  encodeLimbs,
  limbsOf,
  VITILIGO,
  BIRTHMARKS,
  GLASSES,
  FRAME_COLORS,
  LENSES,
  BINDIS,
  HEARING_AIDS,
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
  SHADOW_STYLES,
  STRENGTHS,
  encodeMakeup,
  makeupOf,
  type Makeup,
  EYE_COLORS,
  EYESHADOWS,
  FACE_SLIDERS,
  encodeFace,
  faceOf,
  browTuneOf,
  encodeBrowTune,
  type Face,
  HAIR_COLORS,
  hasOriginalHairColor,
  hairColorForStyle,
  CLOSET_HAIR_STYLES,
  LIPS,
  LIP_LINERS,
  LIP_STYLES,
  OUTFIT_COLORS,
  OUTFITS,
  SHOES,
  isShoe,
  SKINS,
  SWIMSUITS,
  type Look,
  type SwimLook,
  PRONOUNS,
  BEARDS,
  BODIES,
  bodyOf,
} from "../../../game/avatar/look.ts";
import { INTENSITIES, type Intensity } from "../../../game/effects/buzz.ts";
import {
  BODY_LABELS,
  BODY_TRAITS,
  clampTrait,
  type BodyShape,
} from "../../../game/avatar/body.ts";
import {
  outfitPrice,
  outfitShopItem,
  ownsFinish,
  ownsJewel,
  ownsOutfit,
  shopName,
  startFinish,
  wearable,
} from "../../../game/economy/shop.ts";
import { openShop } from "../state/shopRequest.ts";
import { GAITS, gaitOf } from "../../../game/avatar/gaits.ts";
import {
  Chips,
  ColorPicker,
  Segmented,
  Slider,
  Swatches,
  Tiles,
} from "../controls.tsx";
import { IRIS_PATTERNS } from "../../../game/avatar/irisPatterns.ts";
import { BrowPicker } from "./BrowPicker.tsx";
import { playWardrobeEquip, preloadWardrobeSounds } from "./wardrobeAudio.ts";
import {
  BROW_COLORS,
  BROW_TUNES,
  browColor,
} from "../../../game/avatar/brows.ts";

/** One titled group of controls; a tap on its title folds it away, so a
 * player can keep only the groups they are working on open. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group" open>
      <summary>
        <h3>{title}</h3>
      </summary>
      {children}
    </details>
  );
}

/** Whether the right eye wears the left's color or its own (heterochromia). */
const EYE_MATCH = [
  { id: "same", label: "Same as left" },
  { id: "own", label: "Its own color" },
] as const;

// Pronoun choices for the name tag; the empty id means none are shown.
const PRONOUN_CHIPS = [
  { id: "", label: "None shown" },
  ...PRONOUNS.map((p) => ({ id: p, label: p })),
];

// Screen-effect (buzz) intensity choices, labeled from the game's intensity ids.
const EFFECT_LEVELS = INTENSITIES.map((id) => ({
  id,
  label: id === "off" ? "Off" : id === "low" ? "Low" : "Full",
}));

// On/off choices for the high-quality audio setting.
const HIGH_AUDIO_CHIPS = [
  { id: "on", label: "On" },
  { id: "off", label: "Off" },
] as const;

/**
 * The closet's tabs, in order. Face, makeup and hair frame the camera on the head;
 * the rest show the full doll.
 */
export const MIRROR_TABS = [
  { id: "face", label: "Face" },
  { id: "makeup", label: "Makeup" },
  { id: "hair", label: "Hair" },
  { id: "body", label: "Body" },
  { id: "outfit", label: "Outfit" },
] as const;
/** One of the closet tab ids from MIRROR_TABS. */
export type MirrorTab = (typeof MIRROR_TABS)[number]["id"];

/**
 * The Mirror's body: the active tab's groups. `tab`/`setTab` are controlled by
 * the overlay; `look`, `swim`, `body` and `closet` are the save's slices with
 * their setters; `wardrobe` lists owned item ids; `effects`, `highAudio` and
 * `softParanoia` are settings shown on the Body tab (the audio and paranoia
 * switches only when their setters are given).
 */
export function Mirror({
  tab,
  setTab,
  look,
  setLook,
  swim,
  setSwim,
  wardrobe,
  body,
  setBody,
  closet,
  setCloset,
  effects,
  setEffects,
  highAudio = true,
  setHighAudio,
  softParanoia = false,
  setSoftParanoia,
}: {
  tab: MirrorTab;
  setTab: (tab: MirrorTab) => void;
  look: Look;
  setLook: (look: Look) => void;
  swim: SwimLook;
  setSwim: (swim: SwimLook) => void;
  wardrobe: readonly string[];
  body: BodyShape;
  setBody: (body: BodyShape) => void;
  closet: ClosetSave;
  setCloset: (closet: ClosetSave) => void;
  effects: Intensity;
  setEffects: (effects: Intensity) => void;
  highAudio?: boolean;
  setHighAudio?: ((highAudio: boolean) => void) | undefined;
  softParanoia?: boolean;
  setSoftParanoia?: ((softParanoia: boolean) => void) | undefined;
}) {
  useEffect(() => {
    preloadWardrobeSounds();
  }, []);
  // The decoded face settings (shapes, colors, sliders).
  const face = faceOf(look);
  // Makeup-tab filters: search text, style, color family and favorites only.
  const [makeupQuery, setMakeupQuery] = useState("");
  const [makeupStyle, setMakeupStyle] = useState<Style | "all">("all");
  const [makeupColor, setMakeupColor] = useState<ColorFamily | "all">("all");
  const [makeupFavoritesOnly, setMakeupFavoritesOnly] = useState(false);
  // The same filter object feeds every makeup catalog through `find`.
  const makeupFilter = {
    query: makeupQuery,
    style: makeupStyle === "all" ? undefined : makeupStyle,
    color: makeupColor === "all" ? undefined : makeupColor,
    favoritesOnly: makeupFavoritesOnly,
  };
  // the picked item and "none" stay listed, like the worn garment and None in
  // WardrobePicker, so each picker keeps its value and swatch under any
  // filter and an accessory can always come off
  const find = <
    T extends { id: string; label: string; color?: string; swatch?: string },
  >(
    category: ClosetCategory,
    items: readonly T[],
    value: string | undefined,
  ): T[] => {
    const shown = filterClosetItems(
      category,
      items,
      makeupFilter,
      closet.favorites,
    );
    const kept = items.filter(
      (item) =>
        (item.id === value || item.id === "none") && !shown.includes(item),
    );
    return [...kept, ...shown];
  };
  // A favorite toggle for the picked item, or nothing for "none" and custom
  // shades (toggleItemFavorite returns the same object when it refuses).
  const favBtn = (category: ClosetCategory, id: string, label: string) => {
    // "none" is nothing to keep, and a custom shade is not a catalog item
    if (id === "none" || toggleItemFavorite(closet, category, id) === closet)
      return null;
    const isFav = closet.favorites.includes(favoriteKey(category, id));
    return (
      <button
        type="button"
        className="chip"
        aria-pressed={isFav}
        onClick={() => setCloset(toggleItemFavorite(closet, category, id))}
      >
        {isFav ? `★ ${label}` : `☆ Favorite ${label}`}
      </button>
    );
  };
  // Decoded makeup and piercings (both stored as strings on the look).
  const makeup = makeupOf(look);
  const piercings = piercingsOf(look);
  // jewelry: a group of slots, and which of a pair a pick goes to
  const [jewelGroup, setJewelGroup] = useState<JewelryKind>("lobe");
  const [jewelSide, setJewelSide] = useState<JewelrySide>("both");
  const jewelry = jewelryOf(look);
  // The slots (e.g. both lobes) the jewelry group and side select.
  const jewelSlots = slotsFor(jewelGroup, jewelSide);
  const jewelGroupInfo = JEWELRY_GROUPS.find((g) => g.id === jewelGroup);
  // The first piece worn on a selected slot stands for the finish pickers.
  const worn =
    jewelSlots.map((slot) => jewelry[slot]).find((w) => w !== null) ?? null;
  const wornPiece = JEWELRY.find((p) => p.id === worn?.piece);
  const stoned = stoneWorn(jewelry, jewelSlots);
  const stonedPiece = JEWELRY.find((p) => p.id === stoned?.piece);
  // fabric hair pieces take the stone choice as their color
  const stoneLabel = stonedPiece?.stone === "color" ? "Color" : "Stone";
  // Puts a piece on every selected slot (null takes them off).
  const wear = (next: { piece: string; metal: string; stone: string } | null) =>
    setLook({
      ...look,
      jewelry: encodeJewelry(wearIn(jewelry, jewelSlots, next)),
    });

  // a new metal or stone keeps each side's own piece
  const finish = (change: { metal?: string; stone?: string }) =>
    setLook({
      ...look,
      jewelry: encodeJewelry(refinish(jewelry, jewelSlots, change)),
    });
  // Writers that re-encode the makeup or face back into the look.
  const setMakeup = (next: Makeup) =>
    setLook({ ...look, makeup: encodeMakeup(next) });
  const setFace = (next: Face) => setLook({ ...look, face: encodeFace(next) });
  const tie = hairTiePicker(look);
  // One entry per tab; only the active one is rendered at the bottom.
  const tabs: Record<MirrorTab, ReactNode> = {
    face: (
      <>
        <Group title="Skin">
          <ColorPicker
            label="Skin tone"
            options={SKINS}
            value={look.skin}
            onPick={(skin) => setLook({ ...look, skin })}
          />
          <Segmented
            label="Vitiligo"
            options={VITILIGO}
            value={makeup.vitiligo}
            onPick={(vitiligo) => setMakeup({ ...makeup, vitiligo })}
            className="strength"
          />
          <Chips
            label="Birthmark"
            options={BIRTHMARKS}
            value={makeup.birthmark}
            onPick={(birthmark) => setMakeup({ ...makeup, birthmark })}
          />
        </Group>
        <Group title="Face shape">
          <Tiles
            label="Face shape"
            options={FACE_SHAPES}
            value={face.faceShape}
            onPick={(faceShape) => setFace({ ...face, faceShape })}
            tiles="face"
          />
        </Group>
        <Group title="Eyes">
          <Tiles
            label="Eye shape"
            options={EYE_SHAPES}
            value={face.eyeShape}
            onPick={(eyeShape) => setFace({ ...face, eyeShape })}
            tiles="eye"
          />
          <ColorPicker
            label="Eye color"
            options={EYE_COLORS}
            value={face.eyeColor}
            onPick={(eyeColor) => setFace({ ...face, eyeColor })}
          />
          <Tiles
            label="Iris pattern"
            options={IRIS_PATTERNS}
            value={face.irisPattern}
            onPick={(irisPattern) => setFace({ ...face, irisPattern })}
            tiles="iris"
            imageOf={(id) => `/models/doll/textures/iris/${id}.webp`}
          />
          <Segmented
            label="Right eye"
            options={EYE_MATCH}
            value={face.eyeColorRight === undefined ? "same" : "own"}
            onPick={(match) => {
              // "Same as left" drops the right-eye override; "Its own color" starts it at the left eye's color.
              const { eyeColorRight: _right, ...same } = face;
              setFace(
                match === "same"
                  ? same
                  : { ...face, eyeColorRight: face.eyeColor },
              );
            }}
            className="strength"
          />
          {face.eyeColorRight !== undefined && (
            <ColorPicker
              label="Right eye color"
              options={EYE_COLORS}
              value={face.eyeColorRight}
              onPick={(eyeColorRight) => setFace({ ...face, eyeColorRight })}
            />
          )}
        </Group>
        <Group title="Nose">
          <Tiles
            label="Nose"
            options={NOSES}
            value={face.noseShape}
            onPick={(noseShape) => setFace({ ...face, noseShape })}
            tiles="nose"
          />
        </Group>
        <Group title="Lips">
          <Tiles
            label="Lip shape"
            options={LIP_SHAPES}
            value={face.lipShape}
            onPick={(lipShape) => setFace({ ...face, lipShape })}
            tiles="lips"
          />
        </Group>
        <Group title="Fine tune">
          {FACE_SLIDERS.map((s) => (
            <Slider
              key={s.id}
              label={s.label}
              value={face[s.id]}
              min={-1}
              max={1}
              step={0.1}
              onChange={(v) => setFace({ ...face, [s.id]: v })}
            />
          ))}
        </Group>
      </>
    ),
    // Makeup tab: a search, style, color and favorites filter that narrows the
    // catalogs routed through `find` (lipstick, eyeshadow, blush, highlighter,
    // and the accessories further down), then one group per feature.
    makeup: (
      <>
        <section
          className="closet-find"
          aria-label="Find makeup and accessories"
        >
          <input
            type="search"
            aria-label="Search makeup and accessories"
            placeholder="Search makeup, piercings, accessories"
            value={makeupQuery}
            onChange={(e) => setMakeupQuery(e.target.value)}
          />
          <Chips
            label="Style"
            options={[
              { id: "all", label: "All styles" },
              ...STYLES.map((id) => ({
                id,
                label: id.charAt(0).toUpperCase() + id.slice(1),
              })),
            ]}
            value={makeupStyle}
            onPick={setMakeupStyle}
          />
          <Chips
            label="Color"
            options={[
              { id: "all", label: "All colors" },
              ...COLOR_FAMILIES.map((id) => ({
                id,
                label: id.charAt(0).toUpperCase() + id.slice(1),
              })),
            ]}
            value={makeupColor}
            onPick={setMakeupColor}
          />
          <button
            type="button"
            className="chip"
            aria-pressed={makeupFavoritesOnly}
            onClick={() => setMakeupFavoritesOnly(!makeupFavoritesOnly)}
          >
            Favorites only
          </button>
        </section>
        <Group title="Lipstick">
          <ColorPicker
            label="Lipstick"
            options={find("lip", wearable(LIPS, wardrobe), look.lips)}
            value={look.lips}
            onPick={(lips) => setLook({ ...look, lips })}
          />
          {favBtn("lip", look.lips, "lip shade")}
          <Tiles
            label="Lip finish"
            options={GLOSSES}
            value={makeup.gloss}
            onPick={(gloss) => setMakeup({ ...makeup, gloss })}
            tiles="gloss"
          />
          <p className="tiles-label">Lip liner</p>
          <Chips
            label="Lip liner"
            options={LIP_LINERS}
            value={makeup.lipLiner}
            onPick={(lipLiner) => setMakeup({ ...makeup, lipLiner })}
          />
          <p className="tiles-label">Lip style</p>
          <Chips
            label="Lip style"
            options={LIP_STYLES}
            value={makeup.lipStyle}
            onPick={(lipStyle) => setMakeup({ ...makeup, lipStyle })}
          />
        </Group>
        <Group title="Eyeshadow">
          <ColorPicker
            label="Eyeshadow"
            options={find("shadow", EYESHADOWS, look.shadow)}
            value={look.shadow}
            onPick={(shadow) => setLook({ ...look, shadow })}
          />
          {favBtn("shadow", look.shadow, "eyeshadow")}
          <Tiles
            label="Eyeshadow style"
            options={SHADOW_STYLES}
            value={makeup.shadowStyle}
            onPick={(shadowStyle) => setMakeup({ ...makeup, shadowStyle })}
            tiles="shadow"
          />
        </Group>
        <Group title="Eyeliner">
          <Chips
            label="Eyeliner"
            options={LINERS}
            value={makeup.liner}
            onPick={(liner) => setMakeup({ ...makeup, liner })}
          />
          <Chips
            label="Lower liner"
            options={LOWER_LINERS}
            value={makeup.lowerLiner}
            onPick={(lowerLiner) => setMakeup({ ...makeup, lowerLiner })}
          />
          <ColorPicker
            label="Liner color"
            options={LINER_COLORS}
            value={makeup.linerColor}
            onPick={(linerColor) => setMakeup({ ...makeup, linerColor })}
          />
        </Group>
        <Group title="Lashes and under-eye">
          <Chips
            label="Lashes"
            options={LASHES}
            value={makeup.lashes}
            onPick={(lashes) => setMakeup({ ...makeup, lashes })}
          />
          <Segmented
            label="Lower lashes"
            options={LOWER_LASHES}
            value={makeup.lowerLashes}
            onPick={(lowerLashes) => setMakeup({ ...makeup, lowerLashes })}
            className="strength"
          />
          <ColorPicker
            label="Mascara color"
            options={LASH_COLORS}
            value={makeup.lashColor}
            onPick={(lashColor) => setMakeup({ ...makeup, lashColor })}
          />
          <Segmented
            label="Aegyo sal"
            options={AEGYO_SAL}
            value={makeup.aegyoSal}
            onPick={(aegyoSal) => setMakeup({ ...makeup, aegyoSal })}
            className="strength"
          />
        </Group>
        {/* Brows: tile silhouettes, a color, and fine-tune sliders (-1 to 1) stored as the encoded `browTune` */}
        <Group title="Brows">
          <BrowPicker
            value={look.brows}
            color={browColor(look)}
            onPick={(brows) => setLook({ ...look, brows })}
          />
          <ColorPicker
            label="Brow color"
            options={BROW_COLORS}
            value={browColor(look)}
            onPick={(color) => setLook({ ...look, browColor: color })}
          />
          {BROW_TUNES.map((s) => (
            <Slider
              key={s.id}
              label={s.label}
              value={browTuneOf(look)[s.id]}
              min={-1}
              max={1}
              step={0.1}
              onChange={(v) =>
                setLook({
                  ...look,
                  browTune: encodeBrowTune({ ...browTuneOf(look), [s.id]: v }),
                })
              }
            />
          ))}
        </Group>
        <Group title="Blush">
          <ColorPicker
            label="Blush"
            options={find("blush", BLUSHES, makeup.blush)}
            value={makeup.blush}
            onPick={(blush) => setMakeup({ ...makeup, blush })}
          />
          {favBtn("blush", makeup.blush, "blush")}
          <Segmented
            label="Blush strength"
            options={STRENGTHS}
            value={makeup.blushStrength}
            onPick={(blushStrength) => setMakeup({ ...makeup, blushStrength })}
            className="strength"
          />
          <Chips
            label="Blush style"
            options={BLUSH_STYLES}
            value={makeup.blushStyle}
            onPick={(blushStyle) => setMakeup({ ...makeup, blushStyle })}
          />
        </Group>
        <Group title="Highlighter, bronzer and contour">
          <ColorPicker
            label="Highlighter"
            options={find("highlight", HIGHLIGHTERS, makeup.highlight)}
            value={makeup.highlight}
            onPick={(highlight) => setMakeup({ ...makeup, highlight })}
          />
          {favBtn("highlight", makeup.highlight, "highlighter")}
          <Chips
            label="Highlighter style"
            options={HIGHLIGHT_STYLES}
            value={makeup.highlightStyle}
            onPick={(highlightStyle) =>
              setMakeup({ ...makeup, highlightStyle })
            }
          />
          <Chips
            label="Bronzer"
            options={BRONZERS}
            value={makeup.bronzer}
            onPick={(bronzer) => setMakeup({ ...makeup, bronzer })}
          />
          <Chips
            label="Contour"
            options={CONTOURS}
            value={makeup.contour}
            onPick={(contour) => setMakeup({ ...makeup, contour })}
          />
        </Group>
        <Group title="Freckles">
          <Chips
            label="Freckles"
            options={FRECKLES}
            value={makeup.freckles}
            onPick={(freckles) => setMakeup({ ...makeup, freckles })}
          />
        </Group>
        <Group title="Skin details">
          <Chips
            label="Under-eye"
            options={UNDER_EYE}
            value={makeup.underEye}
            onPick={(underEye) => setMakeup({ ...makeup, underEye })}
          />
          <Chips
            label="Dimples"
            options={DIMPLES}
            value={makeup.dimples}
            onPick={(dimples) => setMakeup({ ...makeup, dimples })}
          />
          <Segmented
            label="Smile lines"
            options={SMILE_LINES}
            value={makeup.smileLines}
            onPick={(smileLines) => setMakeup({ ...makeup, smileLines })}
            className="strength"
          />
          <Segmented
            label="Skin texture"
            options={SKIN_TEXTURES}
            value={makeup.skinTexture}
            onPick={(skinTexture) => setMakeup({ ...makeup, skinTexture })}
            className="strength"
          />
          <Chips
            label="Blemishes"
            options={BLEMISHES}
            value={makeup.blemishes}
            onPick={(blemishes) => setMakeup({ ...makeup, blemishes })}
          />
          <Chips
            label="Scar"
            options={SCARS}
            value={makeup.scar}
            onPick={(scar) => setMakeup({ ...makeup, scar })}
          />
          <Chips
            label="Redness"
            options={REDNESS}
            value={makeup.redness}
            onPick={(redness) => setMakeup({ ...makeup, redness })}
          />
          <Chips
            label="Pigmentation"
            options={PIGMENT}
            value={makeup.pigment}
            onPick={(pigment) => setMakeup({ ...makeup, pigment })}
          />
          <Chips
            label="Tan lines"
            options={TAN_LINES}
            value={makeup.tanLines}
            onPick={(tanLines) => setMakeup({ ...makeup, tanLines })}
          />
        </Group>
        {/* Accessories: each catalog goes through `find` (filters and favorites); piercings are
            limited to the styles the wardrobe may wear. Hearing aids and bindis are plain
            catalog options. */}
        <Group title="Glasses">
          <Tiles
            label="Glasses"
            options={find("glasses", GLASSES, makeup.glasses).map((g) => ({
              ...g,
              ...(g.id === "none" ? { thumbnail: false as const } : {}),
            }))}
            value={makeup.glasses}
            onPick={(glasses) => setMakeup({ ...makeup, glasses })}
            tiles="glasses"
          />
          {makeup.glasses !== "none" && (
            <>
              <p className="tiles-label">Frame</p>
              <Swatches
                label="Frame color"
                options={FRAME_COLORS}
                value={makeup.frameColor}
                onPick={(frameColor) => setMakeup({ ...makeup, frameColor })}
              />
              <p className="tiles-label">Lenses</p>
              <Swatches
                label="Lenses"
                options={LENSES}
                value={makeup.lens}
                onPick={(lens) => setMakeup({ ...makeup, lens })}
              />
            </>
          )}
          {favBtn("glasses", makeup.glasses, "glasses")}
        </Group>
        <Group title="Bindi and hearing aids">
          <Chips
            label="Bindi"
            options={find("bindi", BINDIS, makeup.bindi)}
            value={makeup.bindi}
            onPick={(bindi) => setMakeup({ ...makeup, bindi })}
          />
          {favBtn("bindi", makeup.bindi, "bindi")}
          <Chips
            label="Hearing aids"
            options={find("hearing", HEARING_AIDS, makeup.hearing)}
            value={makeup.hearing}
            onPick={(hearing) => setMakeup({ ...makeup, hearing })}
          />
          {favBtn("hearing", makeup.hearing, "hearing aids")}
        </Group>
        {/* One tile row per spot; the shop's "Ink & Needle" counter sells the locked styles. */}
        <Group title="Piercings">
          {PIERCING_SPOTS.map((spot) => (
            <Fragment key={spot.id}>
              <p className="tiles-label">{spot.label}</p>
              <Tiles
                label={`${spot.label} piercing`}
                options={find(
                  "piercing",
                  wearable(PIERCING_STYLES, wardrobe),
                  piercings[spot.id],
                )}
                value={piercings[spot.id]}
                onPick={(style) =>
                  setLook({
                    ...look,
                    piercings: encodePiercings({
                      ...piercings,
                      [spot.id]: style,
                    }),
                  })
                }
                tiles={`pierce-${spot.id}`}
              />
              {favBtn(
                "piercing",
                piercings[spot.id],
                `${spot.label.toLowerCase()} piercing`,
              )}
            </Fragment>
          ))}
        </Group>
        <Group title="Jewelry">
          <Chips
            label="Jewelry spot"
            options={JEWELRY_GROUPS}
            value={jewelGroup}
            onPick={setJewelGroup}
          />
          {jewelGroupInfo && jewelGroupInfo.slots.length > 1 && (
            <Segmented
              label="Which side"
              options={JEWELRY_SIDES}
              value={jewelSide}
              onPick={setJewelSide}
              className="strength"
            />
          )}
          {/* Only pieces, metals and stones the player owns are listed; the rest are sold at the jewelry case. */}
          <p className="tiles-label">Piece</p>
          <Tiles
            label={`${jewelGroupInfo?.label ?? "Jewelry"} piece`}
            tiles="jewelry"
            options={find(
              "jewelry",
              [
                { id: "none", label: "None", thumbnail: false as const },
                ...piecesFor(jewelGroup)
                  .filter((p) => ownsJewel("piece", p.id, wardrobe))
                  .map((p) => ({
                    id: p.id,
                    label: p.label,
                    ...("thumbnail" in p ? {} : { thumbnail: false as const }),
                  })),
              ],
              worn?.piece ?? "none",
            )}
            value={worn?.piece ?? "none"}
            onPick={(piece) => {
              if (piece === (worn?.piece ?? "none")) return;
              const next = JEWELRY.find((p) => p.id === piece);
              wear(
                next
                  ? {
                      piece,
                      ...startFinish(wardrobe, worn, next.stone),
                    }
                  : null,
              );
              playWardrobeEquip();
            }}
          />
          {worn && (
            <>
              <p className="tiles-label">Metal</p>
              <ColorPicker
                label="Metal"
                options={METALS.filter((m) =>
                  ownsJewel("metal", m.id, wardrobe),
                ).map((m) => ({
                  ...m,
                  swatch: METAL_COLORS[m.id],
                }))}
                value={worn.metal}
                onPick={(metal) => finish({ metal })}
              />
              {/* A stone (or, for fabric hair pieces, a color) picker only for pieces that carry one */}
              {stoned && stonedPiece?.stone && (
                <>
                  <p className="tiles-label">{stoneLabel}</p>
                  <ColorPicker
                    label={
                      stoneLabel === "Color"
                        ? `${jewelGroupInfo?.label ?? "Piece"} color`
                        : stoneLabel
                    }
                    options={STONES.filter((st) =>
                      ownsFinish(stoned.piece, st.id, wardrobe),
                    ).map((st) => ({
                      ...st,
                      swatch:
                        st.id !== "none"
                          ? STONE_COLORS[st.id]
                          : stonedPiece.stone === "color"
                            ? FABRIC_NONE
                            : metalColor(stoned.metal),
                    }))}
                    value={stoned.stone}
                    onPick={(stone) => finish({ stone })}
                  />
                </>
              )}
              {favBtn("jewelry", worn.piece, wornPiece?.label ?? "piece")}
            </>
          )}
        </Group>
      </>
    ),
    // Hair tab: the style (owned ones only) and its color. Switching style
    // keeps the color unless the style cannot use it (hairColorForStyle).
    hair: (
      <>
        <Group title="Style">
          <Tiles
            label="Hair style"
            options={wearable(CLOSET_HAIR_STYLES, wardrobe)}
            value={look.hairStyle}
            onPick={(hairStyle) =>
              setLook({
                ...look,
                hairStyle,
                hairColor: hairColorForStyle(hairStyle, look.hairColor),
              })
            }
            tiles="hair"
          />
        </Group>
        <Group title="Color">
          <ColorPicker
            label="Hair color"
            options={
              hasOriginalHairColor(look.hairStyle)
                ? [
                    {
                      id: "original",
                      label: "Original color",
                      swatch: "#6a4b39",
                    },
                    ...HAIR_COLORS,
                  ]
                : HAIR_COLORS
            }
            value={hairColorForStyle(look.hairStyle, look.hairColor)}
            onPick={(hairColor) => setLook({ ...look, hairColor })}
          />
        </Group>
        {tie && (
          <Group title={tie.label}>
            <ColorPicker
              label={tie.label}
              options={HAIR_COLORS}
              value={tie.color}
              onPick={(tieColor) => setLook({ ...look, tieColor })}
            />
          </Group>
        )}
      </>
    ),
    // Body tab: build, facial hair, walk, limbs, pronouns, figure and the body sliders.
    // The optional fields (beard, limbs, pronouns) are removed from the look rather
    // than set to "none" because validateLook rejects an undefined field.
    body: (
      <>
        <Group title="Build">
          <Chips
            label="Build"
            options={BODIES}
            value={bodyOf(look)}
            onPick={(build) => setLook({ ...look, body: build })}
          />
          <Chips
            label="Facial hair"
            options={BEARDS}
            value={look.beard ?? "none"}
            onPick={(beard) => {
              // none drops the key: validateLook refuses an undefined field
              const { beard: _, ...rest } = look;
              setLook(beard === "none" ? rest : { ...rest, beard });
            }}
          />
        </Group>
        <Group title="Walk">
          <Chips
            label="Walk style"
            options={GAITS.filter((g) => g.id !== "carrying")}
            value={gaitOf(look.gait).id}
            onPick={(gait) => setLook({ ...look, gait })}
          />
        </Group>
        <Group title="Limbs">
          {LIMB_SPOTS.map((spot) => (
            <Chips
              key={spot.id}
              label={spot.label}
              options={LIMB_STYLES}
              value={limbsOf(look)[spot.id]}
              onPick={(style) => {
                const limbs = { ...limbsOf(look), [spot.id]: style };
                // all natural drops the key: validateLook refuses an undefined field
                const { limbs: _, ...rest } = look;
                setLook(
                  Object.values(limbs).every((l) => l === "natural")
                    ? rest
                    : { ...rest, limbs: encodeLimbs(limbs) },
                );
              }}
            />
          ))}
        </Group>
        <Group title="Pronouns">
          <Chips
            label="Pronouns"
            options={PRONOUN_CHIPS}
            value={look.pronouns ?? ""}
            onPick={(pronouns) => {
              // none drops the key: validateLook refuses an undefined field
              const { pronouns: _, ...rest } = look;
              setLook(pronouns ? { ...rest, pronouns } : rest);
            }}
          />
        </Group>
        <Group title="Figure">
          <Tiles
            label="Figure"
            options={FIGURES}
            value={face.figure}
            onPick={(figure) => setFace({ ...face, figure })}
            tiles="figure"
          />
          {BODY_TRAITS.map((trait) => (
            <Slider
              key={trait}
              label={BODY_LABELS[trait]}
              value={body[trait]}
              onChange={(value) =>
                setBody({ ...body, [trait]: clampTrait(value) })
              }
            />
          ))}
        </Group>
      </>
    ),
    // Outfit tab: a whole ready-made outfit and its color, then the mix-and-match
    // pickers, shoes, swimwear, and (age-gated) the drunk-effects and high-audio settings.
    outfit: (
      <>
        <Group title="Outfit">
          <Tiles
            label="Outfit"
            tiles="outfit"
            options={OUTFITS.filter(
              (o) => o.id !== "night-runner" || ownsOutfit(o.id, wardrobe),
            ).map((o) => {
              const owned = ownsOutfit(o.id, wardrobe);
              const price = outfitPrice(o.id);
              const item = outfitShopItem(o.id);
              const store = item ? shopName(item.store) : "Shop";
              return {
                id: o.id,
                label: o.label,
                unowned: !owned,
                price,
                store,
                ...(item ? { onShop: () => openShop(item.store, store) } : {}),
                ...("thumbnail" in o && o.thumbnail === false
                  ? { thumbnail: false as const }
                  : {}),
              };
            })}
            value={look.outfit}
            onPick={(outfit) => {
              if (
                (outfit === look.outfit && !look.wear) ||
                !ownsOutfit(outfit, wardrobe)
              )
                return;
              // a whole outfit goes on over any mix (dropping `wear` clears the mix)
              const { wear: _mixed, ...rest } = look;
              setLook({ ...rest, outfit });
              playWardrobeEquip();
            }}
          />
          <ColorPicker
            label="Outfit color"
            options={OUTFIT_COLORS}
            value={look.outfitColor}
            onPick={(outfitColor) =>
              setLook({
                ...look,
                outfitColor,
                // and dyes every garment of a mix
                ...(look.wear
                  ? { wear: encodeWear(recolor(wearOf(look), outfitColor)) }
                  : {}),
              })
            }
          />
        </Group>
        <WardrobePicker
          look={look}
          setLook={setLook}
          wardrobe={wardrobe}
          closet={closet}
          setCloset={setCloset}
        />
        <Group title="Shoes">
          <Tiles
            label="Shoes"
            tiles="shoes"
            options={[
              { id: "outfit", label: "With the outfit", thumbnail: false },
              ...wearable(SHOES, wardrobe),
            ]}
            value={look.shoes ?? "outfit"}
            onPick={(pick) => {
              if (pick === (look.shoes ?? "outfit")) return;
              const { shoes: _old, ...rest } = look;
              setLook(isShoe(pick) ? { ...rest, shoes: pick } : rest);
              playWardrobeEquip();
            }}
          />
          {look.shoes && favBtn("shoe", look.shoes, "shoes")}
        </Group>
        <Group title="Swimsuit">
          <Tiles
            label="Swimsuit"
            tiles="swim"
            options={SWIMSUITS}
            value={swim.style}
            onPick={(style) => {
              if (style === swim.style) return;
              setSwim({ ...swim, style });
              playWardrobeEquip();
            }}
          />
          <ColorPicker
            label="Swimsuit color"
            options={OUTFIT_COLORS}
            value={swim.color}
            onPick={(color) => setSwim({ ...swim, color })}
          />
        </Group>
        {/* Age gating: these two settings exist only on tiers that allow alcohol / drugs. */}
        {allows(activeTier(), "alcohol") && (
          <Group title="Drunk effects">
            <Chips
              label="Drunk effects"
              options={EFFECT_LEVELS}
              value={effects}
              onPick={setEffects}
            />
          </Group>
        )}
        {allows(activeTier(), "drugs") && setHighAudio && (
          <Group title="High audio">
            <Chips
              label="High audio"
              options={HIGH_AUDIO_CHIPS}
              value={highAudio ? "on" : "off"}
              onPick={(v) => setHighAudio(v === "on")}
            />
          </Group>
        )}
        {allows(activeTier(), "drugs") && setSoftParanoia && (
          <Group title="Soft paranoia">
            <Chips
              label="Soft paranoia"
              options={HIGH_AUDIO_CHIPS}
              value={softParanoia ? "on" : "off"}
              onPick={(v) => setSoftParanoia(v === "on")}
            />
          </Group>
        )}
      </>
    ),
  };
  return (
    <>
      {/* Dev-only link to the Character Lab (stripped from production builds). */}
      {import.meta.env.DEV && (
        <a
          className="chip"
          href="/?lab=character"
          target="_blank"
          rel="noreferrer"
        >
          Open Character Lab — fit hair, clothes & jewelry
        </a>
      )}
      <div className="mirror-tabs" role="tablist" aria-label="Closet">
        {MIRROR_TABS.map((t, idx) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`mirror-tab-${t.id}`}
            aria-selected={tab === t.id}
            tabIndex={tab === t.id ? 0 : -1}
            aria-controls="mirror-panel"
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => {
              let next = -1;
              if (e.key === "ArrowRight") next = (idx + 1) % MIRROR_TABS.length;
              else if (e.key === "ArrowLeft")
                next = (idx - 1 + MIRROR_TABS.length) % MIRROR_TABS.length;
              else if (e.key === "Home") next = 0;
              else if (e.key === "End") next = MIRROR_TABS.length - 1;
              if (next < 0) return;
              e.preventDefault();
              const target = MIRROR_TABS[next];
              if (!target) return;
              setTab(target.id);
              const buttons =
                e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                  '[role="tab"]',
                );
              buttons?.[next]?.focus();
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        id="mirror-panel"
        className="mirror-panel"
        role="tabpanel"
        aria-labelledby={`mirror-tab-${tab}`}
      >
        <SavedLooks
          closet={closet}
          setCloset={setCloset}
          look={look}
          setLook={setLook}
          body={body}
          setBody={setBody}
          swim={swim}
          setSwim={setSwim}
          wardrobe={wardrobe}
        />
        {/* Saved looks sit above every tab. Keying by tab remounts the groups on a tab change, so each tab opens with its groups unfolded. */}
        <Fragment key={tab}>{tabs[tab]}</Fragment>
      </div>
    </>
  );
}
