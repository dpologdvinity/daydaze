// Apartment decorating: a starter catalog placed on a grid of 1 m cells.
// Pure data and rules; the room renders whatever these functions return.
// Layout frame: cell [column, row] is a 1 m square, column along +x (east) and
// row along +z (south); row 0 is the back (north) wall and the grid's corner is
// HOME_ORIGIN (seats.ts). Saved homes store ids, cells, rotations and variant
// indexes, so existing entries must never be renumbered or reordered.

import {
  ARTWORKS,
  type ArtGroup,
  type ArtworkId,
} from "../venues/outdoors/artworks.ts";
import { isOneOf, typedKeys } from "../core/typed.ts";

/** The floor grid: 8 columns (x) by 6 rows (z) of 1 m cells. */
export const HOME_GRID = { columns: 8, rows: 6 } as const;

/** Back-wall columns the window (and its curtains) covers: nothing hangs there. */
export const WINDOW_COLUMNS: readonly number[] = [1, 2, 3];

/** Quarter turns of a placed piece; 0 faces +z (south), 1 faces +x (east), see FACINGS in seats.ts. */
export type Rotation = 0 | 1 | 2 | 3;

/** The quarter turn after each rotation. */
const NEXT_ROTATION: Record<Rotation, Rotation> = { 0: 1, 1: 2, 2: 3, 3: 0 };

/** The tabs the decorating panel lists furniture under. */
export const FURNITURE_GROUPS = [
  "Living",
  "Bed and desk",
  "Kitchen",
  "Bath",
  "Plants and decor",
  "Wall",
] as const;
/** One of FURNITURE_GROUPS. */
export type FurnitureGroup = (typeof FURNITURE_GROUPS)[number];

/** Looks a fabric or wood piece can wear (variant 0 keeps the model's own). */
export const TINT_NAMES = ["Natural", "Pink velvet", "Cream", "Teal"] as const;
/** Looks of the neon sign. */
const NEON_NAMES = ["Pink", "Teal", "Amber", "Violet"] as const;
// Prints: the first six looks are drawn in code (the shared poster atlas); the
// rest are paintings (src/game/venues/outdoors/artworks.ts). Saved homes store
// the look's index (drawn ones first, then PRINT_ARTWORKS in order), so new
// paintings only ever go on the end of PRINT_ARTWORKS.
const DRAWN_PRINTS = ["Sunset", "Palm", "Heart", "Stars", "Moon", "Wave"];
const PRINT_ARTWORKS = [
  "sap-cafe",
  "sap-sunflowers",
  "sap-umbrella",
  "sap-pride",
  "sap-polaroids",
  "sap-ferris-wheel",
  "ph-rice-terraces",
  "ph-pahiyas",
  "ph-mango-orchard",
  "dd-boardwalk",
  "dd-mermaid-cove",
  "dd-skyline",
  "dd-night-market",
  "sap-slow-dance",
  "sap-rainy-window",
  "sap-bonfire",
  "sap-mermaids",
  "sap-stained-glass",
  "ph-parol-night",
  "ph-sinulog",
  "ph-lola-kitchen",
  "ph-jeepney-dusk",
  "sap-arcade",
  "sap-boardwalk",
  "sap-bookshop",
  "sap-diner",
  "sap-flash-game",
  "sap-ice-rink",
  "sap-karaoke",
  "sap-marina",
  "sap-nouveau",
  "sap-picnic",
  "sap-pop-art",
  "sap-roller-rink",
  "sap-wedding",
  "ph-carabao",
  "ph-fiesta-street",
  "ph-manila-bay",
  "ph-nipa-sea",
  "ph-noche-buena",
  "dd-carnival",
  "dd-pulse",
  "dd-roller",
  "dd-travel",
  "sap-moving-in",
  "sap-kitchen-dance",
  "sap-rooftop-stars",
  "sap-prom",
  "sap-lighthouse",
  "sap-debut",
  "ph-chocolate-hills",
  "ph-vigan",
  "ph-island-sunset",
  "ph-mayon",
  "ph-pabitin",
  "ph-tinikling",
  "dd-fiesta",
  "dd-halo-halo-haus",
  "dd-boodle-night",
  "dd-speedway",
  "sap-jazz-duet",
  "sap-night-market",
  "sap-ballet",
  "sap-bus-stop",
  "ph-intramuros",
  "ph-sari-sari",
  "ph-fishing-village",
  "ph-jeepney-ride",
  "sap-aquarium",
  "sap-mistletoe",
  "sap-art-class",
  "sap-water-park",
  "sap-autumn-bench",
  "sap-santacruzan",
  "sap-mango-picnic",
  "ph-merienda",
  "dd-mango-season",
  "sap-pier-fireworks",
] as const satisfies readonly ArtworkId[];
const PRINT_NAMES: readonly string[] = [
  ...DRAWN_PRINTS,
  ...PRINT_ARTWORKS.map((id) => ARTWORKS[id].title),
];

