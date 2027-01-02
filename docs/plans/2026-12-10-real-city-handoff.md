# Real city handoff (2026-12-10)

Status: done (merged as PR #768 on 2026-12-13). Later cleanup landed through the `#666` to `#674` issues; `#668`, `#672`, `#673` and `#674` are still open.

Paths since moved (now ...): `src/game/credits.ts` is `src/game/core/credits.ts` (and its test); `src/game/look.ts` is `src/game/avatar/look.ts`; `src/game/fabrics.ts` is `src/game/avatar/fabrics.ts`; `scripts/fetch-fabrics.ts` is `scripts/assets/fetch-fabrics.ts`; `scripts/import-cars.sh` is `scripts/imports/import-cars.sh`; `pulse/Decor.tsx` is `src/client/rooms/nightlife/pulse/Decor.tsx`; `tests/dream-city.spec.ts` is under `e2e/`. `DreamBuildings.tsx`, `FacadeDetail.tsx`, `KitSet.tsx` and `SushiFitout.tsx` no longer exist. `.rc/shot.mjs` and `STEPS-FOR-OWNER.md` are git-excluded.

The owner asked for one thing this session: make Daydaze look like a real
place, Google Street View real, not a game. This branch (`feat/real-city`)
is the result: no PR, no tests, no perf work, by instruction. A later model
takes it through CI, review and cleanup. This file says what was built, what
it costs, and what still looks fake.

References used (Wikimedia Commons, looked at before building): 72 Greene St
SoHo (cast iron: cream paint, repeated column bays, deep reveals, heavy
cornice, fire escapes, storefront columns), 97 Orchard St (orange brick,
stone lintels and sills, black fire escapes, wires), Park Slope brownstones
(stoops, bay windows, railings, trees), Midtown avenues (glass and limestone),
Ocean City boardwalk strip.

## What was built

### Buildings: `src/client/city/buildings/realFacade.ts`, `src/client/city/buildings/RealBuildings.tsx`

The dream-city bodies (`DreamBuildings.tsx`, `FacadeDetail.tsx`) are no
longer mounted; `RealBuildings` replaces them in `CityScene.tsx`. Every one of
the 604 buildings in `layout.ts` gets procedural geometry from a recipe picked
by district, style, height and an id hash:

- `walkup` (tenement streets): brick, stone sills and lintels, recessed
  windows, belt course, cornice, parapet, fire escape on the front, roof
  bulkhead, AC units, a wooden water tower on 45% of them.
- `castiron` (SoHo): painted plaster walls, pilasters between bays, tall
  windows, entablature bands, dentil cornice.
- `brownstone` (Uptown, some Suburbia): sandstone, basement windows, stoop
  with railings up to a recessed parlor door with transom.
- `prewar` (tall masonry): limestone or tan brick, 5 m lobby floor, dentils.
- `tower` (downtown glass): spandrel bands, curtain glass, mullions, crown.
- `loft` (arts district warehouses): factory brick, big industrial windows.
- `beach` (Ocean City): vinyl siding in pastels, balconies with railings on
  every upper floor, shop fronts on the strip.
- `house` (Suburbia): clapboard, shutters, gable roof with eaves and a brick
  chimney.
- `stucco` (fairground, leftovers).

Storefronts (any building with a door or a storefront/club style) get a
bulkhead, piers, inset glass with mullions, a painted sign band in eight
colors, awnings on half the bays, and glazed doors. Party walls between
touching buildings are blank. Window glass is one shader: a dark room, blinds
on a third of windows, curtains on another third, shop shelves with goods
behind storefront glass, rooms that light one by one after dark.

Walls carry no UVs. The wall material samples a `DataArrayTexture` of 25
scanned Poly Haven sets (diffuse 1024, normal and roughness 512) by world
position; the layer and repeat ride in the `aTex` vertex attribute, a
negative repeat turns the projection a quarter for siding. One draw call per
material per 64 m chunk (four materials: walls, glass, metal, paint).

### Light and sky

- AgX tone mapping everywhere (`World.tsx` renderer, `Effects.tsx` composer),
  exposure 1.25.
- By day the city is lit and backed by the Poly Haven
  `kloofendal_48d_partly_cloudy_puresky` panorama (`CityHdri.tsx`), turned so
  its sun roughly matches the shadows; the shader sky dome only mounts after
  dusk. Sky light share cut to 0.04 to 0.16 so the sun leads
  (`hdriDayIntensity`).
- The city sun (`CityScene.tsx`) now casts shadows: a 2048 map over a 180 m
  box that follows the player, bias -0.0008, normal bias 0.3.
  `SUN_NOON_INTENSITY` went from 2.6 to 8. The World's shared key light is a
  0.35 fill in the city instead of a second 2.2 sun.
- A sweep every 90 frames marks every mesh in the city as a shadow caster and
  receiver (buildings, trees, dolls, cars, furniture, the El); surfaces only
  receive; the sky, sea and ground planes are skipped by bounding radius.
- The night-glow emissives on roads, sidewalks and lawns are fully off by day
  (they left a purple cast).

### Ground and street

- Sidewalks: `concrete_pavement_02` (square slabs at 1.5 m), lift lowered.
- Roads: darker asphalt tint; `asphalt_02` kept (the `road_damaged` scan is
  rust-brown, not asphalt).
- Lawn tint muted from neon green to olive.
- Car palette (`src/game/driving/bodies.ts`): whites, silvers, grays, blacks,
  a few dark reds, blues and greens, one taxi yellow.

### Street dressing added this session

- `StreetSigns.tsx`: a green pole with two green blades (canvas atlas of
  names) on the north-east corner of every road-graph intersection; avenues
  numbered by x, streets by z.
- Roll-down security gates (`painted_metal_shutter` layer) on 18% of shop
  bays; porches on suburban houses; projecting bay windows on brownstone
  fronts on the side away from the stoop.
- The El is dark green steel with gray concrete and a dark roof (`ElLine.tsx`).
- Pedestrians wear a street palette (`STREET_COLORS` in
  `src/game/city/crowd/pedestrians.ts`) instead of the wardrobe's bright dyes.
- Night and dusk keys (`src/game/city/weather/daylight.ts`): near-black blue zenith,
  brown sodium glow, warm street-lit ground; the sky dome's far skyline is
  flat-roofed blocks and slabs instead of domes and spires (`CitySky.tsx`).
  The panorama is the backdrop only when `day.sun >= 0.75`; dawn, dusk and
  night use the dome. Daytime fog starts a little closer for haze.

### Trees (agent, `CityTrees.tsx`, `public/models/nature/real-tree-*.glb`)

See the agent's note in `art/nature/real_trees.md` and `docs/assets.md`.

### Meshy hero props (`public/models/meshy/street/`, `MeshyStreet.tsx`)

Nine text-to-3D props (meshy-t2.5 smart topology, PBR refine, 135 credits
in all; task ids in `art/meshy/meshy-tasks.json` under `street-*`): cobra-head
street light (every 28 m down both sides of every road), mast-arm traffic
signal (one per crossing), wire litter basket (two per crossing), newsstand,
hot dog cart and bus shelter (a share of corners, plus the square's stop),
sidewalk shed (in front of 7% of tenement blocks), the rooftop water tank (on the roofs
`waterTowerSpots()` in `realFacade.ts` picks; the painted tower is behind
`MESHY_TANKS`). Each model is normalized at load to its real height, base on
the ground, and drawn as instanced parts (`partsOf` from `CityFurniture`).
A second batch added dumpsters (beside sheds and at a few corners),
siamese standpipes and flat cellar doors along tenement fronts, and six
parked box trucks at the curb (they may overlap the parked-car lane; no
collision). The subway entrance came out as a doorway box and is not
placed (its GLB is kept). 195 credits spent in all; the kit's traffic lights
and their floating signal bulbs are hidden (`CityFurniture.tsx`,
`Traffic.tsx`). The Meshy agent that was meant to do this stalled for two
hours without spending a credit and was stopped.

### Cars (agent, `public/models/cars/`)

Realistic bodies replace the stylized sedan, SUV, hatch, coupe and taxi
(same file names and bucket convention); see `art/cars/` and `docs/assets.md`.

## Assets and credits

Textures (Poly Haven, CC0, fetched at 1024 by
`TEXTURE_SIZE=1024 node --experimental-strip-types scripts/fetch-textures.ts <ids>`):
red_brick_03, brown_brick_02, yellow_brick, painted_brick, white_bricks,
dark_brick_wall, brick_wall_005, worn_brick_wall, factory_brick,
large_sandstone_blocks, sandstone_blocks_05, white_sandstone_blocks_02,
white_stucco, yellow_plaster, grey_plaster_02, blue_plaster_wall,
concrete_panels, precast_concrete_wall, weathered_plank_siding,
white_planks_clean, grey_roof_01, roof_slates_02, road_damaged, clean_asphalt,
asphalt_04, cracked_concrete, concrete_pavement_02, pavement_05. They are in
`docs/assets.md` under the Poly Haven texture rows only if the later model
adds them (not done this session: `docs/assets.md` lists sets by family, check
`src/game/credits.ts` too).

Models and their credits: the trees and Meshy agents recorded theirs in
`docs/assets.md` and `src/game/credits.ts`.

## Screenshots

`docs/screenshots/real-city/`:

- `before-spawn.png`: the dream city at the spawn, before.
- `after-spawn.png`, `after-wide.png`, `after-night-street.png`,
  `after-sidewalk.png`, `after-storefront.png`, `after-boardwalk.png`,
  `after-night-wide.png`, `after-park.png`, `after-avenue-corner.png`,
  `after-corner.png`, `after-wide-props.png`, `after-dusk.png`: after.

More shots from the session (not committed) were taken with `.rc/shot.mjs`
(git-excluded; a Playwright script that runs full Chromium with SwiftShader,
waits for ten frames and a settle, then screenshots a `?cam=` view).

## What still looks fake

- Facade detail is boxes and quads: no window reveals on towers, flat
  cornices, no bay windows on brownstones, fire escapes are boxes (Poly
  Haven's `modular_fire_escape` could replace them), the water tower is
  14-sided paint. Signs are the old label atlas boards.
- No AO or grime baked into the walls beyond a shader streak; no decals
  (graffiti, posters, soot) on the new walls; the old graffiti was tied to
  the dream shader.
- The ground is still flat boxes: no curb cuts, tree pits, gutters, patched
  asphalt decals or manhole variety; crosswalks and manholes come from the
  Quaternius kit.
- The El structure keeps its teal roof and plain concrete.
- Street props are still the low-poly Quaternius/Poly Haven kit (hedges and
  planter bushes are faceted blobs); the Meshy props fill some of that.
- People: the MakeHuman doll is already in; skin, hair and cloth shading were
  not touched. Pedestrian outfits are the fan-look palette.
- The suburb houses have no porches or driveways; Beachside has no
  boardwalk-strip signage beyond the sign boards.
- Night: lit windows are good; street lamps still read as game lamps.

## Performance costs to clean up

- Building chunks: `RealBuildings` builds every chunk within 520 m lazily and
  keeps them (`built` map); nothing is ever freed until the city unmounts.
  Measured with `data-calls`/`data-triangles`: the spawn on the low tier is
  190 draw calls and 729k triangles (budget 300k); a storefront street on
  high 238 calls / 665k; a dusk corner on high 400 calls / 1.44M; the night
  wide view 355 calls / 1.28M. Beach balconies and fire-escape balusters are the
  heavy parts (a box per baluster). No LOD: distant buildings draw every
  reveal and baluster.
- Texture array: 26 layers x (1024^2 diffuse + 2 x 512^2) x 4 bytes, with
  mips about 165 MB of GPU memory, loaded on every tier including low (the
  low tier should get a 256 px array or the old flat facades).
- Sun shadows: a 2048^2 shadow map plus a second depth pass of everything
  within 180 m, on every tier above low. The caster sweep traverses the
  scene every 90 frames.
- The day panorama now loads on every tier above low (it used to load only
  on ultra with reflections): one 1.4 MB HDR.
- Chunk geometry is built on the main thread when the player nears it: a
  dense chunk takes tens of milliseconds.
- The sky dome unmounts by day; the `CitySky` shader still compiles.
- `src/game/credits.test.ts` fails: the new Meshy rows in `docs/assets.md`
  and `src/game/credits.ts` do not match exactly (quotes or backticks in the
  "used for" text); the Poly Haven texture rows match.
- `SUN_NOON_INTENSITY` and `hdriDayIntensity` have tests in
  `src/game/city/weather/daylight.test.ts` that may now fail; the credits test and
  `budget.test.ts` likely fail too (never run this session).

## Session two (same day, after the first handoff)

Built on top of the above, all pushed to `feat/real-city`:

- Meshy batch three (17 props, 255 credits) and four (9 props, 135
  credits), all in `public/models/meshy/street/` and placed by
  `MeshyStreet.tsx`: steam stacks in the curb lane, garbage-bag piles with
  pigeons along tenement fronts, postal boxes, Wi-Fi kiosks, bike docks and
  racks, fire alarm boxes, delivery e-bikes, food trucks, traffic drums and
  jersey barriers at the sidewalk sheds, suburban mailboxes and driveway
  hoops, halal carts, fruit stands, newspaper boxes, vendor tables, bus stop
  signs, rooftop HVAC units and dish clusters (`roofSpots()`), and the
  beach's lifeguard stands and umbrellas (the kit's `lifeguard`,
  `umbrella-*` and `chaise` kinds are hidden in `CityFurniture.tsx`). The
  Meshy hydrant is unused (the greenery agent placed Poly Haven's scan).
- Window air conditioners and fire escapes are Meshy modules hung on the
  facades: `buildingGeometry(b, out)` collects `Attachments` while a chunk
  builds, `RealBuildings` publishes them in the `facadeProps` store, and the
  `live` props in `MeshyStreet.tsx` re-instance when it grows (capacity
  8000 each; the spawn's 520 m already hangs 5052 units and 426 landings).
  The painted boxes are behind `MESHY_AC` / `MESHY_ESCAPES`.
- Night on the high tier was as bright as dusk: the panoramas' sun and
  street lamps (HDR values in the thousands) reflected off the glass and the
  bloom's mipmap blur spread them into a haze over the whole frame.
  `CityHdri.tsx` now clamps the panorama (12 at night, 60 by day) before
  the prefiltered map is built; the real-city glass reflection strength is
  1.5 (was 3.5); the city's bloom is 15% by day and 40% at night with a
  raised threshold and a 0.5 radius (`Effects.tsx`). The moon is 0.1 (was
  0.38), the night sky light 0.45 (was 1.4), the night panorama 0.06, and
  the World's fill fades with the sun. Car lamps carry a per-instance
  `aLit` flag so parked cars stay dark; traffic passes `lit`.
- Iron tree guards (`TreePits.tsx`) and yellow curb ramps at every crossing
  corner (`CurbRamps.tsx`).
- Street View pass: regulation signs (`RegulationSigns.tsx`: NO PARKING,
  NO STANDING, ONE WAY, speed limit, street cleaning, bus stop plates every
  26 m down both curbs of every road, a canvas atlas), wear marks along
  every road edge (`roadWear()` in `src/game/city/buildings/wear.ts`, drawn by
  `AvenueWear` with a per-mark yaw: tracks, gutter smears, oil at the
  parking lanes, patches, drains, covers), lighter asphalt (`#58585b`),
  darker sidewalks (`SIDEWALK_LIFT` 0.82), dark gray venue boards, and the
  El trestle detailed with girder flanges, stiffeners every 2.5 m, floor
  beams under the deck and column caps and base plates (`elBoxes()`).
- Photographed shop interiors: ten CC0 Wikimedia Commons photos center
  cropped into `public/textures/shop-interiors.jpg` (5x2 cells of 512,
  built by Blender's Python from the 1280 px thumbnails, credited in
  `docs/assets.md`); the real-city glass shader shows one cell per shop bay
  (`uShops`, cell by bay hash) instead of the procedural shelves, 30%
  emissive by day, 1.4 at night.
- Grime baked into the wall shader: `aTex` is now vec3 with the building's
  roof height, so the shader darkens a 2.2 m soot band under the top, a
  3 m foot band (0.58), rain streaks strongest below the top, and
  mid-scale dirt blotches.
- The school bus is the Quaternius one again (the Sketchfab "Flatout 2"
  bus was dropped as a probable rip); its rows, layout and lamps reverted.
- Street people (`dollpose` agent): the fidget idle pool gains the
  weight-on-one-leg, looking-aside and legs-crossed stances and the phone
  pool the standing call (`src/game/dance/idlePlan.ts`); chat group members
  get a stable facing offset of up to 20 degrees and a slight lean
  (`src/client/rooms/shared/ChatGroup.tsx`); pedestrians draw from twelve
  natural hair shades (`src/game/city/crowd/pedestrians.ts`, with a test). Hair
  shading already had alpha-tested double-sided cards, a Kajiya-Kay shine
  and baked root-to-tip tint, so it was left alone; neither the agent nor
  this session caught a chat group close enough on camera to judge the new
  stances visually.
- Hair (`hairMaterial` / `hairShine` in `HumanDoll.tsx`): dyes under 10%
  lightness are lifted to a dark warm brown (HSL 0.07 / 0.38 / 0.085), so
  black hair shows strands and bands in daylight instead of a solid cap;
  the colored shine band is 0.42 (was 0.22), the white glint 0.1 with a
  higher floor on dark hair, strand cards are roughness 0.5, and a rim of
  the hair's own color scatters at the silhouette. Judged on close shots of
  long-straight and mid-wavy on the player: reads as real dark brown hair.
- Low-tier budget test after all this: 306k to 321k triangles at its worst
  spots against the 300k cap (`budget.test.ts`, four assertions), on top
  of the park-gate 292k noted above.
- Shop names on every storefront's sign band: a fifth facade group (`sign`)
  reads a canvas atlas of 56 handwritten trades (`SIGN_TEXTS`), dark on a
  tinted white board or tinted letters on black, lit after dark.
- Flyers and spray tags: a sixth group (`decal`) pastes posters (handwritten
  flyer copy) and tags on roll-down gates and between the ground-floor
  windows of walk-up, loft and cast-iron side walls.
- Shop windows are mostly reflection by day (darker interior, 12% day
  emissive), bright after dark.
- Parked cars line both curbs of every road (`parkedCars()` walks
  `ROAD_EDGES`, 7.2 m spacing, 30% gaps, civilian `PARKED_MIX`).
- No daytime bloom glare: `Effects.tsx` scales the city's bloom with the
  neon (15% by day, threshold raised); car lamps idle at `lampGain` 0.15
  by day; paint roughness 0.32, lens roughness 0.5.
- Dune grass is knee-high in clumps of five.
- Agents (their reports came late; the files are committed):
  - `cars2`: sports (Saba V12 '95), cop (Illinois '90 Police cruiser) and
    ambulance (Shvan '92), all Daniel Zhabotinsky, Sketchfab CC-BY 4.0, 3.4k
    to 5.4k near tris, lo under 1k; the school bus is "Flatout 2 School Bus"
    by Nitrodax777, listed CC-BY but named after a commercial game, so it is
    probably a rip: an owner decision is logged in `STEPS-FOR-OWNER.md`
    (restore the Quaternius bus from main if rejected). The bus lo twin is
    1185 tris, the bus has no black stripes, the ambulance's red stripes
    are sawtooth up close, cop and bus were never checked in-game, and
    `scripts/import-cars.sh` no longer covers any Sketchfab body.
  - `greenery`: Poly Haven CC0 Anthurium Botany 01 (hedge row of three and
    the planter plants), Planter Box 01 and Fire Hydrant (0.75 m, new far
    twin, `hydrant: 14` in the far-twin table); hedge 3031 / 454 tris,
    planter 1897 / 589, hydrant 1492 / 636. Variation is baked into one
    row per model; the park's hedges and the garden room's scale were not
    checked.
  - `dollskin`: skin base roughness 0.85 (effective 0.40 to 0.58), hair
    roughness 0.6 / 0.55, cloth 0.8, subsurface wrap 0.32 on red. Judged on
    two face close-ups only: skin reads as skin, hair is still a little gray
    with no root-to-tip tint, other skin tones unchecked.

Screenshots: `docs/screenshots/real-city/session2-*.png` (crossing,
side street with parked cars, shop signs by day and night, beach, the wide
El view, decals, a venue sign, the avenue after the glare fix).

Costs added this session (for the cleanup model):

- 26 more Meshy GLBs (0.07 to 0.35 MB each, meshopt + webp) preloaded at
  startup by `MeshyStreet`; pigeons (139 instances) and bags (103) are the
  biggest instance counts; the live AC and fire-escape props allocate
  6000-instance buffers per part.
- Two more canvas atlases (signs 1024x7168, decals 2048x1024) and two more
  draw calls per chunk (six material groups).
- The low tier at the downtown side street (x -64, z -100) reports about
  360 draw calls and 6 to 7 million triangles with everything above in
  place: the live AC units (5000+ instances) and fire escapes, the Meshy
  props drawn citywide with no range cut, the facade chunks within 520 m,
  and the parked cars. Done since: the facade radius is 192 m on the low
  tier (`RealBuildings.RADIUS`) and every `MeshyStreet` prop, the live AC
  units and fire escapes included, draws within 60 m there (`LOW_RANGE`),
  which took the beach from 0.38 to 3.1 fps in headless SwiftShader (main:
  4.3). Still open: lighter twins for the Meshy props (1.5k to 7k triangles
  each), and `src/game/city/budget.ts` does not price them, so the budget
  test never saw the 2.9M triangles.
- 927 parked cars citywide (range-limited by `PARKED_RANGE`); the low-tier
  park-gate budget test reads about 292k against its 270k cap with the
  agents' new models in place (it was not checked before their edits).
- `src/game/city/weather/daylight.test.ts` passes with the new `lampGain`; the
  credits test passes again (backticks stripped from the Meshy rows).

### Dolls: hair, fabrics, fit (agents, same session)

- **Hair roots** (`art/doll/blender/hair_roots.py`, `test_hair_roots.py`):
  every style gets a scalp cap fitted to the head (`*_roots_cap` material,
  textured, matte) under its strands, with baby hairs along the hairline, so
  the hair grows out of the head instead of floating over it. The cap adds
  about 135 triangles to each `-lo` file (budget rows updated).
- **18 new styles** (`HAIR_STYLES` in `src/game/look.ts`): italian-bob,
  french-bob, butterfly, wolf-cut, bixie, collarbone-lob, claw-clip,
  messy-top-bun, low-bun, slick-pony, half-up-pony, two-braids, short-curls,
  curtains, messy-fringe, ivy-league, short-locs, man-bun. Built with
  `doll_hair.py` / `strands.py` from reference cuts; the French bob is a
  community MakeHuman asset pinned through `pin_community.py` with
  `PIN_INTO=hair` into `src/hair-community.json`. Closet tiles in
  `public/closet/hair-*.webp`. Two rigs each (`-m` files).
- **Hair in sun** (`hairMaterial` / `hairShine` in `HumanDoll.tsx`): the city
  sun is intensity 8, which silvered near-black hair and ringed curl tips
  white. The stock highlight and both shine lobes now ride the strand
  texture's fibers (a card no longer shines as one sheet), grazing
  reflectance is 0.2, roughness 0.72, and dark dyes lift to HSL
  (0.07, 0.6, 0.08). `docs/screenshots/real-city/session2-hair-sun.png` is
  the result; `session2-hairline.png` the scalp cap. Untested: blonde and
  dyed colors under the same sun, and the night look after this change.
- **Fabrics** (`src/game/fabrics.ts`, `fabricTextures.ts`,
  `public/textures/fabrics/`, `scripts/fetch-fabrics.ts`): 17 fabric ids
  (denim, cotton, knit, plaid, tweed, terry, leather, satin, corduroy, lace,
  stripes, polka, gingham, camo, tiedye, houndstooth, floral); six are
  downloaded CC0 textures (ambientCG, credited), the rest are canvas
  patterns. Wear code is `id#color~fabric`; `WardrobePicker.tsx` offers
  them as text chips, not swatches. Only denim, cotton, plaid, satin,
  stripes, polka, gingham and corduroy were looked at in a shot.
- **Blender MCP** (`scripts/blender-mcp.sh`, `.mcp.json`, TOOLS.md): the
  official Blender Lab server over a headless Blender 5.3 on port 9877, in a
  uv venv under `~/.local/share/blender-mcp-official/`. Registered for
  Claude, Codex, opencode and Antigravity; not yet used for any asset.
- **Fit** (`doll_outfits.py`, `test_outfits.py`, commit "fit skirts,
  trousers and outerwear to the body"): skirt waistbands hug the skin and
  rise at the back, dress skirts press in under their bodice, outerwear
  below the waist hangs from the hips' convex outline instead of wrapping
  each thigh, skirts and wide trousers under a coat are taken in to its
  hem, cloth over a shoe clears it or tucks in whole. Every body, bottom,
  dress, legwear and outer GLB was rebuilt (tops were not touched). Still
  wrong: wide-leg trousers show through a long cardigan in patches at the
  thighs (the agent's `after2-cardigan-wideleg` shot); not every garment
  was looked at.
- **Fabric tiling** (`fabricMapsFor` in `fabricTextures.ts`): fabrics were
  tiled per UV unit and every community garment packs its UVs at its own
  scale, so a check was three times bigger on jeans than on a tee. The
  repeat now scales by the garment's measured meters per UV unit (tuned on
  the tee, `REFERENCE_SCALE`). Houndstooth is drawn from the real weave.
  23 procedurally built garments (sundress, sequin gown, bike shorts,
  cargos, track pants, tube top, bandeau, corset, baby tee, hoodies, fur,
  swimwear, socks, tights) have no UVs at all, so a fabric shows nothing on
  them; the `moreclothes` agent was asked to unwrap them.
- Costs: the low-tier budget test reads 306k to 321k at the three
  over-budget spots and 316k at the park gate (270k cap); each pedestrian
  carries a scalp cap now. The fit rebuild rewrote every body and garment
  GLB (sizes in that commit).

## Session three (2026-12-12)

- **Blender trim kit** (`art/city/trim_kit.py`, built with `art/lib/blender`
  parts, exported through `export_pipeline.export_glb`): a 1 m classical
  cornice module (160 tris), a walk-up street door (264), a brownstone
  parlor door (528) and an 11 m utility pole. `realFacade.corniceSpots()`
  and `doorSpots()` place the first three; `src/game/city/street/poles.ts` places
  the poles every 36 m on the right-hand sidewalk of streets 10 m wide or
  narrower and strings four wires a span (`Wires.tsx`, one merged mesh).
  `MeshyStreet` gained `range` (spots within N m of the player, re-picked
  after a quarter of the range) and `highOnly`; all four kit props use
  both except the poles, which are few. Not yet seen in a shot: local
  Chromium timed out under the agents' load; the CI gallery runs cover it.
- **Light**: daytime panorama intensity 0.15 + 1.05 sun (1.2 at noon,
  about a seventh of the sun, up from 0.16) so shadowed facades read;
  a 3.5% film grain in the city; worn road paint (`wornPaint` in
  `meshes.ts`: noise chips the lane and crosswalk paint, asphalt shows).
- **Venue boards**: `dressing.ts` no longer adds a second board over
  `plan.ts`'s door sign. The door sign's own label still did not read in
  a shot (the board is charcoal `#2a2a2c`, the label the venue color);
  unresolved: find why the label plane shows nothing by day.
- **Doll**: hair roots and 18 styles, sun shading, fabric tiling by UV
  density, the fit rework, 41 fitted community garments and UVs on the
  built garments (see the commits of 2026-12-11 and -12).
- **Agents in flight at the time of writing**: gas stations, awnings,
  clothes batch 2, pedestrian variety, the room reference pack, and the
  walk-in shells for the seven food shops (#665). Their reports land in
  the commits that follow.
- **Rooms program**: `docs/plans/2026-12-12-rooms-realism-plan.md`.
- **Walk-in shells (#665)**, landed 2026-12-12: `src/game/city/buildings/walkIns.ts`
  (placement registry), `walkInShells.ts`, `WalkInShells.tsx`; the seven
  food shops are entered through real doorways, the infill regenerated
  around their deeper lots (84 filler buildings moved). Interiors are
  still bare grey shells: #666 to #674. Every venue's own name is now on
  its facade sign band (atlas 1024 by 10,944) and `plan.ts` no longer
  draws the charcoal door board that read as a blank slab.
- **Gas stations, awnings, pedestrians, shrubs, clothes batch 2**: see the
  commits of 2026-12-12; each agent's "still wrong" list is in its commit
  message or here: gas dispensers keep the model's red band; the facade
  awning cloth has no weave; shrub far twins look torn up close; the
  coveralls and tee-and-shorts textures have blotches; the far crowd past
  the nearest dolls is baked from four looks.
- **Rooms, Track B waves 1 to 3** (commits `24aadefe`, `1ba1d809`,
  `12e3febc`, `afafcbd4`): four Filipino food rooms, ramen, sushi, bistro,
  patisserie, and the four clubs rebuilt from the reference pack on the
  shared helpers in `src/client/rooms/food/real/` and
  `src/client/rooms/real/bar.ts`. Gallery check (run 48994744116): the
  turo-turo steam counter, sushi slat wall and belt, bistro penny tile and
  banquette all read as real rooms. Still wrong: the turo-turo back wall is
  flat mustard with a floating oven block; sushi stools are oversized;
  bistro bar-back bottles are generic toiletry shapes; the food rooms are
  2.7 to 2.8 m tall inside a 3.6 m walk-in shell (per-venue shell heights
  are #669's job); `food/FoodRoom.tsx`, `SushiFitout.tsx` and `KitSet.tsx`
  keep a dead Japanese branch; `src/client/rooms/README.md` predates the
  rebuilds. The clubs commit first deleted `pulse/Decor.tsx`, which the
  roller rink and candy store still import; restored in `afafcbd4`.
- **Rooms, waves 4 to 9, and the walk-in interiors** (2026-12-12 afternoon,
  commits `2d9eb185` to `040ff995`): shops (florist, bookshop, vinyl, video,
  thrift, bodega, surf, Sugar Rush, salon, piercing, pottery, gallery,
  dealership, Galleria, museum, Green Haze), the big-lot food rooms
  (`food/wave3/Hall.tsx`: Kamayan Hall, Espresso Lab, Skate-Up Diner, Lune)
  and bars wave 2 (Back Room, Cellar 214, Coconut Grove, Midnight Horn), all
  on `rooms/real/shop.ts`, `ShopSet.tsx` and `real/bar.ts`. The walk-in
  interiors (#669, `2917da30`): World hands CityScene a `renderRoom` from
  its SCENES table, `WalkInInteriors.tsx` mounts the nearest two rooms
  within 60 m at the registry's origin and yaw, `shared/embedded.ts` strips
  a room's own sky, mirror floor, exit pads and greeting; seats move with
  the room (`walkInSeats.ts`); `?interiors=0` empties the shells. Found in
  the gallery and fixed the same day: the high tier always drew the mirror
  floor, so every shop read flooded (`Floor` `matte` prop, `d9b24fe6`,
  `14c16543`, `65e84b96`); thrift garments were colored cards (`1b949f03`).
  Still wrong: the Blowout Bar is three chairs on an empty floor; Cellar
  214's hex tile dots read as holes; by day the storefront glass reads as
  open holes and at night the interior glow is faint (#667, in flight); the
  Ube sidewalk is 320 draw calls on the low tier before any room mounts
  (#666); the park shot still shows the old lawn (agent in flight).
- **Wrap-up for PR #768** (2026-12-12 evening). The owner asked to merge and
  continue later. Landed after the room waves: sport waves 1 to 3, the water
  rooms (`shared/seaWater.ts`, `shared/DaySky.tsx`), the civic rooms
  (`real/civic.ts`), the Galleria second pass, the rival pose fix in
  `shared/Opponent.tsx` and vinyl paintball bunkers. The merge gate needed
  real fixes, not cap bumps: the El's plate-girder detail had quadrupled its
  low-tier cost at every spot, so `elBoxes(gaps, detail)` skips it on the low
  tier; parked cars draw to 50 m on the low tier (the parking generator now
  lines every street, 917 cars from 408); and on the low tier NPC dolls keep
  their low twins at any distance (`LOW_TIER_FAR = 0` in HumanDoll), which
  the budget estimator had already assumed for vendors. Worst low-tier views
  after: downtown 270.6k, overview 282.5k, park gate 247.6k (guard 270k).
  Knip and spelling are clean; the pruner keeps still `tuck_*` keys.
  **Left for later:** sport wave 4 (boardwalk-arcade, drive-in, speedway,
  amusement-park); #670 beyond what landed; #666 and #674; a tree line at the
  park edge; the Marquise's day skyline; the Galleria mannequins as dolls;
  blocky NPCs up close on the low tier if the owner minds. Gallery tokens for
  the 73-shot run are the `name=...&room=...` lines in the session's shot
  list; rebuild them from the room ids if needed.
- **Gate fixes after the first CI runs** (commit `15d4306c`): the real
  facades were built for every chunk within 520 m on every tier, so the low
  tier drew the whole city's facades (the walk-in agent measured 5.3M
  triangles at Ube) and SwiftShader frames ran long enough that the
  walk-style browser test never saw the hurry; `RADIUS` in
  `RealBuildings.tsx` is now `{ low: 192, high: 520 }`. The old architecture
  component had set `data-architecture` and `data-architecture-metal`, which
  `scripts/shots/screenshots.ts`'s `cityReady` and the browser specs wait on; the
  branch stopped rendering it days ago, so every PR city shot timed out.
  `RealBuildings` sets both flags now and `CityScene` publishes the current
  walk-in as `data-walk-in`. `tests/dream-city.spec.ts` tests the real city
  instead of the deleted copper, landmark and occlusion assets, and
  `realFacade.test.ts` builds every facade (coverage back over 96%). Open:
  the low tier still shows no building past 192 m where the fog is thin; a
  far stand-in (the plan boxes, or a coarse facade without decals) is the
  next step for #666. Done for #797: `src/game/city/crowd/standIn.ts` extrudes
  every footprint, `src/client/city/crowd/farStandIn.ts` merges them per 320 m
  sector (8 draw calls of 6,040 triangles total, frustum-culled) with recipe
  colors baked with directional shading on a single-texture `MeshBasicMaterial`
  that swaps to a lit-window tile at night, and `RealBuildings` hides the chunks
  whose real facades stand (low tier only; `lowTierCost` prices it as `standIn`).
- **Last two red browser tests** (2026-12-13 morning). The fishing-and-
  driving timeout was not the traffic clock: the Meshy street props had no
  draw range on the low tier (296 cobra lights x 2,915 triangles; 2.9M
  triangles a frame at the beach against 66k on `main`), 0.38 fps in headless
  SwiftShader, and `lowTierCost` never priced them (#772). One `LOW_RANGE`
  of 60 m for every prop on the low tier, the live AC units and fire escapes
  included, brought the beach to 3.1 fps (`main` 4.3). The Velvet Room
  walk-in spec now loads inside and outside the footprint and asserts
  `data-walk-in` instead of key-walking (her facing decides where a key
  takes her). Then Dog-Ear Books' seat test stuck: the click-to-walk to the
  nearer armchair met the front table's corner on the diagonal, where both
  axis slides of `shortStep` (`src/game/area.ts`) are blocked, so she stood
  still; the step is now also tried turned 45 and 90 degrees either way
  (`area.test.ts` "rounds it"). Measuring recipe that found both: a script
  inside the repo launching full Chromium (`channel: "chromium"`, the
  swiftshader args) against a dev server, counting `requestAnimationFrame`
  for 20 s after `data-frames` 10, then `__dd.gl.info` and a traverse of
  `__dd.scene` for InstancedMesh `count x triangles`; run the same page on a
  `main` dev server to compare. A shard also hit `playwright.yml`'s 45 min
  job cap seconds after its last test on a slow runner; a rerun passed.
