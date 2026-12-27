// What apartment furniture does when you use it: the use table (switches, the
// fridge, the oven, the sinks), the spots you walk up to, free snacks and
// meals, and which pieces are switched off. Pure; the room draws the glow and
// plays the clips. Carrying small pieces is in carry.ts.

import type { MenuItem } from "../food/venues.ts";
import { ROOMS } from "../core/rooms.ts";
import { centerOf, FACINGS, HOME_ORIGIN } from "../world/seats.ts";
import { pointInPolygon, type Vec2 } from "../world/walk.ts";
import {
  FURNITURE_CATALOG,
  footprint,
  type Furniture,
  type FurnitureId,
} from "./decor.ts";

import { PIECE_USES, pieceKey, type UseKind } from "./pieceUses.ts";

// the use table and piece keys live in pieceUses.ts (light enough for the
// server); re-exported here for the apartment's client code
export { PIECE_USES, pieceKey, toggled } from "./pieceUses.ts";
export type { UseKind } from "./pieceUses.ts";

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

/** Where a tapped use stands: still `walking` to its `goal` (the walker's
 * clamped target at the tap), `arrived` (run it), or `cancelled` because the
 * walk was ended or redirected. The walker clears `target` on arrival and also
 * on a key press or an edge, so arrival means it cleared the target standing
 * on the goal itself; ending anywhere else, even a step away, drops the use. */
export function walkProgress(
  goal: Vec2,
  pos: Vec2,
  target: Vec2 | null,
): "walking" | "arrived" | "cancelled" {
  if (target)
    return Math.hypot(target[0] - goal[0], target[1] - goal[1]) > 0.05
      ? "cancelled"
      : "walking";
  return Math.hypot(pos[0] - goal[0], pos[1] - goal[1]) < 1e-3
    ? "arrived"
    : "cancelled";
}

export type WallItem = { item: Furniture; lit: boolean; key: string };

export type FloorGroup = {
  key: string;
  id: FurnitureId;
  tint: number;
  litScreen: boolean;
  items: Furniture[];
};

/** Splits placed furniture into wall pieces and instancing groups for the
 * floor, batching repeats that share a model, tint and (for TVs) lit screen. */
export function groupApartmentFurniture(
  furniture: readonly Furniture[],
  off: readonly string[],
): { wall: WallItem[]; floorGroups: FloorGroup[] } {
  const offSet = new Set(off);
  const wall: WallItem[] = [];
  const floorGroups: FloorGroup[] = [];
  const byKey = new Map<string, FloorGroup>();
  for (const item of furniture) {
    const key = pieceKey(item);
    const lit = !offSet.has(key);
    if (FURNITURE_CATALOG[item.id].wall) {
      wall.push({ item, lit, key });
      continue;
    }
    const tint = item.variant ?? 0;
    const litScreen = lit && (item.id === "tv" || item.id === "tv-flat");
    const groupKey = `${item.id}:${tint}:${litScreen ? 1 : 0}`;
    let group = byKey.get(groupKey);
    if (!group) {
      group = { key: groupKey, id: item.id, tint, litScreen, items: [] };
      byKey.set(groupKey, group);
      floorGroups.push(group);
    }
    group.items.push(item);
  }
  return { wall, floorGroups };
}