/** The looks the decorating panel lists together: `label` is null for the ones
 * shown plainly (a piece's own looks, a print's six drawn ones). */
export type LookGroup = { label: string | null; indexes: readonly number[] };

const GROUP_LABELS: Record<ArtGroup, string> = {
  sapphic: "Sapphic",
  filipino: "Filipino",
  daydaze: "Daydaze",
};

/** `id`'s looks as the panel groups them; the indexes are the saved variant
 * indexes, unchanged. Prints list their painting looks by kind of painting. */
export function lookGroups(id: FurnitureId): LookGroup[] {
  const count = FURNITURE_CATALOG[id].variants.length;
  const all = Array.from({ length: count }, (_, i) => i);
  if (FURNITURE_CATALOG[id].variants !== PRINT_NAMES)
    return [{ label: null, indexes: all }];
  const groups: LookGroup[] = [
    { label: null, indexes: all.slice(0, DRAWN_PRINTS.length) },
  ];
  for (const group of typedKeys(GROUP_LABELS)) {
    const indexes = all.filter((i) => {
      const art = printArtwork(i);
      return art !== null && ARTWORKS[art].group === group;
    });
    if (indexes.length > 0)
      groups.push({ label: GROUP_LABELS[group], indexes });
  }
  return groups;
}

/** The painting a print's look shows, or null for the six drawn looks and any
 * index out of range. */
export function printArtwork(variant: number): ArtworkId | null {
  return PRINT_ARTWORKS[variant - DRAWN_PRINTS.length] ?? null;
}

/**
 * One catalog entry: `width` x `depth` is the footprint in 1 m cells at
 * rotation 0 and `height` the tallest it may stand, in meters (the model is
 * scaled to fit all three; for wall pieces it is where the piece hangs, its
 * center).
 */
export type FurniturePiece = {
  name: string;
  width: number;
  depth: number;
  height: number;
  group: FurnitureGroup;
  /** Hangs on the back wall (cell [column, 0]) instead of standing on the floor. */
  wall: boolean;
  /** The names of the looks the player can pick; the first is the default. */
  variants: readonly string[];
};

/** Builds a catalog entry; wall pieces pass `wall` true after their `variants`. */
const piece = (
  name: string,
  width: number,
  depth: number,
  height: number,
  group: FurnitureGroup,
  variants: readonly string[] = ["Original"],
  wall = false,
): FurniturePiece => ({ name, width, depth, height, group, wall, variants });

// helpers for the entries below
const tinted = TINT_NAMES;

/**
 * The look the decorating panel offers first when placing a piece: fabric and
 * wood pieces (the tinted ones) start as pink velvet (variant 1), all others as
 * variant 0. `placeFurniture` itself takes whichever variant it is given.
 */
export function defaultVariant(id: FurnitureId): number {
  return FURNITURE_CATALOG[id].variants === TINT_NAMES ? 1 : 0;
}

