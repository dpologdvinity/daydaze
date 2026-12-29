// Jewelry beyond piercings: earrings, necklaces, rings, bracelets, watches,
// anklets and hair pieces (headbands, tiaras, clips, bows, scrunchies). Each
// slot on the doll holds at most one piece, worked in a metal and set with a
// stone. Metals and stones are material choices, not
// separate pieces, so one catalog row covers every finish.
//
// A look carries its jewelry as one short code: two base-36 digits per slot,
// the piece's place in its kind's list (0 for an empty slot) and its finish,
// metal * STONES.length + stone (4 metals x 9 stones fill one digit exactly).
// Slots are only ever added at the end and trailing empty slots are dropped,
// so older, shorter codes still decode. Custom RGB metal or stone colors ride
// after `|` as comma-separated `<slot><metal>:<stone>` entries (the slot's
// base digit uses index 0 for each custom side).
import { isColor } from "../core/color.ts";

/** Where a piece is worn; each slot takes pieces of one kind. */
export type JewelryKind =
  | "lobe"
  | "upper"
  | "collar"
  | "necklace"
  | "wrist"
  | "hand"
  | "ankle"
  | "crown"
  | "hairBack"
  | "hairSide"
  | "forehead"
  | "septum";

/** The slots on the doll, in code order (append only). */
export const JEWELRY_SLOTS = [
  { id: "lobeL", kind: "lobe", label: "Left earlobe" },
  { id: "lobeR", kind: "lobe", label: "Right earlobe" },
  { id: "upperL", kind: "upper", label: "Left upper ear" },
  { id: "upperR", kind: "upper", label: "Right upper ear" },
  { id: "neck", kind: "collar", label: "Choker" },
  { id: "chest", kind: "necklace", label: "Necklace" },
  { id: "wristL", kind: "wrist", label: "Left wrist" },
  { id: "wristR", kind: "wrist", label: "Right wrist" },
  { id: "handL", kind: "hand", label: "Left hand rings" },
  { id: "handR", kind: "hand", label: "Right hand rings" },
  { id: "ankleL", kind: "ankle", label: "Left ankle" },
  { id: "ankleR", kind: "ankle", label: "Right ankle" },
  // hair pieces, on the hair's surface (or the scalp, bald)
  { id: "crown", kind: "crown", label: "Headband or tiara" },
  { id: "hairBack", kind: "hairBack", label: "Back of the hair" },
  { id: "hairSide", kind: "hairSide", label: "Side of the hair" },
  { id: "forehead", kind: "forehead", label: "Forehead" },
  { id: "septum", kind: "septum", label: "Septum" },
] as const satisfies readonly {
  id: string;
  kind: JewelryKind;
  label: string;
}[];

/** Metals every piece can be worked in. */
export const METALS = [
  { id: "silver", label: "Silver" },
  { id: "gold", label: "Gold" },
  { id: "rose-gold", label: "Rose gold" },
  { id: "black", label: "Black steel" },
] as const;

/** Stones for the pieces that hold one ("none" leaves the setting plain). */
export const STONES = [
  { id: "none", label: "No stone" },
  { id: "diamond", label: "Diamond" },
  { id: "pearl", label: "Pearl" },
  { id: "opal", label: "Opal" },
  { id: "ruby", label: "Ruby" },
  { id: "emerald", label: "Emerald" },
  { id: "sapphire", label: "Sapphire" },
  { id: "onyx", label: "Onyx" },
  { id: "turquoise", label: "Turquoise" },
] as const;

/**
 * Every piece. `stone` marks pieces whose look changes with the stone
 * choice (true), pieces whose fabric takes the stone choice as its color
 * ("color"), and pieces that ignore it (false). `thumbnail` marks imported
 * models that have a rendered picker tile. Order within a kind is the code
 * order (append only), since a code stores the piece's place in its kind.
 */
