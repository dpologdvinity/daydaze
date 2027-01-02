// Antique restoration ownership and collector requests are derived from the
// real material-settled craft journal, never from a claimed finish string.
import {
  advanceAntique,
  appraiseAntique,
  ANTIQUES,
  antiqueRecipeFor,
  type AntiqueId,
  type AntiqueJournal,
  type AntiqueRecipeId,
} from "./antiqueCatalog.ts";
import type { CraftSave } from "./crafting.ts";

/** A pending online repair does not enter the display until confirmed. Old
 * confirmed receipts can roll out of history while the ownership persists. */
export function restoredAntique(
  crafts: CraftSave,
  id: AntiqueRecipeId,
  accountBound: boolean,
): boolean {
  return (
    (crafts.records[id]?.owned ?? 0) > 0 &&
    (!accountBound ||
      !(crafts.history ?? []).some(
        (entry) =>
          entry.recipe === id && entry.accountPending && !entry.confirmed,
      ))
  );
}

/** Commission requests specify one of the two original cosmetic techniques. */
export function commissionReady(
  crafts: CraftSave,
  id: AntiqueId,
  accountBound = false,
): boolean {
  return restoredAntique(
    crafts,
    antiqueRecipeFor(id, ANTIQUES[id].requested),
    accountBound,
  );
}

type WorkshopSave = { antiqueJournal?: AntiqueJournal; crafts: CraftSave };

/** The selected piece is actually owned; the display is a preference, not an inventory grant. */
export function displayAntique<T extends WorkshopSave>(
  save: T,
  id: AntiqueRecipeId,
  accountBound = false,
): T {
  const journal = save.antiqueJournal;
  if (
    !journal ||
    journal.display === id ||
    !restoredAntique(save.crafts, id, accountBound)
  )
    return save;
  return {
    ...save,
    antiqueJournal: { ...journal, display: id, displayAt: Date.now() },
  };
}

/** A collector request can be claimed once after its required finish, without
 * consuming the keepsake. The shared milestone ledger pays the ordinary XP. */
export function claimAntiqueCommission<T extends WorkshopSave>(
  save: T,
  id: AntiqueId,
  accountBound = false,
): T {
  const journal = save.antiqueJournal;
  if (
    !journal ||
    journal.commissions.includes(id) ||
    !commissionReady(save.crafts, id, accountBound)
  )
    return save;
  return {
    ...save,
    antiqueJournal: { ...journal, commissions: [...journal.commissions, id] },
  };
}

/** One typed interaction from the shop or workbench. The caller supplies the
 * current market day and actual venue/open state, so stale offers cannot acquire. */
export type AntiqueAction =
  | { kind: "appraise"; id: AntiqueId; answer: number }
  | { kind: "acquire" | "clean" | "prepare" | "commission"; id: AntiqueId }
  | { kind: "display"; recipe: AntiqueRecipeId };
export function applyAntiqueAction<T extends WorkshopSave>(
  save: T,
  action: AntiqueAction,
  day: number,
  atShop: boolean,
  open: boolean,
  accountBound = false,
): T {
  if (atShop) {
    if (!open || (action.kind !== "appraise" && action.kind !== "acquire"))
      return save;
    const journal =
      action.kind === "appraise"
        ? appraiseAntique(save.antiqueJournal, action.id, action.answer, day)
            .journal
        : advanceAntique(save.antiqueJournal, action.id, "acquire", day);
    return journal && journal !== save.antiqueJournal
      ? { ...save, antiqueJournal: journal }
      : save;
  }
  if (action.kind === "display")
    return displayAntique(save, action.recipe, accountBound);
  if (action.kind === "commission")
    return claimAntiqueCommission(save, action.id, accountBound);
  if (action.kind === "clean" || action.kind === "prepare") {
    const journal = advanceAntique(
      save.antiqueJournal,
      action.id,
      action.kind,
      day,
    );
    return journal && journal !== save.antiqueJournal
      ? { ...save, antiqueJournal: journal }
      : save;
  }
  return save;
}
