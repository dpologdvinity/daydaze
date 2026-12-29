# src/client/fight

The client side of fistfights: street sparring, the gym trainer and peer duels. The rules live in `src/game/fight/`; this folder holds shared state, the NPC doll and the lazily loaded controls.

## Files

| File                | What it does                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------- |
| `state.ts`          | Shared stores (`fightHud`, `fighting`, `fightPosition`, `fightWitness`) and the `Bout` type     |
| `session.ts`        | A local fight or accepted room-relay challenge; only move inputs cross the relay                |
| `npcPose.ts`        | Maps the engine's state to the reaction clip an NPC fighter should play                         |
| `FightOpponent.tsx` | A stationary sparring trainer or club patron doll that faces the player and mirrors those clips |
| `FightPanel.tsx`    | Player-facing controls, and the 75 ms timer that steps the bout and finds who she can provoke   |

## Connections

Pure rules and consent come from `src/game/fight/`. Peer challenges and moves travel through `../net/`. Opponent dolls use `../avatar/Doll.tsx`; `PlayerController` sets `fightPosition.eligible` each frame; rooms mount `FightOpponent` where a trainer stands.
