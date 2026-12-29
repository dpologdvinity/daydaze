// Palette and counter staff definitions for shared food venue rooms.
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
