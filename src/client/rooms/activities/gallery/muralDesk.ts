// Gallery mural bridge: the private saved portfolio follows the local save,
// while the panel owns its temporary draft. Only App applies edits to saves.
import {
  selectMural,
  writeMuralSlot,
  type MuralMark,
  type MuralPortfolio,
  type MuralSlotId,
  type MuralVersion,
} from "../../../../game/hobbies/murals.ts";
import { createStore } from "../../shared/store.ts";

export type MuralAction =
  | {
      kind: "write";
      slot: MuralSlotId;
      marks: readonly MuralMark[] | null;
      expected: MuralVersion | undefined;
      id: string;
    }
  | { kind: "display"; slot: MuralSlotId | null; id: string };

/** No public publishing or room-protocol data is exposed by this desk. */
export const muralDesk = createStore<{
  owner: string;
  portfolio: MuralPortfolio | undefined;
  commit:
    ((owner: string, action: MuralAction) => MuralPortfolio | null) | null;
}>({ owner: "", portfolio: undefined, commit: null });

export function applyMuralAction(
  portfolio: MuralPortfolio | undefined,
  action: MuralAction,
): MuralPortfolio | null {
  return action.kind === "write"
    ? writeMuralSlot(
        portfolio,
        action.slot,
        action.marks,
        action.expected,
        action.id,
      )
    : selectMural(portfolio, action.slot, action.id);
}
