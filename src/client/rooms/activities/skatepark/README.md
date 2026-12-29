# src/client/rooms/activities/skatepark

Concrete Wave. Skatepark with a half-pipe, bowl and funbox. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Skatepark.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File             | What it does                                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `build.ts`       | Lot fit-out beyond the pipe, bowl and funbox: ground, tire marks, quarter pipe, stairs, ledges, fence, floodlights, stickers, sign |
| `SkatePanel.tsx` | Timed half-pipe run panel                                                                                                          |
| `session.ts`     | Client run session over the pure rules (`src/game/minigames/skate.ts`)                                                             |
