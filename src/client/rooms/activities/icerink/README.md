# src/client/rooms/activities/icerink

The Park Ice Rink. Fit-out beyond the ice, plus curling and the ice show. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component [`../IceRink.tsx`](../IceRink.tsx) composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File               | What it does                                                          |
| ------------------ | --------------------------------------------------------------------- |
| `build.ts`         | Skyline, boards, rental counter, cocoa stand and other static fit-out |
| `CurlingSheet.tsx` | The curling sheet in 3D: rings, hack and stones                       |
| `CurlingPanel.tsx` | Aim, weight and sweep controls                                        |
| `curling.ts`       | Curling session phases over the pure rules                            |
| `ShowPanel.tsx`    | Ice show overlay using the shared routine card                        |
| `session.ts`       | Ice show session built on `routineSession`                            |

## Notes

- Curling runs along +x from the hack to the house; `CurlingSheet.tsx` also
  advances the session every frame and takes over the player and camera until
  she leaves.
- The ice show reuses the gym's routine card
  ([`../gym/RoutinePanel.tsx`](../gym/RoutinePanel.tsx)) over
  [`../../shared/routineSession.ts`](../../shared/routineSession.ts).
- `build.ts` also exports the rink's `RINK` size and the ice and ad textures
  that `../IceRink.tsx` applies.
