// The apartment's temporary ingredient display follows the selected recipe.
import type { RecipeId } from "../../../game/cooking.ts";
import { createStore } from "../shared/store.ts";

export const cookingDisplay = createStore<{ recipe: RecipeId | null }>({
  recipe: null,
});
