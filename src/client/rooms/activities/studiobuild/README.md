# src/client/rooms/activities/studiobuild

Loft Studios fit-out. The studio's static scene. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Studio.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File       | What it does                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `build.ts` | Builds the recording studio into one kit: the live room (brick, acoustic panels, sound-lock door, gobos, mic stands, amps) and the control room behind the window (console, DAW, monitors, rack) |
