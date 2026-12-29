# real

Shared building blocks for the "real" interiors, as plain modules that return
meshes or Kit parts.

- `bar.ts`: lit fixtures for nightlife rooms (Velvet, Violet Hour, Pulse, La
  Noche).
- `civic.ts`: institutional shell pieces for hospital, jail, apartment, studio.
- `shop.ts`, `ShopSet.tsx`: shop signs and cards, plus instanced CC0 shop models
  (credits in `docs/assets.md`).
- `outdoor.ts`, `RoofSky.tsx`: distant skyline ring and the outdoor sky tied to
  the city clock.
- `stands.ts`: stadium trim for `../shared/Stands.tsx`.

Consumers: `../nightlife/`, `../civic/`, `../home/` and the shop and sport rooms.
