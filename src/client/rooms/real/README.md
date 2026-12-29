# src/client/rooms/real

Shared building blocks for the "real" interiors and the outdoor rooms built the same way. Most are plain modules that add posed pieces to a `Kit` (from [`../shops/food/real/kit.ts`](../shops/food/real/kit.ts)), so a room merges to a handful of draw calls; none adds a real light. Positions are room-space meters (y up, +z south, +x east).

## Files

| File             | What it does                                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bar.ts`         | Lit fixtures for nightlife rooms (Velvet Room, Violet Hour, Pulse, La Noche): sconces, pendants, candles, light pools, haze cones, truss, glassware, a piano |
| `civic.ts`       | Institutional shell pieces for the hospital, jail, apartment and music studio: wall shell with wainscot, drop ceiling, placards, curtains, cinderblock       |
| `shop.ts`        | Shop signs and cards, atlas quads, instanced book and record spines, shelf units, track lights and garment silhouettes for the four real shops               |
| `ShopSet.tsx`    | Instanced CC0 shop models from `public/models/shops/` (credits in `docs/assets.md`)                                                                          |
| `outdoor.ts`     | A ring of distant towers, a night window texture, wire fence and concrete for the outdoor sport rooms                                                        |
| `RoofSky.tsx`    | The outdoor sky tied to the city clock: dome, sun or moon, stars, fog, fill light and the skyline                                                            |
| `stands.ts`      | Stadium trim for [`../shared/Stands.tsx`](../shared/Stands.tsx): barrier, back wall, canopy and floodlight towers                                            |
| `models.test.ts` | Checks that every model the real shops load exists and is credited                                                                                           |
| `shop.test.ts`   | Tests for the pure parts of the shop helpers (rows, shelf units)                                                                                             |

Consumers: [`../nightlife/`](../nightlife/), [`../civic/`](../civic/README.md), [`../home/`](../home/README.md), and the shop, food and sport rooms in [`../shops/`](../shops/) and [`../activities/`](../activities/).
