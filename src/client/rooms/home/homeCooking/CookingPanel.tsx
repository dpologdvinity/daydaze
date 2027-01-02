// A free portable home cooking station. Learn the four steps, then perform
// them in order; a complete dish spends the ingredients and can be eaten.
// Opened from the apartment panel (`ui/panels/ApartmentPanel.tsx`); the run
// rules are `src/game/hobbies/cooking.ts` and the commit is `useCooking.ts`.
import { useEffect, useRef, useState, type JSX } from "react";
import {
  answerRecipe,
  beginRecipe,
  canCook,
  COOK_ACTIONS,
  COOK_LABEL,
  pantryCount,
  recipeIngredients,
  RECIPES,
  HOME_RECIPE_IDS,
  type CookAction,
  type CookingRun,
  type HomeRecipeId,
} from "../../../../game/hobbies/cooking.ts";
import type { SaveV1 } from "../../../../game/save.ts";
import { playSoundFile, preloadSounds } from "../../../../audio/soundFiles.ts";
import { historyFull } from "../../../../game/progression/hobbyHistory.ts";
import { account, accountHobby } from "../../../net/account.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { RecipeRecords } from "../../../ui/panels/RecipeRecords.tsx";
import { cookingDisplay } from "./display.ts";
import { playClip } from "../homeUses.ts";

/**
 * The cooking panel for the player's `save`: pick a recipe, start, then
 * choose each step's action in order (a wrong action costs quality). On the
 * last step `onCook(run)` commits the run. A change of player or account while
 * cooking cancels the run. It publishes the selected recipe and plated dish to
 * `cookingDisplay` while open. `onClose` returns to the apartment.
 */
export function CookingPanel({
  save,
  onCook,
  onClose,
}: {
  save: SaveV1;
  onCook: (run: CookingRun) => void;
  onClose: () => void;
}): JSX.Element {
  useEffect(
    () =>
      preloadSounds([
        "cooking-wash",
        "cooking-chop",
        "cooking-mix",
        "cooking-heat",
        "cooking-plate",
      ]),
    [],
  );
  const [recipe, setRecipe] = useState<HomeRecipeId>("practice");
  const full = historyFull(save.cooking.history, accountHobby(save));
  const [run, setRun] = useState<CookingRun | null>(null);
  const active = useRef<CookingRun | null>(null);
  const owner = useRef<{ name: string; accountId: string | undefined } | null>(
    null,
  );
  const start = () => {
    if (!canCook(save, recipe) || full) return;
    const next = beginRecipe(save.cooking, recipe, crypto.randomUUID());
    owner.current = { name: save.name, accountId: account.get().me?.id };
    active.current = next;
    setRun(next);
  };
  const step = (action: CookAction, seen: number) => {
    const previous = active.current;
    if (!previous || previous.step !== seen) return;
    if (
      owner.current?.name !== save.name ||
      owner.current.accountId !== account.get().me?.id
    ) {
      active.current = null;
      setRun(null);
      return;
    }
    const next = answerRecipe(previous, action);
    if (next === previous) return;
    active.current = next;
    setRun(next);
    void playSoundFile(`cooking-${action}`, 0.65);
    playClip(action === "mix" || action === "heat" ? "stir" : "interact", 2.6);
    if (next.step === RECIPES[next.recipe].steps.length) onCook(next);
  };
  const clear = () => {
    active.current = null;
    setRun(null);
  };
  const finished = run && run.step === RECIPES[run.recipe].steps.length;
  const plated = finished && save.cooking.last?.id === run.id ? recipe : null;
  useEffect(() => {
    cookingDisplay.set({ recipe, plated });
    return () => cookingDisplay.set({ recipe: null, plated: null });
  }, [recipe, plated]);
  return (
    <Panel
      title="Home cooking"
      className="home-panel"
      aria-label="Home cooking"
    >
      <button type="button" onClick={onClose}>
        Back to apartment
      </button>
      {!save.home.furniture.some(
        (piece) => piece.id === "table" || piece.id === "kitchen-cabinet",
      ) && (
        <p>
          Place your starter table or a kitchen counter to see ingredients in
          the room.
        </p>
      )}
      {run && !finished ? (
        <>
          <h3>{RECIPES[run.recipe].title}</h3>
          <p className="game-score">
            Step {run.step + 1} / 4 · Quality {run.score}%
          </p>
          <p>Choose the next action in the recipe.</p>
          <div className="game-row" role="group" aria-label="Cooking actions">
            {COOK_ACTIONS.map((action) => (
              <button
                key={action}
                type="button"
                onClick={() => step(action, run.step)}
              >
                {COOK_LABEL[action]}
              </button>
            ))}
          </div>
          <button type="button" onClick={clear}>
            Cancel recipe
          </button>
        </>
      ) : (
        <>
          {finished && (
            <p role="status">
              {save.cooking.last?.id === run.id
                ? `${RECIPES[run.recipe].title} · Quality ${run.score}%`
                : "The pantry changed. Choose a recipe again."}
            </p>
          )}
          <div className="game-row" role="group" aria-label="Recipes">
            {HOME_RECIPE_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === recipe}
                onClick={() => {
                  setRecipe(id);
                  clear();
                }}
              >
                {RECIPES[id].title}
              </button>
            ))}
          </div>
          <h3>Ingredients</h3>
          {recipeIngredients(recipe).length ? (
            <ul aria-label="Ingredients">
              {recipeIngredients(recipe).map(([ingredient, amount]) => (
                <li key={ingredient}>
                  {ingredient}: {pantryCount(save, ingredient)} / {amount}
                </li>
              ))}
            </ul>
          ) : (
            <p>Free practice supplies.</p>
          )}
          <p>
            Recipe:{" "}
            {RECIPES[recipe].steps
              .map((action) => COOK_LABEL[action])
              .join(" → ")}
          </p>
          <button
            className="game-main"
            type="button"
            disabled={!canCook(save, recipe) || full}
            onClick={start}
          >
            Start cooking
          </button>
          {full && (
            <p role="status">
              Reconnect to save your completed recipes before cooking again.
            </p>
          )}
          <RecipeRecords cooking={save.cooking} />
        </>
      )}
    </Panel>
  );
}
