# src/client/city/buildings

The city's architecture and its immediate surroundings: the real building facades (merged per 64 m chunk), facade materials, awnings, walk-in shells and the real rooms drawn inside them, avenue wear, sidewalk look, the sea and the countryside. Layout and walk-in data live in `src/game/city/` (`layout.ts`, [`buildings/`](../../../game/city/buildings/)); this folder builds the geometry and materials. Mounted from `CityScene.tsx` (see [the city README](../README.md)); walk-in venues follow the [walk-in interiors design](../../../../docs/specs/2026-12-04-walk-in-interiors-design.md).

## Facades

| File                     | What it does                                                                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `realFacade.ts`          | Pure geometry for every building (walls, windows, storefronts, stoops, roofs), plus spot lists for props and the sign/decal atlas layout |
| `RealBuildings.tsx`      | Streams the merged chunks, loads the wall texture arrays, glass/sign/decal materials and the far stand-in                                |
| `facades.ts`             | One wall material per facade family (brick, stucco, concrete, siding, curtain) for the plan's instanced meshes                           |
| `FacadeCrowns.tsx`       | Meshy crowns over walk-in storefront doors, drawn only nearby                                                                            |
| `awning.ts`              | The baked awning geometry and its striped, woven cloth material                                                                          |
| `CityMaterialDetail.tsx` | Realistic-tier surface scans, asphalt wear and wall runoff, loaded on demand                                                             |

## Walk-in venues

| File                  | What it does                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| `WalkInShells.tsx`    | The shells (floor, inner walls, openings, glass, ceiling, proxies) merged per material               |
| `WalkInInteriors.tsx` | Mounts the nearest real rooms inside their shells, with the city's interior fill and no extra lights |
| `walkInVisibility.ts` | Low-tier camera test: is a room visible through an opening or from inside                            |

## Ground, sea and wear

| File              | What it does                                                                          |
| ----------------- | ------------------------------------------------------------------------------------- |
| `AvenueWear.tsx`  | Tire tracks, stains, patches, drains, manholes and the El deck's shade on Main Avenue |
| `sidewalkLook.ts` | The shared sidewalk material                                                          |
| `Ocean.tsx`       | The sea with moonlit glints and the surf line                                         |
| `Outskirts.tsx`   | The grass ring around the city (north, west and east)                                 |
| `dreamMeshes.ts`  | Instanced meshes for the unique "dream" buildings that stream between districts       |

## Notes

- Tests beside the sources: `realFacade.test.ts`, `realCityCosts.test.ts`, `awning.test.ts`, `dreamMeshes.test.ts`, `facadeCrowns.test.ts`, `walkInVisibility.test.ts`.
- Buildings are built from their footprint's bounding box; party walls between touching buildings are left blank.
