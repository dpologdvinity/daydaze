# src/game/home

The player's apartment: decorating, the saved layout and furniture colors. The apartment room in `src/client/rooms/` renders whatever these functions return.

## Files

| File                               | What it does                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `decor.ts` (+ `decor.test.ts`)     | Apartment decorating: a starter catalog placed on a grid of 1 m cells.                                  |
| `home.ts` (+ `home.test.ts`)       | The apartment save: the door lock and the placed furniture. Doors start locked.                         |
| `carry.ts` (+ `carry.test.ts`)     | Carrying small pieces (vase, desk lamp, trash can, stool): who may, what is in reach, setting one down. |
| `palette.ts` (+ `palette.test.ts`) | Furniture looks: recolors a model's material toward a house palette while keeping its light and dark.   |
