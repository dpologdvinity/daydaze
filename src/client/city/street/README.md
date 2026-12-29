# src/client/city/street

Everything that dresses the streets: lamp posts and other furniture, trees and tree pits, street and regulation signs, wires, curb ramps, parol lanterns, street pieces (crosswalks, manholes, corner blocks), Meshy street props and decor, street-food carts and their menu panel, and the outdoor smoking prompt. Layout, placement rules and prices live in [`src/game/city/street/`](../../../game/city/street/); this folder loads the models, instances them and wires them to the HUD. Mounted from `CityScene.tsx` (see [the city README](../README.md)).

## Furniture, trees and signs

| File                  | What it does                                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CityFurniture.tsx`   | Lamp posts, hydrants, benches, bins and the rest as instanced meshes per kind and detail level; exports shared helpers `partsOf`, `dimMeshes`, `glowVending` |
| `CityTrees.tsx`       | Street trees from the downloaded models, two levels of detail, per-tree leaf tint                                                                            |
| `TreePits.tsx`        | The soil square, edging and iron guard around every street tree                                                                                              |
| `CurbRamps.tsx`       | The yellow tactile pad at each crossing corner                                                                                                               |
| `StreetSigns.tsx`     | Green street-name blades on poles at every intersection                                                                                                      |
| `RegulationSigns.tsx` | Parking, one-way, speed and bus-stop plates on poles along the roads                                                                                         |
| `Wires.tsx`           | Utility-pole wires between spans, high tier only                                                                                                             |
| `Parols.tsx`          | Little Manila's swaying parol lanterns strung across the avenue                                                                                              |

## Street pieces and Meshy props

| File                                     | What it does                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `StreetPieces.tsx`, `streetMerge.ts`     | The Quaternius street kit (crosswalks, stop words, manholes, corner blocks) merged into two draws        |
| `MeshyStreet.tsx`, `meshyFacadeProps.ts` | Generated or downloaded street props (street lights, signals, newsstands, water tanks, window units ...) |
| `MeshyDecor.tsx`                         | Decor pieces (canopies, moon gate, roof crowns, sundial ...) drawn only near the player                  |

## Street food and smoking

| File                                  | What it does                                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `StreetFood.tsx`, `foodVendors.ts`    | Food carts, the ice-cream truck and vendors; the shared counter state and live ordering checks |
| `FoodVendorPanel.tsx`                 | The walk-up menu panel and purchase                                                            |
| `SmokingPrompt.tsx`, `SmokeWisps.tsx` | The 18+ outdoor smoking-spot prompt and its smoke and lighter visuals                          |

## Notes

- Prop layers are drawn out to a per-kind range, shorter on the low tier, so they cost almost nothing there.
- `SmokingPrompt.tsx` shows nothing and does nothing below the 18+ tier (`allows(activeTier(), "drugs")`).
- Tests next to the sources cover the pure parts (`streetMerge.test.ts`, `meshyFacadeProps.test.ts`, `streetFoodModels.test.ts`, `cityFurniture.test.ts`, `meshyDecor.test.ts`).