export const JEWELRY = [
  // earlobes
  { id: "stud", kind: "lobe", label: "Round stud", stone: true },
  { id: "stud-heart", kind: "lobe", label: "Heart stud", stone: false },
  { id: "stud-star", kind: "lobe", label: "Star stud", stone: false },
  { id: "huggie", kind: "lobe", label: "Huggie", stone: false },
  { id: "hoop-small", kind: "lobe", label: "Small hoop", stone: false },
  { id: "hoop-medium", kind: "lobe", label: "Medium hoop", stone: false },
  { id: "hoop-large", kind: "lobe", label: "Large hoop", stone: false },
  { id: "hoop-huge", kind: "lobe", label: "Statement hoop", stone: false },
  { id: "drop", kind: "lobe", label: "Stone drop", stone: true },
  { id: "pearl-drop", kind: "lobe", label: "Pearl drop", stone: false },
  { id: "chandelier", kind: "lobe", label: "Chandelier", stone: true },
  { id: "threader", kind: "lobe", label: "Threader", stone: false },
  { id: "climber", kind: "lobe", label: "Ear climber", stone: true },
  // helix and conch
  { id: "helix-stud", kind: "upper", label: "Helix stud", stone: true },
  { id: "helix-hoop", kind: "upper", label: "Helix hoop", stone: false },
  { id: "helix-trio", kind: "upper", label: "Helix trio", stone: true },
  { id: "ear-cuff", kind: "upper", label: "Ear cuff", stone: false },
  { id: "cuff-stack", kind: "upper", label: "Double cuff", stone: false },
  { id: "conch-hoop", kind: "upper", label: "Conch hoop", stone: false },
  { id: "conch-stud", kind: "upper", label: "Conch stud", stone: true },
  { id: "industrial", kind: "upper", label: "Industrial bar", stone: false },
  { id: "star-cluster", kind: "upper", label: "Star cluster", stone: true },
  // at the base of the neck
  { id: "velvet-choker", kind: "collar", label: "Velvet choker", stone: true },
  { id: "pearl-choker", kind: "collar", label: "Pearl choker", stone: false },
  { id: "tennis-choker", kind: "collar", label: "Tennis choker", stone: true },
  { id: "chain-choker", kind: "collar", label: "Chain choker", stone: false },
  { id: "cuban", kind: "collar", label: "Cuban link", stone: false },
  { id: "herringbone", kind: "collar", label: "Herringbone", stone: false },
  { id: "collar-torque", kind: "collar", label: "Torque collar", stone: false },
  { id: "beaded-choker", kind: "collar", label: "Beaded choker", stone: true },
  // longer, over the chest
  { id: "box-chain", kind: "necklace", label: "Box chain", stone: false },
  { id: "rope-chain", kind: "necklace", label: "Rope chain", stone: false },
  { id: "solitaire", kind: "necklace", label: "Solitaire", stone: true },
  { id: "heart", kind: "necklace", label: "Heart pendant", stone: true },
  { id: "locket", kind: "necklace", label: "Locket", stone: false },
  { id: "name-plate", kind: "necklace", label: "Name plate", stone: false },
  { id: "pearl-strand", kind: "necklace", label: "Pearl strand", stone: false },
  { id: "layered", kind: "necklace", label: "Layered chains", stone: false },
  { id: "star", kind: "necklace", label: "Star pendant", stone: true },
  { id: "moon", kind: "necklace", label: "Crescent moon", stone: true },
  { id: "medallion", kind: "necklace", label: "Coin medallion", stone: false },
  { id: "bar", kind: "necklace", label: "Bar pendant", stone: false },
  // wrists
  { id: "watch-classic", kind: "wrist", label: "Classic watch", stone: false },
  { id: "watch-dress", kind: "wrist", label: "Dress watch", stone: true },
  { id: "watch-sport", kind: "wrist", label: "Sport watch", stone: false },
  { id: "watch-digital", kind: "wrist", label: "Digital watch", stone: false },
  { id: "smartwatch", kind: "wrist", label: "Smartwatch", stone: false },
  { id: "bangle", kind: "wrist", label: "Bangle", stone: false },
  { id: "bangle-stack", kind: "wrist", label: "Bangle stack", stone: false },
  {
    id: "chain-bracelet",
    kind: "wrist",
    label: "Chain bracelet",
    stone: false,
  },
  { id: "charm-bracelet", kind: "wrist", label: "Charm bracelet", stone: true },
  { id: "cuff", kind: "wrist", label: "Cuff", stone: true },
  {
    id: "tennis-bracelet",
    kind: "wrist",
    label: "Tennis bracelet",
    stone: true,
  },
  {
    id: "beaded-bracelet",
    kind: "wrist",
    label: "Beaded bracelet",
    stone: true,
  },
  // rings, as a set across one hand's fingers
  { id: "band", kind: "hand", label: "Plain band", stone: false },
  { id: "engagement", kind: "hand", label: "Solitaire ring", stone: true },
  { id: "ring-stack", kind: "hand", label: "Stacked bands", stone: false },
  { id: "signet", kind: "hand", label: "Pinky signet", stone: false },
  { id: "cocktail", kind: "hand", label: "Cocktail ring", stone: true },
  { id: "midi", kind: "hand", label: "Midi rings", stone: false },
  { id: "every-finger", kind: "hand", label: "Every finger", stone: false },
  { id: "two-finger", kind: "hand", label: "Index and ring", stone: true },
  { id: "thumb", kind: "hand", label: "Thumb ring", stone: false },
  { id: "eternity", kind: "hand", label: "Eternity band", stone: true },
  // ankles
  { id: "chain-anklet", kind: "ankle", label: "Chain anklet", stone: false },
  { id: "double-anklet", kind: "ankle", label: "Double chain", stone: false },
  { id: "charm-anklet", kind: "ankle", label: "Charm anklet", stone: true },
  { id: "beaded-anklet", kind: "ankle", label: "Beaded anklet", stone: true },
  { id: "pearl-anklet", kind: "ankle", label: "Pearl anklet", stone: false },
  { id: "bell-anklet", kind: "ankle", label: "Bell anklet", stone: false },
  { id: "tennis-anklet", kind: "ankle", label: "Tennis anklet", stone: true },
  { id: "cuban-anklet", kind: "ankle", label: "Cuban anklet", stone: false },
  // hair pieces; fabric ones take the stone choice
  // as their color (`stone: "color"`; none is near-black)
  { id: "thin-headband", kind: "crown", label: "Thin headband", stone: false },
  {
    id: "wide-headband",
    kind: "crown",
    label: "Wide headband",
    stone: "color",
  },
  {
    id: "padded-headband",
    kind: "crown",
    label: "Padded headband",
    stone: "color",
  },
  {
    id: "knot-headband",
    kind: "crown",
    label: "Knotted headband",
    stone: "color",
  },
  {
    id: "pearl-headband",
    kind: "crown",
    label: "Pearl headband",
    stone: false,
  },
  { id: "tiara", kind: "crown", label: "Tiara", stone: true },
  { id: "flower-crown", kind: "crown", label: "Flower crown", stone: "color" },
  {
    id: "braid-headband",
    kind: "crown",
    label: "Braided headband",
    stone: "color",
  },
  { id: "claw-clip", kind: "hairBack", label: "Claw clip", stone: "color" },
  { id: "big-claw", kind: "hairBack", label: "Big claw clip", stone: "color" },
  { id: "big-bow", kind: "hairBack", label: "Big bow", stone: "color" },
  { id: "small-bow", kind: "hairBack", label: "Small bow", stone: "color" },
  { id: "scrunchie", kind: "hairBack", label: "Scrunchie", stone: "color" },
  { id: "back-barrette", kind: "hairBack", label: "Barrette", stone: true },
  {
    id: "scarf-bow",
    kind: "hairBack",
    label: "Silk scarf bow",
    stone: "color",
  },
  { id: "hair-sticks", kind: "hairBack", label: "Hair sticks", stone: false },
  {
    id: "barrette-pair",
    kind: "hairSide",
    label: "Barrette pair",
    stone: true,
  },
  {
    id: "butterfly-clips",
    kind: "hairSide",
    label: "Butterfly clips",
    stone: "color",
  },
  { id: "flower-clip", kind: "hairSide", label: "Flower clip", stone: "color" },
  { id: "bobby-pins", kind: "hairSide", label: "Crossed pins", stone: false },
  { id: "star-clips", kind: "hairSide", label: "Star clips", stone: false },
  { id: "pearl-pins", kind: "hairSide", label: "Pearl pins", stone: false },
  { id: "snap-clips", kind: "hairSide", label: "Snap clips", stone: "color" },
  {
    id: "rhinestone-slide",
    kind: "hairSide",
    label: "Rhinestone slide",
    stone: true,
  },
  {
    id: "hero-gem",
    kind: "forehead",
    label: "Forehead gem",
    stone: true,
    thumbnail: true,
  },
  {
    id: "heroine-lightning-earrings",
    kind: "lobe",
    label: "Lightning earrings",
    stone: false,
    thumbnail: true,
  },
  {
    id: "hoop-earrings",
    kind: "lobe",
    label: "Wide hoop earrings",
    stone: false,
    thumbnail: true,
  },
  {
    id: "industrial-piercing",
    kind: "upper",
    label: "Imported industrial bar",
    stone: false,
    thumbnail: true,
  },
  {
    id: "septum-ring",
    kind: "septum",
    label: "Septum ring",
    stone: false,
    thumbnail: true,
  },
  {
    id: "ring-1",
    kind: "hand",
    label: "Slim ring",
    stone: false,
    thumbnail: true,
  },
  {
    id: "collar-chain",
    kind: "collar",
    label: "Chain collar",
    stone: false,
    thumbnail: true,
  },
  {
    id: "lace-choker",
    kind: "collar",
    label: "Lace choker",
    stone: false,
    thumbnail: true,
  },
  {
    id: "diamond-ring-and-wedding-band",
    kind: "hand",
    label: "Diamond ring and wedding band",
    stone: true,
    thumbnail: true,
  },
  {
    id: "pearl-earrings",
    kind: "lobe",
    label: "Imported pearl studs",
    stone: false,
    thumbnail: true,
  },
  {
    id: "pearl-necklace",
    kind: "necklace",
    label: "Imported pearl necklace",
    stone: false,
    thumbnail: true,
  },
  {
    id: "wedding-ring",
    kind: "hand",
    label: "Wedding band",
    stone: false,
    thumbnail: true,
  },
  {
    id: "diamond-ring-01",
    kind: "hand",
    label: "Diamond ring",
    stone: true,
    thumbnail: true,
  },
] as const satisfies readonly {
  id: string;
  kind: JewelryKind;
  label: string;
  stone: boolean | "color";
  thumbnail?: true;
}[];

