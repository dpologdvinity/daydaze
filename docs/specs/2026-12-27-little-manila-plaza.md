# Little Manila plaza and performance nook

Status: implemented (Slice 1 PR #1617, Slice 2 PR #1718 / lives in `src/game/city/street/meshyDecor.ts`, `src/game/city/events/littleManilaPlaza.ts`)

Owner decision (2026-12-21, issue #1024, replacing #902): build a small
Little Manila plaza with a performance nook and place the two archived
heritage Meshy pieces in it. This spec defines the site, clearances, paving, furniture, festival
lighting, stage dressing and walkable routes for both Slice 1 (asset
registration and Meshy decor placement) and Slice 2 (paving surface,
seating, greenery, curbs, capiz string lights, night glow pools and
`BandShell.tsx`-inspired acoustic stage dressing).

## Look and intent

Per `docs/VISION.md` and `docs/specs/2026-11-14-dream-city.md`, Little Manila
keeps heritage architecture and festival-like warmth. The plaza sits on the
south side of the main avenue, opening directly off the sidewalk so players
walking west from Downtown or east from the Little Manila cross street
discover the glowing capiz luminaire first, with the mango-leaf bandstand
framing the performance nook behind it.

## Site coordinates

All coordinates are city meters in Little Manila (`neighborhoodAt(p) ===
"little-manila"`, i.e., `x < -192`, `z` in `[-192, 192]`).

- **Plaza lot:** `x: -216..-193` (23 m wide), `z: 11..38` (27 m deep),
  registered as a `kind: "square"` surface in `CITY_SURFACES` so it meets
  the south avenue sidewalk (`z: 7..11`) flush at `y = 0.14` (`PLAZA_Y`).
- **Gathering forecourt:** `x: -215..-194`, `z: 11..25` (open directly to the
  avenue's south sidewalk across the entire width, accented by a limestone
  runner and capiz diamond inlay).
- **Performance nook:** centered at `[-204, 0.14, 29]`, covered by the
  mango-leaf bandstand (`6.0 × 5.261 × 5.996 m`, `x: -207..-201`,
  `z: 26..32`) over an octagonal terracotta, jade and brass mosaic medallion.

### Clearances from existing city features

| Feature                                           | Bounds / position                                               | Clearance from plaza / pieces                                  |
| ------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------- |
| `manila-6` (`HALO-HALO`)                          | `x: -243..-217, z: 14..38`                                      | 1 m east of wall to plaza; 10 m to bandstand; 7 m to luminaire |
| `museum` (`MUSEO`), door `[-262, 12.5]`           | `x: -273..-251, z: 14..38`                                      | 46 m west of plaza                                             |
| `glass-tower` (`downtown`)                        | `x: -184..-146, z: 14..52`                                      | 9 m east of plaza; 17 m east of bandstand                      |
| `infill-178`                                      | `x: -215.5..-194, z: 40..65.3`                                  | 2 m south alley gap (`z: 38..40`); 8 m south of bandstand      |
| Avenue south sidewalk                             | `z: 7..11` (`z: 11..14` open verge)                             | Continuous entry across full plaza width                       |
| Nearest street furniture                          | `litter-basket` `[-201.8, 8.6]`, `mast-signal` `[-201.0, -9.0]` | 2.2 m east of bandstand centerline (`x = -204`)                |
| `food-purple-pandesal`                            | `x: -310..-302, z: 61.6..70.2`                                  | Over 90 m west-southwest                                       |
| `food-halo-halo-haus`                             | `x: -310..-302, z: 131.1..139.7`                                | Over 100 m southwest                                           |
| East District food street decor (`meshyDecor.ts`) | `x: -310, z: 52.9..58.1`                                        | Over 100 m west-southwest                                      |

### Alternatives considered

- **Little Manila food street (`x = -310`):** continuous storefronts from
  `z = 46..152.7`; no open plaza lot without displacing venues.
- **`MUSEO` / `HALO-HALO` passage (`x = -251..-243`):** only 8 m wide and
  already occupied by `museo-terrace-sundial` (`[-247, 0, 20]`).
- **North avenue lot (`x = -219..-193, z = -38..-14`):** open and viable,
  but the south lot keeps stronger pedestrian continuity with `HALO-HALO`
  and `MUSEO`.
- **Back-block lots (`[-240..-210, -70]`, `[-444..-394, 120]`):** off the
  main avenue with poor sightlines for arrival discovery.

## Slice 1 placement (`src/game/city/street/meshyDecor.ts`)

| Piece id                              | Model                                 | Position `[x, y, z]`   | Scale / yaw                                      | Reach (low / high) | Solid footprint                                         |
| ------------------------------------- | ------------------------------------- | ---------------------- | ------------------------------------------------ | ------------------ | ------------------------------------------------------- |
| `little-manila-mango-leaf-bandstand`  | `little-manila-mango-leaf-bandstand`  | `[-204, 0.14, 29]`     | `1` / `0` rad (wide front bay faces `-z` avenue) | `60 m` / `140 m`   | 6 post discs (`r = 0.34 m`), interior and all bays open |
| `little-manila-plaza-capiz-luminaire` | `little-manila-plaza-capiz-luminaire` | `[-209.5, 0.14, 20.5]` | `1` / `Math.PI` rad (faces `-z` avenue)          | `60 m` / `140 m`   | 1 base disc (`r = 0.48 m`)                              |

The bandstand's two front posts sit at local `(-1.87, -1.62)` and
`(1.89, -1.64)`, giving a 3.77 m center-to-center (about 3.09 m clear)
opening facing the avenue gathering area. The remaining five bays are each
at least 1.1 m clear between posts, so the doll (`r = 0.35 m`) walks freely
into the nook and back out to the sidewalk.

The capiz luminaire ships with a baked emissive map (`Material_0`), so it
lights itself at night without an extra `glow` override.

### Low-tier render impact

Both pieces together add **18,028 triangles** (10,500 + 7,528) and
**3 draw calls** (1 + 2), culled outside 60 m on the low tier (140 m on
high). They are over 200 m west of Downtown spawn, so spawn and other
district budgets are unchanged.

## Walkable route checks

Slice 1 verifies with the radius-aware walker (`stepInArea(CITY_AREA, ...)`)
in `src/game/city/street/meshyDecor.test.ts`:

1. Avenue sidewalk `[-204, 9]` south into the gathering forecourt
   `[-204, 21]`, through the bandstand front bay into `[-204, 29]`, and
   back to `[-204, 9]`.
2. Sidewalk `[-212, 9]` east-south around the capiz luminaire
   `[-209.5, 20.5]` into `[-204, 21]`.
3. Sidewalk `[-196, 9]` west-south into the plaza `[-200, 24]`.
4. Luminaire base and all six bandstand post centers are solid; the
   bandstand center and ground just outside the luminaire base are clear.

## Slice 2 additions (`src/game/city/events/littleManilaPlaza.ts`, `src/client/city/events/LittleManilaPlaza.tsx`)

- **Ground surface and curbs:** `CITY_SURFACES` square at `x: -216..-193, z: 11..38`
  (`y = 0.14`), framed by batched terracotta border inlays, a limestone runner,
  a forecourt diamond inlay, an octagonal bandstand mosaic medallion, and low
  masonry curbs on the west, east and south sides with jade and brass corner caps.
- **Seating and greenery (`PLAZA_FURNITURE` in `FURNITURE`):** 3 benches angled
  toward the bandstand nook (6 interactive sittable seats in `CITY_ALL_SEATS`),
  4 planters (`planter-lo.glb` on low tier), 2 flower boxes (`flower-box-lo.glb`
  on low tier) and 4 corner palms (`palm.glb` / `palm-2.glb`), all at `y = 0.14`.
- **Festival lighting (0 extra real lights):** 4 slim bronze corner poles
  (`PLAZA_POLE_BLOCKERS` in `BASE_SOLIDS`), 4 perimeter sagging wires with
  swaying instanced capiz lanterns (`>= 3.5 m` clearance above paving), and two
  additive night glow pools under the luminaire and bandstand modulated by
  `useDaylight()`.
- **Acoustic stage dressing:** drum kit (`band-drum.glb`) and 2 music stands
  (`band-stand.glb`) placed along the rear arc behind `[-204, 29]`, grounded
  with `fitOf(scene).floor`, streamed via `usePreloadNear` inside `Suspense`
  and `AssetSlot`. The existing Uptown park `BandShell` music event is unchanged.
- **Low-tier streaming:** culled outside 70 m (120 m high tier). Merged static
  architecture adds 1 draw call, perimeter wires + lanterns add 2 draw calls,
  night glow pools add 2 draw calls when `neon > 0.05`, and stage props add
  4 instanced primitives (~4,056 tris). Benches, planters, flower boxes and
  palms share `CityFurniture.tsx`'s existing instanced meshes.
