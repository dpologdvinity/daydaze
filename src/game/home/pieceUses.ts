// The use table of apartment furniture and who may use it: which pieces do
// something when tapped, a piece's identity in a home, and the rules the server
// checks on a guest's `use` message. Pure and light (no rooms, no seats), so
// the Worker can import it. What happens on a tap is in uses.ts.

import type { Furniture, FurnitureId } from "./decor.ts";
import type { HomeSave } from "./home.ts";

/** What using a piece does: flip a light or screen, take a snack, cook, wash up. */
export type UseKind = "switch" | "snack" | "meal" | "wash";

/** The use a piece has when tapped. */
export type PieceUse = { kind: UseKind };

/** Shared by every light or screen. */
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

/** A piece's identity in a home: its kind and cell. Used to remember which
 * pieces are switched off, so it survives other pieces being added or removed. */
export function pieceKey(item: Furniture): string {
  return `${item.id}@${item.cell[0]},${item.cell[1]}`;
}

/**
 * The pieces switched off after flipping `key`: off becomes on and the other
 * way round. Everything starts on. Returns a new array.
 */
export function toggled(off: readonly string[], key: string): string[] {
  return off.includes(key) ? off.filter((k) => k !== key) : [...off, key];
}

/**
 * Whether someone may use things in this home: its owner always, a guest only
 * when the owner's setting (`home.guests`) is "use".
 */
export function mayUse(home: HomeSave, isOwner: boolean): boolean {
  return isOwner || home.guests === "use";
}

/** Whether `key` names a light or screen in the layout, the only pieces
 * whose state is shared (the fridge, oven and sinks are personal). */
export function switchable(
  furniture: readonly Furniture[],
  key: string,
): boolean {
  return furniture.some(
    (f) => pieceKey(f) === key && PIECE_USES[f.id]?.kind === "switch",
  );
}

/** The switched-off keys that still name a switchable piece in the layout:
 * a piece that was removed or moved is back to its default. */
export function pruneOff(
  off: readonly string[],
  furniture: readonly Furniture[],
): string[] {
  return off.filter((key) => switchable(furniture, key));
}