/** One of JEWELRY_SLOTS' ids. */
export type JewelrySlot = (typeof JEWELRY_SLOTS)[number]["id"];
/** One of JEWELRY's ids. */
export type JewelryPiece = (typeof JEWELRY)[number]["id"];
/** One of METALS' ids. */
export type Metal = (typeof METALS)[number]["id"];
/** One of STONES' ids. */
export type Stone = (typeof STONES)[number]["id"];

/** What one slot holds: a piece in a metal and stone (preset id or RGB color). */
export type Worn = {
  piece: JewelryPiece;
  metal: string;
  stone: string;
};
/** Every slot's piece, or null when it's empty. A custom RGB `#rrggbb` stands in for a metal or stone id. */
export type Jewelry = Record<JewelrySlot, Worn | null>;

/** Every slot empty. */
export const NO_JEWELRY: Jewelry = {
  lobeL: null,
  lobeR: null,
  upperL: null,
  upperR: null,
  neck: null,
  chest: null,
  wristL: null,
  wristR: null,
  handL: null,
  handR: null,
  ankleL: null,
  ankleR: null,
  crown: null,
  hairBack: null,
  hairSide: null,
  forehead: null,
  septum: null,
};

/** The pieces a kind of slot takes, in code order. */
export function piecesFor(kind: JewelryKind): (typeof JEWELRY)[number][] {
  return JEWELRY.filter((p) => p.kind === kind);
}

