// The recipe book in Collections and at home: successful attempts and best
// quality stay visible even when the ingredients have been eaten or sold.
// Display only; the cooking rules are in `src/game/hobbies/cooking.ts`. Shown
// on the Collections "Recipes" page and in the apartment's cooking panel.
import {
  describeCake,
  isCakeRecipeId,
} from "../../../game/hobbies/cakeDesign.ts";
import type { JSX } from "react";
import {
  RECIPE_IDS,
  RECIPES,
  type CookingSave,
} from "../../../game/hobbies/cooking.ts";

/**
 * One row per recipe: times cooked, best quality percent and mastery. Mastered
 * needs 5 cooked with a best of exactly 100% (the crafts page uses 95%+); the
 * threshold is defined only here. A recipe with no record reads "Undiscovered".
 */
export function RecipeRecords({
  cooking,
}: {
  cooking: CookingSave;
}): JSX.Element {
  return (
    <ul className="recipe-records" aria-label="Recipe mastery">
      {RECIPE_IDS.map((id) => {
        const record = cooking.records[id];
        const cake = isCakeRecipeId(id);
        const design = cake
          ? [...(cooking.history ?? [])]
              .reverse()
              .find((receipt) => receipt.recipe === id)?.design
          : undefined;
        return (
          <li key={id}>
            <strong>{RECIPES[id].title}</strong>
            {record ? (
              <span>
                {record.completed} cooked · Best {record.best}% ·{" "}
                {record.completed >= 5 && record.best === 100
                  ? "Mastered"
                  : `${Math.min(5, record.completed)}/5 mastery · Aim for 100%`}
              </span>
            ) : (
              <span>Undiscovered</span>
            )}
            {cake && <small>Bake at Purple Pandesal Bakery</small>}
            {design && <small>Last cake · {describeCake(design)}</small>}
          </li>
        );
      })}
    </ul>
  );
}
