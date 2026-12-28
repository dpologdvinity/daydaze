// The recipe book in Collections and at home: successful attempts and best
// quality stay visible even when the ingredients have been eaten or sold.
import type { JSX } from "react";
import {
  RECIPE_IDS,
  RECIPES,
  type CookingSave,
} from "../../../game/hobbies/cooking.ts";

export function RecipeRecords({
  cooking,
}: {
  cooking: CookingSave;
}): JSX.Element {
  return (
    <ul className="recipe-records" aria-label="Recipe mastery">
      {RECIPE_IDS.map((id) => {
        const record = cooking.records[id];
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
          </li>
        );
      })}
    </ul>
  );
}
