// The apartment cooking display follows the selected recipe and accepted result.
// Written by `CookingPanel.tsx`, read by `CookingDisplay.tsx` (a store, since the
// panel is HUD and the display is in the 3D scene).
import type { HomeRecipeId } from "../../../../game/hobbies/cooking.ts";
import { createStore } from "../../shared/store.ts";

/** `recipe` is the recipe selected in the panel (null when it is closed);
 * `plated` is the recipe whose finished dish is on the counter (null until a
 * run is accepted into the save). */
export const cookingDisplay = createStore<{
  recipe: HomeRecipeId | null;
  plated: HomeRecipeId | null;
}>({
  recipe: null,
  plated: null,
});
