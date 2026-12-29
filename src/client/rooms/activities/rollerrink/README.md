# src/client/rooms/activities/rollerrink

Starlite Roller Disco. A roller rink with loud geometric decor. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../RollerRink.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File       | What it does                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `build.ts` | Fit-out beyond the rink: carpet texture and dado, ceiling and par cans, rules and size boards, lockers, arcade cabinets, snack bar, bench legs |
