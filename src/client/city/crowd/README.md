# src/client/city/crowd

The people of the city streets. Who walks where and when is pure code in [`src/game/city/crowd/`](../../../game/city/crowd/); this folder draws them, nearest first as full dolls and farther out as cheap baked figures.

| File                                     | What it does                                                                                                   |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `Pedestrians.tsx`                        | Pedestrians and pets on scripted paths (or where a car put them), the walker simulation, far figures, cyclists |
| `ChatGroups.tsx`                         | Standing sidewalk conversations; the nearest few shown as dolls                                                |
| `QueueCrowd.tsx`                         | The people queuing outside the clubs, one instanced mesh per look, plus their cold sim                         |
| `SquareLife.tsx`                         | Downtown's square: fountain, benches, bus shelter with a clickable city map                                    |
| `farStandIn.ts` (+ `farStandIn.test.ts`) | The low tier's far skyline: every building's massing merged per 320 m sector                                   |

## Notes

- Walkers share one collision simulation (`../traffic/streetHits.ts`, `../traffic/carSolidStore.ts`), so dolls, far figures and cars agree on positions.
- How many dolls are drawn, and how far, comes from `src/game/city/lod.ts` by detail tier.
