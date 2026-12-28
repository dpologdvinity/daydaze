// Palette and counter staff definitions for shared food venue rooms.
import type { DialogueRole } from "../../../../game/dialogue/types.ts";
import type { Look } from "../../../../game/avatar/look.ts";

export type CounterStaff = {
  name: string;
  role: DialogueRole;
  look: Look;
  seed: number;
};
