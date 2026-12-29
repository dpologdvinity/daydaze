# shops

Walk-in retail and service rooms: bookshop, dealership, espresso lab, florist,
market, patisserie, salon, skate diner, Sugar Rush, thrift, video store and
vinyl vault. Each `<Venue>.tsx` is the R3F scene registered in `src/game/rooms.ts`;
its subfolder holds the static fit-out (`build.ts`, merged into one group), NPCs,
panels and session state.

- `food/`: shared shell, kits and sets for the restaurant and cafe rooms.
- `bookshop/`, `market/`, `dealership/`, `vinyl/`, `video/`, `thrift/`: `build.ts` fit-outs
  (and Meshy decor where present).
- `florist/`, `salon/`, `patisserie/`, `sushi/`, `espresso/`, `sugarrush/`: panels, sessions, NPCs.

Rules live in `src/game/` (pure, tested); panels use `../../ui/kit`. Sibling
dirs: `../water/` (water venues), `../civic/`, `../nightlife/`.
