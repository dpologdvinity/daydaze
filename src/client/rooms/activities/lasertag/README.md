# src/client/rooms/activities/lasertag

Photon Zone. Laser tag arena with a target range. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../LaserTag.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File                | What it does                                |
| ------------------- | ------------------------------------------- |
| `build.ts`          | Arena fit-out beyond the glowing cover      |
| `Range.tsx`         | The neon target range on the north wall     |
| `RangePanel.tsx`    | Pick a drill; shots, score and results      |
| `rangeSession.ts`   | Range session over the pure drill logic     |
| `LaserTagPanel.tsx` | Tag panel shared by laser tag and paintball |
| `session.ts`        | Timed tag round session for either field    |
