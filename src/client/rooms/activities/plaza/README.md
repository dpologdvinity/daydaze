# src/client/rooms/activities/plaza

The Plaza. The evening street scene with five shopfronts (only the Velvet Room is open), a curb, string lights and gates to the Amusement and Water Parks. Rules and data live in `src/game/`; this folder is the thin client side (3D scene pieces, panels, session state). The room component `../Plaza.tsx` composes it, and shared building blocks come from [`../../shared/`](../../shared/README.md).

## Files

| File                | What it does                                                       |
| ------------------- | ------------------------------------------------------------------ |
| `layout.ts`         | Measurements and the shopfront list shared by scene and tests      |
| `Storefronts.tsx`   | Facades, windows, doors and signs                                  |
| `BarFront.tsx`      | The bar's neon and counter glassware (alcohol imagery at 18+ only) |
| `barFrontParts.ts`  | Which bar-front parts show at each age tier                        |
| `Street.tsx`        | Sidewalk, curb, road and benches                                   |
| `StreetKit.tsx`     | Curbside street furniture                                          |
| `StringLights.tsx`  | Sagging festoon lights                                             |
| `Palms.tsx`         | The eight palms as batched parts                                   |
| `Sky.tsx`           | Night sky dome with city glow                                      |
| `AmusementGate.tsx` | Carnival gate to the Amusement Park                                |
