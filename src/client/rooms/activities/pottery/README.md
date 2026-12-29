# src/client/rooms/activities/pottery

Clay Day. A Brooklyn pottery studio with a throwing wheel. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Pottery.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File               | What it does                               |
| ------------------ | ------------------------------------------ |
| `shop.ts`          | Static fit-out as one merged group         |
| `PotteryProps.tsx` | Furniture from boxes and cylinders         |
| `PotMesh.tsx`      | The lathed pot, rebuilt only after edits   |
| `PotteryPanel.tsx` | Pointer and keyboard profile shaping       |
| `session.ts`       | Shared wheel state                         |
| `pottery.css`      | Styles for the panel and glaze chips       |
| `seat.ts`          | World placement of the player's wheel seat |