/** One base-36 digit of the jewelry code. */
const digit = (i: number): string => i.toString(36);

/** Packs jewelry into its code (empty when nothing is worn). */
export function encodeJewelry(j: Jewelry): string {
  const custom: string[] = [];
  const parts = JEWELRY_SLOTS.map((slot, slotIdx) => {
    const worn = j[slot.id];
    if (!worn) return "00";
    const i = piecesFor(slot.kind).findIndex((p) => p.id === worn.piece);
    if (i < 0) return "00";
    const metalColor = isColor(worn.metal) ? worn.metal : "";
    const stoneColor = isColor(worn.stone) ? worn.stone : "";
    const metal = metalColor
      ? 0
      : Math.max(
          0,
          METALS.findIndex((m) => m.id === worn.metal),
        );
    const stone = stoneColor
      ? 0
      : Math.max(
          0,
          STONES.findIndex((s) => s.id === worn.stone),
        );
    if (metalColor || stoneColor)
      custom.push(`${digit(slotIdx)}${metalColor}:${stoneColor}`);
    return digit(i + 1) + digit(metal * STONES.length + stone);
  });
  while (parts.at(-1) === "00") parts.pop();
  const base = parts.join("");
  return custom.length ? `${base}|${custom.join(",")}` : base;
}

/**
 * The jewelry a code describes; null unless it is whole two-digit slots, no
 * more than there are slots, each a real piece and finish (an empty slot is
 * exactly "00"), with optional canonical custom RGB overrides after `|`.
 */
