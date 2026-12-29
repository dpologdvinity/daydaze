# shops/florist

Petal & Stem florist, for [`../Florist.tsx`](../Florist.tsx).

- [`build.ts`](build.ts): the static fit-out (coolers, counter, shelves,
  dried bunches, signs) and `ceilingMaterial()`.
- [`session.ts`](session.ts): counter draft state and the purchase, mirrored
  with the app save through `floristDesk.commit`.
- [`BouquetPanel.tsx`](BouquetPanel.tsx): the shop's bouquet builder.
- [`GardenBouquetPanel.tsx`](GardenBouquetPanel.tsx): the home-garden builder
  (stems come from the harvest).
- [`BouquetModel.tsx`](BouquetModel.tsx): instanced stems (`StemCluster`) and
  the whole bouquet (`BouquetModel`).
- [`MeshyDecor.tsx`](MeshyDecor.tsx): the optional Night-Bloom Fan on the counter.
- [`florist.css`](florist.css): styles for the stem and wrap buttons.

Rules (stems, prices, validation) are in `src/game/venues/dining/florist.ts`.
