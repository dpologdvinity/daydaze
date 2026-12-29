# src/client/rooms/activities/range

Skyline Driving Range. Tee bays, target greens and a swing game. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../DrivingRange.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File             | What it does                                    |
| ---------------- | ----------------------------------------------- |
| `build.ts`       | Fit-out beyond the bays and greens              |
| `Npcs.tsx`       | Golfers in the other bays                       |
| `RangePanel.tsx` | A bucket of ten balls, each set by swing phases |
| `session.ts`     | Client swing session over the pure swing rules  |
