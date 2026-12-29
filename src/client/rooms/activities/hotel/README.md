# src/client/rooms/activities/hotel

The Marquise Rooftop extras. A Midtown hotel pool deck. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../HotelRooftop.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File       | What it does                                                               |
| ---------- | -------------------------------------------------------------------------- |
| `build.ts` | Adds the pool-deck extras (towels, signs, fire table, bar fascia) to a Kit |
