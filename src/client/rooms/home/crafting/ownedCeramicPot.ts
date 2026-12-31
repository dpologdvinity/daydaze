// The Clay Day shelf's pot choice, kept out of `CraftDisplay.tsx` so it is
// testable without loading React or three.js.
import type { CraftSave } from "../../../../game/hobbies/crafting.ts";
import type { FiredPot } from "../../../../game/minigames/pottery.ts";

/** The glazed pot of the first ceramic record the player still owns, so an
 * unowned collector record never hides an owned clay planter. */
export function ownedCeramicPot(
  records: CraftSave["records"] | undefined,
): FiredPot | undefined {
  for (const id of ["collector-ceramic", "clay-planter"] as const) {
    const r = records?.[id];
    if (r?.owned) return r.pot;
  }
  return undefined;
}