export function decodeJewelry(code: unknown): Jewelry | null {
  if (typeof code !== "string") return null;
  const segments = code.split("|");
  if (segments.length > 2) return null;
  const [base, extra] = segments;
  if (typeof base !== "string" || !/^[0-9a-z]*$/.test(base)) return null;
  if (base.length % 2 !== 0 || base.length > JEWELRY_SLOTS.length * 2)
    return null;
  const out: Jewelry = { ...NO_JEWELRY };
  const finishes = new Map<number, number>();
  for (const [i, slot] of JEWELRY_SLOTS.entries()) {
    if (i * 2 >= base.length) break;
    const p = parseInt(base.charAt(i * 2), 36);
    const finish = parseInt(base.charAt(i * 2 + 1), 36);
    if (p === 0) {
      if (finish !== 0) return null;
      continue;
    }
    const piece = piecesFor(slot.kind)[p - 1];
    const metal = METALS[Math.floor(finish / STONES.length)];
    const stone = STONES[finish % STONES.length];
    if (!piece || !metal || !stone) return null;
    out[slot.id] = { piece: piece.id, metal: metal.id, stone: stone.id };
    finishes.set(i, finish);
  }
  if (extra !== undefined) {
    if (!extra) return null;
    const seen = new Set<number>();
    for (const entry of extra.split(",")) {
      if (!/^[0-9a-z]/.test(entry)) return null;
      const slotIdx = parseInt(entry.charAt(0), 36);
      const slot = JEWELRY_SLOTS[slotIdx];
      const worn = slot ? out[slot.id] : null;
      const finish = finishes.get(slotIdx);
      if (!slot || !worn || finish === undefined || seen.has(slotIdx))
        return null;
      const colors = entry.slice(1).split(":");
      if (colors.length !== 2) return null;
      const [metalColor = "", stoneColor = ""] = colors;
      if (!metalColor && !stoneColor) return null;
      if (metalColor && !isColor(metalColor)) return null;
      if (stoneColor && !isColor(stoneColor)) return null;
      // canonical encoding: a custom color uses base index 0 on that axis
      if (metalColor && Math.floor(finish / STONES.length) !== 0) return null;
      if (stoneColor && finish % STONES.length !== 0) return null;
      seen.add(slotIdx);
      out[slot.id] = {
        ...worn,
        metal: metalColor || worn.metal,
        stone: stoneColor || worn.stone,
      };
    }
  }
  return out;
}

/** A look's jewelry, or none when it has no valid code. */
export function jewelryOf(look: { jewelry?: string | undefined }): Jewelry {
  return decodeJewelry(look.jewelry) ?? NO_JEWELRY;
}

/**
 * The jewelry with `worn` put in `slot` (null takes the slot's piece off);
 * unchanged when the piece is not one the slot takes.
 */
export function wearPiece(
  j: Jewelry,
  slot: JewelrySlot,
  worn: { piece: string; metal: string; stone: string } | null,
): Jewelry {
  if (!worn) return { ...j, [slot]: null };
  const kind = JEWELRY_SLOTS.find((s) => s.id === slot)?.kind;
  const piece = JEWELRY.find((p) => p.id === worn.piece && p.kind === kind);
  const metal = isColor(worn.metal)
    ? worn.metal
    : METALS.find((m) => m.id === worn.metal)?.id;
  const stone = isColor(worn.stone)
    ? worn.stone
    : STONES.find((s) => s.id === worn.stone)?.id;
  if (!piece || !metal || !stone) return j;
  return {
    ...j,
    [slot]: { piece: piece.id, metal, stone },
  };
}

/** The closet's jewelry groups: each kind of slot, paired left and right
 * where she has two. */
export const JEWELRY_GROUPS = [
  { id: "lobe", label: "Earlobes", slots: ["lobeL", "lobeR"] },
  { id: "upper", label: "Upper ears", slots: ["upperL", "upperR"] },
  { id: "collar", label: "Choker", slots: ["neck"] },
  { id: "necklace", label: "Necklace", slots: ["chest"] },
  { id: "wrist", label: "Wrists", slots: ["wristL", "wristR"] },
  { id: "hand", label: "Rings", slots: ["handL", "handR"] },
  { id: "ankle", label: "Ankles", slots: ["ankleL", "ankleR"] },
  { id: "crown", label: "Headband", slots: ["crown"] },
  { id: "hairBack", label: "Hair back", slots: ["hairBack"] },
  { id: "hairSide", label: "Hair sides", slots: ["hairSide"] },
  { id: "forehead", label: "Forehead", slots: ["forehead"] },
  { id: "septum", label: "Septum", slots: ["septum"] },
] as const satisfies readonly {
  id: JewelryKind;
  label: string;
  slots: readonly JewelrySlot[];
}[];

