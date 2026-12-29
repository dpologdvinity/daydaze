# shops

Walk-in retail and service rooms: bookshop, dealership, espresso lab, florist,
market, patisserie, salon, skate diner, Sugar Rush, thrift, video store and
vinyl vault. Each `<Venue>.tsx` is the R3F scene registered in
`src/game/rooms.ts`; its subfolder holds the static fit-out (`build.ts`, merged
into one group), NPCs, panels and session state. Layout numbers (bounds,
counters, seats) come from `src/game/venues/dining/`, so the scene, the floor
and the blockers agree. Coordinates: +x east, +z south (the door side), -z
north.

Scenes:

- [`Bookshop.tsx`](Bookshop.tsx), [`Dealership.tsx`](Dealership.tsx),
  [`Florist.tsx`](Florist.tsx), [`Market.tsx`](Market.tsx),
  [`Salon.tsx`](Salon.tsx), [`ThriftTemple.tsx`](ThriftTemple.tsx),
  [`VideoStore.tsx`](VideoStore.tsx), [`VinylVault.tsx`](VinylVault.tsx):
  retail shops, each with a `build.ts` fit-out in its subfolder.
- [`EspressoLab.tsx`](EspressoLab.tsx), [`Patisserie.tsx`](Patisserie.tsx),
  [`SkateDiner.tsx`](SkateDiner.tsx): food rooms with their fit-out built in
  the scene file (espresso and the diner on the big-lot `Hall` shell).
- [`SugarRush.tsx`](SugarRush.tsx): the Y2K pop club (fit-out in `sugarrush/`).

Subfolders:

- [`food/`](food/README.md): shared shells, kits and sets for the restaurant and
  cafe rooms, plus their order-game panels.
- [`bookshop/`](bookshop/README.md), [`market/`](market/README.md),
  [`dealership/`](dealership/README.md), [`vinyl/`](vinyl/README.md),
  [`video/`](video/README.md), [`thrift/`](thrift/README.md): `build.ts`
  fit-outs (and Meshy decor where present).
- [`florist/`](florist/README.md), [`salon/`](salon/README.md),
  [`patisserie/`](patisserie/README.md), [`sushi/`](sushi/README.md),
  [`espresso/`](espresso/README.md), [`sugarrush/`](sugarrush/README.md):
  panels, sessions and NPCs.

Rules live in `src/game/` (pure, tested); panels use `../../ui/kit`. Sibling
dirs: [`../water/`](../water/) (water venues), [`../civic/`](../civic/),
[`../nightlife/`](../nightlife/).
