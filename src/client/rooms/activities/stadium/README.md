# src/client/rooms/activities/stadium

Seaside Stadium. A pitch with a penalty shootout. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Stadium.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File               | What it does                        |
| ------------------ | ----------------------------------- |
| `build.ts`         | Fit-out beyond pitch, goal and fans |
| `Npcs.tsx`         | Mags and the other people           |
| `PenaltyPanel.tsx` | Five-kick shootout panel            |
| `session.ts`       | Client shootout session             |
