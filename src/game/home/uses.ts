// What apartment furniture does when you use it: the use table (switches, the
// fridge, the oven, the sinks), the spots you walk up to, free snacks and
// meals, and which pieces are switched off. Pure; the room draws the glow and
// plays the clips. Carrying pieces around is not built yet.

import type { MenuItem } from "../food/venues.ts";
import { ROOMS } from "../rooms.ts";
import { centerOf, FACINGS, HOME_ORIGIN } from "../seats.ts";
import { pointInPolygon, type Vec2 } from "../walk.ts";
import {
  FURNITURE_CATALOG,
  footprint,
  type Furniture,
  type FurnitureId,
} from "./decor.ts";

/** What using a piece does: flip a light or screen, take a snack, cook, wash up. */
export type UseKind = "switch" | "snack" | "meal" | "wash";

export type PieceUse = { kind: UseKind };

const SWITCH: PieceUse = { kind: "switch" };

/** The pieces that do something when tapped, by catalog id. */
export const PIECE_USES: Partial<Record<FurnitureId, PieceUse>> = {
  lamp: SWITCH,
  "lamp-desk": SWITCH,
  tv: SWITCH,
  "tv-flat": SWITCH,
  fireplace: SWITCH,
  "wall-neon": SWITCH,
  "wall-lights": SWITCH,
  fridge: { kind: "snack" },
  oven: { kind: "meal" },
  sink: { kind: "wash" },
  "kitchen-sink": { kind: "wash" },
};

/** A placed piece's use: where it is tapped and where she stands to use it. */
export type HomeUse = {
  /** `home-use-<index>`, unique in a home (the hit box's name in tests). */
  id: string;
  /** The piece's place in the home's furniture list. */
  index: number;
  piece: FurnitureId;
  /** The piece's `pieceKey`: finds it again if the layout changes while she walks. */
  key: string;
  kind: UseKind;
  /** The middle of the piece on the floor plan. */
  at: Vec2;
  /** How high the middle of its tap target is: half a floor piece's height,
   * the mounting height of a wall piece. */
  y: number;
  /** Where the hit box is sized to: width, depth and height in meters. */
  size: { w: number; d: number; h: number };
  /** Where she walks to before using it. */
  approach: Vec2;
};

/** How far in front of a piece she stands, past its edge. */
const STAND_OFF = 0.7;
/** The back wall's face, where wall pieces hang, and how far from it she stands. */
const WALL_Z = -2.9;
const WALL_STAND = 1.3;
/** She keeps this far from another piece's edge. */
const MARGIN = 0.25;

/** The floor spot to stand at to use a floor piece: in front if it is open
 * floor clear of every other piece, else the nearest open side. */
function standingSpot(
  furniture: readonly Furniture[],
  index: number,
  item: Furniture,
): Vec2 {
  const [cx, cz] = centerOf(item);
  const size = footprint(item.id, item.rotation);
  const front = FACINGS[item.rotation];
  const sides: readonly Vec2[] = [
    front,
    [-front[1], front[0]],
    [front[1], -front[0]],
    [-front[0], -front[1]],
  ];
  const spots = sides.map((d): Vec2 => [
    cx +
      (d[0] * (Math.abs(d[0]) * size.w + Math.abs(d[1]) * size.d)) / 2 +
      d[0] * STAND_OFF,
    cz +
      (d[1] * (Math.abs(d[0]) * size.w + Math.abs(d[1]) * size.d)) / 2 +
      d[1] * STAND_OFF,
  ]);
  const clear = (p: Vec2): boolean =>
    pointInPolygon(ROOMS.apartment.walkable, p) &&
    furniture.every((other, n) => {
      if (n === index || FURNITURE_CATALOG[other.id].wall) return true;
      const [ox, oz] = centerOf(other);
      const o = footprint(other.id, other.rotation);
      return (
        Math.abs(p[0] - ox) >= o.w / 2 + MARGIN ||
        Math.abs(p[1] - oz) >= o.d / 2 + MARGIN
      );
    });
  // every side is walled in: the front, and the walker finds what it can
  return spots.find(clear) ?? spots[0] ?? [cx, cz];
}

