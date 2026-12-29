# src/client/rooms/activities/zoo

The Daydaze Zoo. Pet adoption, feeding, safari photo hunt and pet show. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Zoo.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File                      | What it does                                         |
| ------------------------- | ---------------------------------------------------- |
| `session.ts`              | Client session over the pure zoo state               |
| `Scatter.tsx`             | Instanced scatter of a downloaded GLB prop           |
| `FeedingPanel.tsx`        | Feeding-time order game panel                        |
| `PetPanel.tsx`            | Pet adoption corner                                  |
| `petDesk.ts`              | Bridge to the saved pet                              |
| `PetShowPanel.tsx`        | Solo five-cue pet show                               |
| `usePetShowCompletion.ts` | Prize claim tied to the entering player and adoption |
| `SafariPanel.tsx`         | Safari photo hunt panel                              |
