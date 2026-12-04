// The apartment save: the lock and the placed furniture. Doors start locked.
import {
  FURNITURE_CATALOG,
  validateFurniture,
  type Furniture,
  type FurnitureId,
} from "./decor.ts";
import { pieceKey } from "./pieceUses.ts";
import { isRecord } from "../typed.ts";

// The apartment save. Doors start locked; the owner opens them to invite
// friends once multiplayer lands.
export type HomeSave = {
  locked: boolean;
  /** What friends who visit may do: `look` only, or also `use` the lights,
   * screens and seats. They never move furniture either way. */
  guests: "look" | "use";
  furniture: Furniture[];
};

export const DEFAULT_HOME: HomeSave = {
  locked: true,
  guests: "use",
  furniture: [],
};

export function toggleLock(home: HomeSave): HomeSave {
  return { ...home, locked: !home.locked };
}

/** Flips what guests may do between looking only and using things. */
export function toggleGuests(home: HomeSave): HomeSave {
  return { ...home, guests: home.guests === "use" ? "look" : "use" };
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

// Saves from before the apartment have no home field; anything malformed
// falls back to the defaults.
export function validateHome(value: unknown): HomeSave {
  if (!isRecord(value)) {
    return { ...DEFAULT_HOME, furniture: [] };
  }
  const { locked, guests, furniture } = value;
  return {
    locked: typeof locked === "boolean" ? locked : DEFAULT_HOME.locked,
    guests:
      guests === "look" || guests === "use" ? guests : DEFAULT_HOME.guests,
    furniture: validateFurniture(furniture),
  };
}
