# src/client/rooms/activities/range

Skyline Driving Range. Tee bays, target greens and a swing game. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component [`../DrivingRange.tsx`](../DrivingRange.tsx) composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File             | What it does                                    |
| ---------------- | ----------------------------------------------- |
| `build.ts`       | Fit-out beyond the bays and greens              |
| `Npcs.tsx`       | Golfers in the other bays                       |
| `RangePanel.tsx` | A bucket of ten balls, each set by swing phases |
| `session.ts`     | Client swing session over the pure swing rules  |

## Notes

- A bucket is ten balls; each is a power sweep, then a timing sweep, then the
  flight. The pure rules are in
  [`src/game/venues/outdoors/golfRange.ts`](../../../../game/venues/outdoors/golfRange.ts).
- The range runs downrange toward -z (north) from the tee; `rangeToRoom` in
  [`src/game/minigames/drivingRange.ts`](../../../../game/minigames/drivingRange.ts)
  converts range coordinates to room ones.