// One entry per piece: its footprint in 1 m cells, the tallest it may stand
// (meters; the model is scaled to fit all three) and the panel group. The
// model is public/models/home/<id>.glb (Quaternius, CC0; see docs/assets.md).
// The first eight ids are the original catalog: saved homes keep working.
/** Every piece of furniture the apartment can hold, by id. */
export const FURNITURE_CATALOG = {
  sofa: piece("Velvet sofa", 3, 1, 1.0, "Living", tinted),
  bed: piece("Sunny bed", 2, 3, 1.0, "Bed and desk", tinted),
  table: piece("Round table", 2, 2, 0.8, "Living", tinted),
  lamp: piece("Floor lamp", 1, 1, 1.7, "Plants and decor"),
  rug: piece("Scalloped rug", 3, 2, 0.15, "Living", tinted),
  plant: piece("Monstera", 1, 1, 1.0, "Plants and decor"),
  bookshelf: piece("Record shelf", 2, 1, 1.5, "Living", tinted),
  tv: piece("Retro TV", 2, 1, 0.7, "Living"),
  "sofa-small": piece("Loveseat", 2, 1, 0.9, "Living", tinted),
  "sofa-corner": piece("Corner sofa", 3, 3, 1.0, "Living", tinted),
  armchair: piece("Armchair", 1, 1, 0.9, "Living", tinted),
  "aquarium-tank": piece("Freshwater aquarium", 2, 1, 1.25, "Plants and decor"),
  "restored-natural-table": piece(
    "Restored antique · natural",
    1,
    1,
    0.75,
    "Living",
  ),
  "restored-walnut-table": piece(
    "Restored antique · walnut",
    1,
    1,
    0.75,
    "Living",
  ),
  "restored-natural-cabinet": piece(
    "Vintage cabinet · natural",
    2,
    1,
    1.5,
    "Living",
  ),
  "restored-walnut-cabinet": piece(
    "Vintage cabinet · walnut",
    2,
    1,
    1.5,
    "Living",
  ),
  "coffee-table": piece("Coffee table", 1, 2, 0.45, "Living"),
  "tv-flat": piece("Flat-screen TV", 2, 1, 1.0, "Living"),
  fireplace: piece("Fireplace", 3, 1, 2.2, "Living"),
  "rug-round": piece("Round rug", 2, 2, 0.1, "Living", tinted),
  drawer: piece("Sideboard", 3, 1, 1.0, "Living", tinted),
  "bed-single": piece("Single bed", 1, 2, 0.8, "Bed and desk", tinted),
  nightstand: piece("Nightstand", 1, 1, 0.6, "Bed and desk", tinted),
  desk: piece("Desk", 2, 1, 0.85, "Bed and desk", tinted),
  "office-chair": piece("Office chair", 1, 1, 1.0, "Bed and desk", tinted),
  stool: piece("Stool", 1, 1, 0.7, "Bed and desk", tinted),
  closet: piece("Closet", 1, 1, 1.9, "Bed and desk", tinted),
  "table-small": piece("Side table", 1, 1, 0.7, "Living", tinted),
  fridge: piece("Fridge", 1, 1, 1.9, "Kitchen"),
  oven: piece("Oven", 1, 1, 0.95, "Kitchen"),
  "kitchen-sink": piece("Kitchen sink", 1, 1, 0.95, "Kitchen"),
  "kitchen-cabinet": piece("Kitchen counter", 1, 1, 0.95, "Kitchen"),
  bathtub: piece("Bathtub", 1, 2, 0.65, "Bath"),
  shower: piece("Shower", 1, 1, 2.0, "Bath"),
  toilet: piece("Toilet", 1, 1, 0.8, "Bath"),
  sink: piece("Bathroom sink", 1, 1, 0.9, "Bath"),
  washer: piece("Washing machine", 1, 1, 0.9, "Bath"),
  mirror: piece("Standing mirror", 1, 1, 1.4, "Bath"),
  "plant-tall": piece("Fern", 1, 1, 1.4, "Plants and decor"),
  vase: piece("Vase", 1, 1, 0.45, "Plants and decor"),
  "lamp-desk": piece("Desk lamp", 1, 1, 0.5, "Plants and decor"),
  trash: piece("Trash can", 1, 1, 0.5, "Plants and decor"),
  // wall pieces: `height` is where the piece hangs (its center), meters
  "wall-mirror": piece("Wall mirror", 1, 1, 1.4, "Wall", ["Original"], true),
  "wall-shelf": piece("Wall shelf", 2, 1, 1.5, "Wall", ["Original"], true),
  "wall-art": piece("Framed print", 1, 1, 1.7, "Wall", PRINT_NAMES, true),
  "wall-art-wide": piece("Large print", 2, 1, 1.7, "Wall", PRINT_NAMES, true),
  "wall-lights": piece(
    "String lights",
    3,
    1,
    2.6,
    "Wall",
    ["Warm", "Pink", "Teal"],
    true,
  ),
  "wall-neon": piece("Neon sign", 2, 1, 2.1, "Wall", NEON_NAMES, true),
} as const satisfies Record<string, FurniturePiece>;

