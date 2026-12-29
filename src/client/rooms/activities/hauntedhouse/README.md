# src/client/rooms/activities/hauntedhouse

The Haunted House fit-out. A boardwalk walk-through haunt built into one merged group. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../HauntedHouse.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File       | What it does                                       |
| ---------- | -------------------------------------------------- |
| `build.ts` | Builds the whole static haunt as one batched group |
