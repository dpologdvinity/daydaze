# src/game/fight

Unarmed fighting: the combat rules, the boxing gym layout and the consent
handshake for multiplayer bouts. Pure logic; the fight HUD and gym scene in
`src/client/` call into it, and the handshake messages ride the room relay in
[`src/net/`](../../net/).

## Files

| File                                   | What it does                                                                                                                 |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `combat.ts` (+ `combat.test.ts`)       | Moves, stamina, hits and knockdowns on a millisecond clock, shared by NPC bouts and consensual challenges.                   |
| `consent.ts` (+ `consent.test.ts`)     | The challenge handshake and numbered fight-move messages; consent belongs to one player and one fresh bout, never to a room. |
| `boxingGym.ts` (+ `boxingGym.test.ts`) | The walk-in boxing gym: lot, door, floor-level ring, spawn points and blockers, with a clear route to the door.              |

Reaction timings come from [`../social/reactions.ts`](../social/README.md); walk
geometry types from [`../core/`](../core/).
