# src/client/rooms/activities/paintball

Splat City. Paintball field with inflatable bunkers. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Paintball.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File         | What it does                                   |
| ------------ | ---------------------------------------------- |
| `build.ts`   | Field fit-out: safety netting and surroundings |
| `bunkers.ts` | The inflatable speedball bunkers               |
| `splat.ts`   | Draws one paint mark into a 2D canvas          |
