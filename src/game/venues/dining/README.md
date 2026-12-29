# src/game/venues/dining

Pure venue layout and counter/shop modules for cafes, bakeries, diners, and
retail shops. No React or three.js imports; unit tests sit beside each module as
`*.test.ts`. Room layouts share one shape: `BOUNDS`, `SPAWN`, `EXIT`, a door in
city coordinates, furniture constants, a walkable `FLOOR` polygon and solid
`BLOCKERS` polygons, all in room-local meters (x east, z south) and used by
`rooms.ts` and the client scene.

## Modules

- `barista`, `boba`: order stations (ingredients and menus) for the Espresso
  Lab shift and the Boba & Matcha bar.
- `espressoLab`, `patisserie`, `skateDiner`, `ubeBakery`: cafe, bakery and diner
  layouts (`ubeBakery` only adds its window display).
- `bookshop`, `videoStore`, `vinylVault`, `thriftTemple`, `market`: shop layouts.
- `florist`: bouquet stems, validation, pricing and arrangement rules;
  `floristShop` is the Petal & Stem room layout.
- `salon`: the Blowout Bar and the piercing parlor layouts.
- `dealership`, `garage`: Daydaze Motors showroom layout; owned cars, prices,
  purchase and repair cost.
- `sugarRush`: the Y2K pop club layout.
