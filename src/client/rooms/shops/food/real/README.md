# shops/food/real

First-wave building kit for the real food interiors, also used by the shop
fit-outs in `..` and by civic and nightlife rooms.

- [`kit.ts`](kit.ts): shared geometries, vertex-colored finishes, the merging
  `Kit`, cached painted signs, contact shadows and small fixtures
  (troffers, shelves, bottles).
- [`RealFoodRoom.tsx`](RealFoodRoom.tsx): the counter-service room shell (walls,
  wainscot, floor, ceiling, lights, staff, diners).
- [`FoodSet.tsx`](FoodSet.tsx): instanced Poly Haven food models.
- [`draw.ts`](draw.ts): canvas drawings for cup illustrations and drink boards.

Used by the rooms in `../`; waves 2 and 3 ([`../wave2`](../wave2/README.md),
[`../wave3`](../wave3/README.md)) extend it.
