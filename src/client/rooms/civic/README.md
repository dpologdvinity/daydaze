# src/client/rooms/civic

Municipal interiors: the Daydaze Hospital, City Jail (Block C) and the Precinct. Each is one room scene a player walks into from the city; what happens there (treatment, sentences, patrol pay) runs in the HUD and `src/game/`, not in these files.

## Files

| File           | What it does                                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------------------------------- |
| `Hospital.tsx` | The ward and corridor: floor, lights, the hospital's model props, and the merged shell from `hospital/build.ts`  |
| `Jail.tsx`     | Block C's day room and cells: floor, lights, model props, Officer Dee, and the merged shell from `jail/build.ts` |
| `Precinct.tsx` | The station house front room, built inline from simple boxes, with the desk sergeant                             |

## Subfolders

- [`hospital/`](hospital/README.md), [`jail/`](jail/README.md): `build.ts` merging each room's shell and fittings into one `Kit` (a handful of draw calls).
- [`precinct/`](precinct/README.md): the cop career's patrol shift (`patrolSession.ts`, `PatrolPanel.tsx`).

Neighbors: [`../real/civic.ts`](../real/civic.ts) (the shared institutional shell pieces), [`../shops/food/real/kit.ts`](../shops/food/real/kit.ts) (the `Kit`), [`../shared/`](../shared/README.md) (floor, portals, props, NPCs) and `src/game/` (career, crime and patrol rules).
