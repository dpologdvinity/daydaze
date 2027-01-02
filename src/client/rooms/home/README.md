# src/client/rooms/home

The player's apartment and what happens in it: the rented one-bedroom scene, the furniture the player placed, and the small activities (cooking, crafting, the fish tank and the adult-only grow station). The layout is the home save (`src/game/home/`); this folder only draws it and wires the taps.

## Files

| File                                 | What it does                                                                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `Apartment.tsx`                      | The apartment scene: walls and window dressing, placed furniture (instanced per kind), lamp glows, wall pieces, pottery shelf, bouquet |
| `ApartmentPhotos.tsx`                | The instant-print photo wall as one texture, with a button that opens the album                                                        |
| `HomeUses.tsx`                       | Invisible tap targets (lights, fridge, oven, sinks): walk up, then act with a short clip                                               |
| `homeUses.ts` (+ `homeUses.test.ts`) | In-memory state: what is switched off, what is carried, the use clip; reset when the player leaves                                     |
| `useCarry.tsx`                       | Carrying small furniture: "Pick up" chips, the carry walk, setting a piece down on a tapped cell                                       |
| `apartmentAudio.ts` (+ `.test.ts`)   | Cooldown-limited sound cues for placing furniture and using appliances                                                                 |

## Subfolders

- [`apartmentbuild/`](apartmentbuild/README.md): the flat's shell as a merged `Kit`, and the adult-only grow station (`ADULT_OK`).
- [`aquascape/`](aquascape/README.md): the freshwater tank and its customization panel.
- [`crafting/`](crafting/README.md): the Clay Day craft workbench.
- [`homeCooking/`](homeCooking/README.md): the portable cooking station.

Neighbors: [`../real/civic.ts`](../real/civic.ts) (shared shell helpers), [`../shared/`](../shared/README.md) (floor, props, details, materials) and `src/game/home/` (decor, uses, carry, grow and aquascape rules).

The houseplant shelf starts once on the first visit to your own apartment. The botanical journal, propagation receipts and plant progress persist across reloads and same-account uploads. Your collection is private during apartment visits; club show and cutting exchange are local hobby hooks until live multiplayer support ships.
