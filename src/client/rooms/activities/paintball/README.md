# src/client/rooms/activities/paintball

Splat City. Paintball field with inflatable bunkers. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Paintball.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File         | What it does                                                                                                            |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `build.ts`   | Field fit-out: safety netting and posts, sand marks, grass apron, tires and barrels, flags, banner, pines, staging area |
| `bunkers.ts` | The inflatable speedball bunkers: lathe and cone meshes with painted vinyl textures, and their ground skirts            |
| `splat.ts`   | Draws one paint mark into a 2D canvas                                                                                   |
