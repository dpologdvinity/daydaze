# src/game/home

The player's apartment: decorating, the saved layout, furniture use and colors, and the private grow hobby. The apartment room in `src/client/rooms/home/` renders whatever these functions return. Everything here is pure; the room grid is 8 x 6 cells of 1 m anchored at `HOME_ORIGIN` in `../seats.ts` (row 0 is the back, north, wall).

## Files

| File                               | What it does                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `decor.ts` (+ `decor.test.ts`)     | Apartment decorating: the furniture catalog (ids, footprints, looks) and place, move, rotate, remove rules.   |
| `decorSolids.ts`                   | 3D collision volumes for placed furniture, kept apart from `decor.ts` for bundle size.                        |
| `home.ts` (+ `home.test.ts`)       | The apartment save: the door lock, guest policy, furniture, aquascape and shared bouquet. Doors start locked. |
| `stash.ts`, `placement.ts`         | How many of each piece you own, and placing a spare one.                                                      |
| `furnitureShop.ts`                 | Thrift Temple prices, stock and the purchase rule.                                                            |
| `carry.ts` (+ `carry.test.ts`)     | Carrying small pieces (vase, desk lamp, trash can, stool): who may, what is in reach, setting one down.       |
| `uses.ts`, `pieceUses.ts`          | What tapping furniture does (lights, fridge, oven, sinks), where to stand, and who may use it.                |
| `palette.ts` (+ `palette.test.ts`) | Furniture looks: recolors a model's material toward a house palette while keeping its light and dark.         |
| `aquascape.ts`                     | Allowlisted fish tank choices shared with visitors.                                                           |
| `grow.ts`                          | The 18+ two-pot grow hobby: plant, water, wilt and harvest transitions (age gated).                           |
