# src/game/health

Pure health and cold contagion rules: infection stages, sneeze arguments, reach
checks, and crowd spread. No React or three.js imports; unit tests sit beside
each module as `*.test.ts`.

## Modules

- `cold.ts`: the cold model: infection chances from sneezes and coughs,
  severity stages, recovery, masks and spread through a crowd.
- `coldArgs.ts`: the branching argument after a sneeze between the player and
  an NPC (handwritten lines, calm, walk-off or hit outcomes).
- `coldReach.ts`: measures distance and infection chances between the player
  and nearby characters, for the dev panel (a zero-allocation variant for the
  render loop).
- `coldStages.test.ts`: tests of the stage rules in `cold.ts`.
