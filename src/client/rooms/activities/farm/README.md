# activities/farm

Sunny Acres Farm pieces, split out of `../Farm.tsx`.

- `FarmPanel.tsx`: HUD panel with plot actions (plant, water, harvest), the farm
  stand, pastures (feeding) and crop mastery tabs.
- `farmSession.ts`: the farm desk store (mirrors the save, written back by App)
  and the plant, water, harvest, sell and feed actions.
- `MatureCrop.tsx`: instanced mature crop rows, with distance-based model
  detail.

Growth and economy rules live in `src/game/` (`src/game/venues/outdoors/farm.ts`).
