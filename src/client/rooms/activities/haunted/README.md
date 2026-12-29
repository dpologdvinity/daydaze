# src/client/rooms/activities/haunted

The haunted escape at the Haunted House. A timed run through themed rooms, three doors at a time. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../HauntedHouse.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File               | What it does                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| `EscapeSet.tsx`    | The front hall dressed as the current escape room, with doors, scares and stingers                |
| `EscapePanel.tsx`  | Panel with the room count, nerve and the clue line                                                |
| `escapeSession.ts` | Session wrapper over the pure run in `src/game/`                                                  |
| `MeshyDecor.tsx`   | Meshy-generated decor in the entry hall (the clock, and the mirror transom over the doorless gap) |