/** The id of a catalog piece. */
export type FurnitureId = keyof typeof FURNITURE_CATALOG;

/** A placed piece. */
export type Furniture = {
  id: FurnitureId;
  /** [column, row] of its north-west corner cell (wall pieces: [column, 0]). */
  cell: readonly [number, number];
  rotation: Rotation;
  /** Index into the piece's `variants`; absent means 0, the first. Saved only when above 0. */
  variant?: number;
};

/** Every catalog id, in catalog order. */
export const FURNITURE_IDS = typedKeys(FURNITURE_CATALOG);

/** Type guard for an id from a save. */
function isFurnitureId(value: unknown): value is FurnitureId {
  return isOneOf(FURNITURE_IDS, value);
}

/**
 * A piece's footprint in cells at `rotation`: width and depth swap on the odd
 * quarter turns. `w` runs along x, `d` along z.
 */
export function footprint(id: FurnitureId, rotation: Rotation) {
  const { width, depth } = FURNITURE_CATALOG[id];
  return rotation % 2 === 0 ? { w: width, d: depth } : { w: depth, d: width };
}

/** Whether a placed piece hangs on the back wall. */
const isWall = (item: Furniture) => FURNITURE_CATALOG[item.id].wall;

/**
 * Whether `piece` can sit in the layout, ignoring the item at index `skip`
 * (-1 for none): inside the grid, not overlapping another floor piece. Floor
 * pieces share the grid; wall pieces share the back wall's columns (row 0,
 * rotation 0, off the window columns) and never touch the floor, so the two
 * kinds do not collide.
 */
function fits(items: readonly Furniture[], skip: number, piece: Furniture) {
  const [c, r] = piece.cell;
  if (isWall(piece)) {
    const w = FURNITURE_CATALOG[piece.id].width;
    if (r !== 0 || piece.rotation !== 0 || c < 0 || c + w > HOME_GRID.columns) {
      return false;
    }
    for (let k = c; k < c + w; k++)
      if (WINDOW_COLUMNS.includes(k)) return false;
    return items.every((other, index) => {
      if (index === skip || !isWall(other)) return true;
      const ow = FURNITURE_CATALOG[other.id].width;
      return c + w <= other.cell[0] || other.cell[0] + ow <= c;
    });
  }
  const size = footprint(piece.id, piece.rotation);
  if (c < 0 || r < 0 || c + size.w > HOME_GRID.columns) return false;
  if (r + size.d > HOME_GRID.rows) return false;
  return items.every((other, index) => {
    if (index === skip || isWall(other)) return true;
    const o = footprint(other.id, other.rotation);
    const [oc, or] = other.cell;
    return (
      c + size.w <= oc || oc + o.w <= c || r + size.d <= or || or + o.d <= r
    );
  });
}

/**
 * The layout with a new piece added, or null if it does not fit, the variant is
 * out of range, or it is a second aquarium (one per home). Returns a new array.
 */
export function placeFurniture(
  items: readonly Furniture[],
  id: FurnitureId,
  cell: readonly [number, number],
  rotation: Rotation,
  variant = 0,
): Furniture[] | null {
  if (id === "aquarium-tank" && items.some((item) => item.id === id))
    return null;
  const piece: Furniture =
    variant > 0 ? { id, cell, rotation, variant } : { id, cell, rotation };
  if (variant >= FURNITURE_CATALOG[id].variants.length) return null;
  return fits(items, -1, piece) ? [...items, piece] : null;
}

