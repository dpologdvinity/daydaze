# activities/farm

Sunny Acres Farm pieces, split out of `../Farm.tsx`.

- `FarmPanel.tsx`: HUD panel for plot actions (plant, water, harvest) and
  the shop.
- `farmSession.ts`: reactive state and action handlers for the farm loop.
- `MatureCrop.tsx`: instanced mature crop rows, with distance-based model
  detail.

Growth and economy rules live in `src/game/` (farm modules).