/** Which of a pair a pick goes to. */
export const JEWELRY_SIDES = [
  { id: "both", label: "Both" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
] as const;
/** One of JEWELRY_SIDES' ids. */
export type JewelrySide = (typeof JEWELRY_SIDES)[number]["id"];

/** The slots of a group a pick goes to (a single slot ignores the side). */
export function slotsFor(
  group: JewelryKind,
  side: JewelrySide,
): readonly JewelrySlot[] {
  const slots = JEWELRY_GROUPS.find((g) => g.id === group)?.slots ?? [];
  if (slots.length < 2 || side === "both") return slots;
  return slots.slice(side === "left" ? 0 : 1, side === "left" ? 1 : 2);
}

/** The jewelry with `worn` put in (or, with null, taken out of) every slot. */
export function wearIn(
  j: Jewelry,
  slots: readonly JewelrySlot[],
  worn: { piece: string; metal: string; stone: string } | null,
): Jewelry {
  return slots.reduce((acc, slot) => wearPiece(acc, slot, worn), j);
}

// The tables below are what strangers can wear, indexed by a roll: a few studs and hoops, a chain
// and a watch; null rolls leave the spot bare so most strangers wear little.
/** Ear pieces strangers may wear; a null roll leaves the lobes bare. */
const SEEDED_EARS: readonly (JewelryPiece | null)[] = [
  null,
  null,
  "stud",
  "huggie",
  "hoop-small",
  "hoop-medium",
];
const SEEDED_CHAINS: readonly (JewelryPiece | null)[] = [
  null,
  null,
  null,
  "box-chain",
  "solitaire",
  "heart",
];
const SEEDED_WATCHES: readonly (JewelryPiece | null)[] = [
  null,
  null,
  null,
  null,
  "watch-classic",
  "watch-sport",
  "watch-digital",
];

/**
 * A stranger's jewelry, varied by their seed: at most a pair of earrings, a
 * chain and a watch (four pieces, the doll's draw-call cap). Same seed, same
 * jewelry. Strangers wear any finish; only the player's wardrobe is gated.
 */
export function seededJewelry(seed: number): Jewelry {
  // the same integer hash seededMakeup uses, so small seeds spread evenly
  let t = (Math.floor(seed) + 0x9e3779b9) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const n = (t ^ (t >>> 14)) >>> 0;
  // silver, gold or rose gold; black steel stays a closet pick
  const metal = METALS[n % 3].id;
  const finish = (piece: JewelryPiece) => ({
    piece,
    metal,
    stone: JEWELRY.find((p) => p.id === piece)?.stone ? "diamond" : "none",
  });
  const ear = SEEDED_EARS[(n >>> 2) % SEEDED_EARS.length];
  const chain = SEEDED_CHAINS[(n >>> 5) % SEEDED_CHAINS.length];
  const watch = SEEDED_WATCHES[(n >>> 8) % SEEDED_WATCHES.length];
  let j = NO_JEWELRY;
  if (ear) j = wearIn(j, slotsFor("lobe", "both"), finish(ear));
  if (chain) j = wearPiece(j, "chest", finish(chain));
  if (watch) j = wearPiece(j, "wristL", finish(watch));
  return j;
}

/**
 * The jewelry with a new metal or stone on every worn piece among `slots`,
 * each keeping its own piece (so a pair can wear two different earrings in
 * one metal); empty slots stay empty and an unknown finish changes nothing.
 */
export function refinish(
  j: Jewelry,
  slots: readonly JewelrySlot[],
  change: { metal?: string; stone?: string },
): Jewelry {
  return slots.reduce((acc, slot) => {
    const worn = acc[slot];
    return worn ? wearPiece(acc, slot, { ...worn, ...change }) : acc;
  }, j);
}

/**
 * The first worn piece among `slots` that takes a stone, or null when none
 * does: the stone controls show only for it, and read their value from it.
 */
export function stoneWorn(
  j: Jewelry,
  slots: readonly JewelrySlot[],
): Worn | null {
  for (const slot of slots) {
    const worn = j[slot];
    if (worn && JEWELRY.find((p) => p.id === worn.piece)?.stone) return worn;
  }
  return null;
}