/** Index of the floor piece covering a grid cell, or -1 for an empty cell. */
export function pieceAt(
  items: readonly Furniture[],
  column: number,
  row: number,
): number {
  return items.findIndex((item) => {
    if (isWall(item)) return false;
    const size = footprint(item.id, item.rotation);
    const [c, r] = item.cell;
    return column >= c && column < c + size.w && row >= r && row < r + size.d;
  });
}

/** Index of the wall piece covering a back-wall column, or -1. */
export function wallPieceAt(
  items: readonly Furniture[],
  column: number,
): number {
  return items.findIndex(
    (item) =>
      isWall(item) &&
      column >= item.cell[0] &&
      column < item.cell[0] + FURNITURE_CATALOG[item.id].width,
  );
}

/** Swaps in `next` at `index` if it fits there, else null (also for a bad index). */
function replaceAt(
  items: readonly Furniture[],
  index: number,
  next: Furniture,
): Furniture[] | null {
  if (index < 0 || index >= items.length) return null;
  if (!fits(items, index, next)) return null;
  return items.map((item, i) => (i === index ? next : item));
}

/** Moves a piece's corner to `cell`; null if it does not fit or `index` is bad. */
export function moveFurniture(
  items: readonly Furniture[],
  index: number,
  cell: readonly [number, number],
): Furniture[] | null {
  const current = items[index];
  if (!current) return null;
  return replaceAt(items, index, { ...current, cell });
}

/** Turns a floor piece a quarter turn; null for wall pieces or if it no longer fits. */
export function rotateFurniture(
  items: readonly Furniture[],
  index: number,
): Furniture[] | null {
  const current = items[index];
  if (!current || isWall(current)) return null;
  const rotation = NEXT_ROTATION[current.rotation];
  return replaceAt(items, index, { ...current, rotation });
}

/** Gives a placed piece another of its looks. */
export function setVariant(
  items: readonly Furniture[],
  index: number,
  variant: number,
): Furniture[] | null {
  const current = items[index];
  if (!current) return null;
  if (!Number.isInteger(variant)) return null;
  if (variant < 0 || variant >= FURNITURE_CATALOG[current.id].variants.length) {
    return null;
  }
  const { variant: _old, ...rest } = current;
  return replaceAt(items, index, variant > 0 ? { ...rest, variant } : rest);
}

/** The layout without the piece at `index`; null for a bad index. */
export function removeFurniture(
  items: readonly Furniture[],
  index: number,
): Furniture[] | null {
  if (index < 0 || index >= items.length) return null;
  return items.filter((_, i) => i !== index);
}

/**
 * Saved furniture is untrusted: keep only well-formed pieces that fit the grid
 * and do not overlap an earlier piece (later ones are dropped), with at most
 * one aquarium. A variant out of range falls back to the piece's first look.
 */
export function validateFurniture(value: unknown): Furniture[] {
  if (!Array.isArray(value)) return [];
  const kept: Furniture[] = [];
  const entries: unknown[] = value;
  for (const entry of entries) {
    if (typeof entry !== "object" || entry === null) continue;
    const f = new Map<string, unknown>(Object.entries(entry));
    const id = f.get("id");
    const cell = f.get("cell");
    const rotation = f.get("rotation");
    const variant = f.get("variant");
    if (!isFurnitureId(id)) continue;
    if (id === "aquarium-tank" && kept.some((item) => item.id === id)) continue;
    if (!Array.isArray(cell) || cell.length !== 2) continue;
    const c: unknown = cell[0];
    const r: unknown = cell[1];
    if (typeof c !== "number" || !Number.isInteger(c)) continue;
    if (typeof r !== "number" || !Number.isInteger(r)) continue;
    if (rotation !== 0 && rotation !== 1 && rotation !== 2 && rotation !== 3) {
      continue;
    }
    const known =
      typeof variant === "number" &&
      Number.isInteger(variant) &&
      variant > 0 &&
      variant < FURNITURE_CATALOG[id].variants.length;
    const piece: Furniture = known
      ? { id, cell: [c, r], rotation, variant }
      : { id, cell: [c, r], rotation };
    if (fits(kept, -1, piece)) kept.push(piece);
  }
  return kept;
}
