// The apartment cooking display follows the selected recipe and accepted result.
import type { RecipeId } from "../../../../game/hobbies/cooking.ts";
import { createStore } from "../../shared/store.ts";

export const cookingDisplay = createStore<{
  recipe: RecipeId | null;
  plated: RecipeId | null;
}>({
  recipe: null,
  plated: null,
});
