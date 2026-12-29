# src/client/rooms/home/homeCooking

The portable home cooking station.

- `useCooking.ts`: commits pantry and prize together (only the starting tab pays out); used once by `src/client/App.tsx`.
- `display.ts`: which recipe the apartment display shows, and which dish is plated.
- `CookingPanel.tsx`: the steps UI (recipe, ingredients, four actions in order); opened from `src/client/ui/panels/ApartmentPanel.tsx`.
- `CookingDisplay.tsx`, `RecipeDish.tsx`: the cutting board, pot, cup and tomato on the counter, and the finished dish.

The rules are in `src/game/hobbies/cooking.ts`. Parent: [`../Apartment.tsx`](../Apartment.tsx).
