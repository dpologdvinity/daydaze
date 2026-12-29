// The counter-staff type shared by the food venue rooms: `RealFoodRoom`
// (./real/RealFoodRoom.tsx) takes one `CounterStaff` per room. Despite the
// file name there is no palette here. Part of the shops rooms (see ../README.md).
import type { DialogueRole } from "../../../../game/dialogue/types.ts";
import type { Look } from "../../../../game/avatar/look.ts";

/**
 * One counter worker: display name, dialogue role for tap-to-talk lines, the
 * avatar look, and a seed that varies idle animation per person.
 */
export type CounterStaff = {
  name: string;
  role: DialogueRole;
  look: Look;
  seed: number;
};