/** The use spots of every placed piece that has a use. */
export function homeUses(furniture: readonly Furniture[]): HomeUse[] {
  const out: HomeUse[] = [];
  furniture.forEach((item, index) => {
    const use = PIECE_USES[item.id];
    if (!use) return;
    const piece = FURNITURE_CATALOG[item.id];
    const base = {
      id: `home-use-${index}`,
      index,
      piece: item.id,
      key: pieceKey(item),
      kind: use.kind,
    };
    if (piece.wall) {
      const x = HOME_ORIGIN[0] + item.cell[0] + piece.width / 2;
      out.push({
        ...base,
        at: [x, WALL_Z],
        y: piece.height,
        size: { w: piece.width, d: 0.2, h: 0.8 },
        approach: [x, WALL_Z + WALL_STAND],
      });
      return;
    }
    const size = footprint(item.id, item.rotation);
    out.push({
      ...base,
      at: centerOf(item),
      y: piece.height / 2,
      size: { w: size.w, d: size.d, h: piece.height },
      approach: standingSpot(furniture, index, item),
    });
  });
  return out;
}

const free = (id: string, name: string, kind: MenuItem["kind"]): MenuItem => ({
  id: `home/${id}`,
  name,
  price: 0,
  kind,
});

/** What the fridge hands out, in turn: cold drinks and cold bites, no alcohol. */
export const SNACKS: readonly MenuItem[] = [
  free("calamansi", "Cold calamansi juice", "drink"),
  free("pandesal-cheese", "Pandesal with cheese", "food"),
  free("iced-tea", "Iced tea", "drink"),
  free("fruit-cup", "A cup of mango and melon", "food"),
  free("lemonade", "Pink lemonade", "drink"),
  free("leftover-noodles", "Leftover pancit", "food"),
  free("ginger-soda", "Ginger soda", "drink"),
  free("yogurt", "Berry yogurt", "food"),
];

/** What the oven cooks, in turn. */
export const MEALS: readonly MenuItem[] = [
  free("garlic-rice", "Garlic fried rice", "food"),
  free("grilled-cheese", "Grilled cheese", "food"),
  free("tomato-soup", "Tomato soup", "food"),
  free("egg-toast", "Egg on toast", "food"),
  free("baked-ziti", "Baked ziti", "food"),
];

/** The `n`th item of a list, counting around from the start (also for
 * negative counts). */
export function pickFrom<T>(list: readonly T[], n: number): T {
  const item = list[((n % list.length) + list.length) % list.length];
  if (item === undefined) throw new Error("pickFrom needs a non-empty list");
  return item;
}

/** A line for the toast after washing up, in turn. */
export const WASH_LINES: readonly string[] = [
  "You wash your hands.",
  "Splash, splash. Fresh and clean.",
  "Warm water, and the soap smells like lemons.",
  "You rinse a mug and set it to dry.",
  "Hands washed, sleeves pushed up.",
  "You wipe the counter while you're at it.",
];

/** A piece's identity in a home: its kind and cell. Used to remember which
 * pieces are switched off, so it survives other pieces being added or removed. */
export function pieceKey(item: Furniture): string {
  return `${item.id}@${item.cell[0]},${item.cell[1]}`;
}

/** The pieces switched off after flipping `key`: off becomes on and the other
 * way round. Everything starts on. */
export function toggled(off: readonly string[], key: string): string[] {
  return off.includes(key) ? off.filter((k) => k !== key) : [...off, key];
}

/** She counts as arrived within this many meters of a use's spot. */
export const ARRIVE = 0.25;

/** Where a tapped use stands: still `walking` to the spot, `arrived` (run it),
 * or `cancelled` because the walk was ended or redirected. `target` is the
 * walker's goal, null once the walk ends: on arrival, or early when a key
 * press or an edge stops her, which must drop the use instead of leaving it
 * to fire during later movement. */
export function walkProgress(
  use: { approach: Vec2 },
  pos: Vec2,
  target: Vec2 | null,
): "walking" | "arrived" | "cancelled" {
  if (
    target &&
    Math.hypot(target[0] - use.approach[0], target[1] - use.approach[1]) > 0.05
  )
    return "cancelled";
  if (Math.hypot(pos[0] - use.approach[0], pos[1] - use.approach[1]) <= ARRIVE)
    return "arrived";
  return target ? "walking" : "cancelled";
}
