# src/client/rooms/activities/studio

Loft Studios. A recording studio with playable instrument stations. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Studio.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File              | What it does                                                     |
| ----------------- | ---------------------------------------------------------------- |
| `StudioPanel.tsx` | Pick a station and play its notes                                |
| `session.ts`      | Picked instrument and the last note played (the scene lights it) |
