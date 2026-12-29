# src/client/ui/state

Tiny shared stores and "desks" that let the world, the app and the UI hand requests and results to each other without prop drilling. Each is plain TypeScript, with pure logic where possible so Node tests cover it.

## Files

| File                  | What it does                                        |
| --------------------- | --------------------------------------------------- |
| `chatState.ts`        | The chat bar's collapse rule                        |
| `cityMapRequest.ts`   | One-bit request from the world to open the city map |
| `collectionsBook.ts`  | Collection book open state and selected page        |
| `shopRequest.ts`      | Which shop counter is open                          |
| `prizeDesk.ts`        | Finished games hand in their score to be graded     |
| `shiftDesk.ts`        | Finished paid shifts hand in their result           |
| `npcDesk.ts`          | What recurring NPCs remember and report             |
| `ownLook.ts`          | The player's current look, mirrored from the save   |
| `weeklyBoardStore.ts` | Selected weekly board key                           |

## Connections

Written by `src/client/world/` and `city/`; read by [`../panels/`](../panels/README.md) and [`../hud/`](../hud/README.md). Rules live in `src/game/`.
