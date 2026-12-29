# src/client/rooms/home/crafting

The Clay Day workbench.

- `craftDesk.ts`: the store that bridges the panel to the app's save (the current `save` and a `commit`).
- `useCrafting.ts`: commits materials, the run and the local prize together; used once by `src/client/App.tsx`.
- `CraftPanel.tsx`: the workbench UI (recipes, materials, timed assembly), loaded by `src/client/ui/panels/RoomPanels.tsx`.
- `CraftDisplay.tsx`: the keepsake shelf in the Clay Day room ([`../../activities/Pottery.tsx`](../../activities/Pottery.tsx)).

The rules are in `src/game/hobbies/crafting.ts`.
