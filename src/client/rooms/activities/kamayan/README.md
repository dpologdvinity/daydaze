# src/client/rooms/activities/kamayan

Kamayan Hall. Filipino feast hall with a cook-off kitchen. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../KamayanHall.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File        | What it does                                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `Npcs.tsx`  | Tess the server, Lola Nena, Tita Joy on the videoke and the seated family                                                          |
| `Stove.tsx` | The cook-off kitchen (`Kitchen`): gas ranges, woks with instanced ingredient pieces, steam, the served plate and the player's seat |
