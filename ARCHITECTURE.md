# Architecture

Daydaze is a browser game: a Vite + React Three Fiber client, with game rules
kept as pure TypeScript, and an optional online layer on a Cloudflare Worker.
This page is the map. Product decisions live in [docs/VISION.md](docs/VISION.md),
the threat model in [docs/guides/security.md](docs/guides/security.md), deployment in
[docs/guides/deploy.md](docs/guides/deploy.md), and what to build next in
[docs/plans/2026-10-23-next-steps.md](docs/plans/2026-10-23-next-steps.md).

## The layers

```text
 browser                                              Cloudflare
┌──────────────────────────────────────────────┐    ┌──────────────────────────┐
│ src/client   React + R3F: scenes, HUD, input │    │ server/src/worker        │
│      │ uses                                  │    │   index.ts  /api routes  │
│      ▼                                       │    │   RoomInstance (DO)      │
│ src/game     pure rules: rooms, games, saves │◄───┤   Directory (DO)         │
│ src/audio    procedural Web Audio            │    │   RateLimiter (DO)       │
│ src/net      protocol + online client ───────┼───►│ server/src  pure cores   │
└──────────────────────────────────────────────┘ ws │   roomCore, routes, ...  │
                                                 api│ D1: users, saves, friends│
                                                    └──────────────────────────┘
```

The rule that holds it together: **logic lives in `src/game` (and the pure
`server/src` cores), with Node tests; React and three.js stay in
`src/client`, and only draw and wire things up.** Nothing in `src/game`
imports React or three.js. The server imports the same game modules (room
floors, looks, saves, chat effects) so both sides agree on the rules. `npm run lint:deps` (dependency-cruiser, config in
`.dependency-cruiser.cjs`) enforces these layers mechanically.

## Client (`src/client`)

- `main.tsx` mounts `App.tsx`, which owns the save (in `localStorage`, loaded
  through `loadSave`), the current room, mood and dance, and the HUD.
- `ui/menus/Onboarding.tsx` is the first-visit walkthrough (name, one of
  `STARTER_LOOKS` or the closet, walking, the city map, the games). It shows
  until the save's `onboarded` flag is set; a stored save from before the
  flag loads as onboarded, so only brand-new players see it. Browser tests
  seed the flag in a `beforeEach` (the walkthrough's own tests use a fresh
  context).
- `world/World.tsx` is the R3F canvas. It lazy-loads one scene per room from
  the `SCENES` table and renders the player (`PlayerController.tsx`), the
  camera (`CameraRig.tsx`, with a shot per room), seats and effects. The
  canvas mirrors state into `data-*` attributes (`data-frames`,
  `data-calls`, `data-triangles`, per-room ones) for the browser tests.
- `rooms/` holds each room's scene (grouped under `activities/`, `civic/`,
  `home/`, `nightlife/`, `shops/` and `water/`) and its game sessions. A game is
  a pure engine in `src/game/minigames/<game>.ts`, a small store-backed session
  (`rooms/shared/store.ts`, `createStore`), and a panel. `ui/panels/RoomPanels.tsx`
  maps rooms to their panels; rooms with several games get tabs.
  In-world games build on `rooms/shared/game3d/`: `Ball`, `Splash` /
  `SandPuff` / `Burst` (instanced particles), `ScoreCard`, `useGameShot`
  (a camera shot through `cameraHold`) and `useGameClip` (the player's doll
  plays a game clip over the picked mood). `game3d/kit.html` is a dev lab.
- `ui/` is the HUD (grouped under `hud/`, `menus/`, `panels/`, `wardrobe/` and
  `state/`): `ui/hud/Overlay.tsx` (room card, closet, action bars),
  `ui/wardrobe/Dressing.tsx`, the prize card (`ui/state/prizeDesk.ts` → `App`
  grades, pays and records bests and daily challenges), the city map, shops,
  jail.
- `city/` is the streamed open city (mirrored with `src/game/city/` under
  `buildings/`, `crowd/`, `events/`, `park/`, `street/`, `traffic/` and
  `weather/`): chunks, traffic, your car, the fuel stops, the beach net, events
  (fireworks, the Pride parade). The older facade renderers and their pure logic
  (`NycFacades`, `DistrictLots`, `CityHouses`, `FarCity`, `nyc.ts`,
  `districts.ts`, `far.ts`) were deleted when the dream city replaced them.
  Streets are dressed from the same kit (`public/models/street/kit.glb`,
  `scripts/imports/import-street.sh`): `game/city/street/streetPieces.ts` cuts
  the sidewalks back from the cross streets and places corner blocks,
  crosswalks, stop and slow words, double yellow lines, manholes, drains and
  bollards, and `city/street/StreetPieces.tsx` merges them into two meshes
  (paint on the kit's decal atlas, solids in concrete) on every plan reload.
  Block interiors are filled by an infill plan (`game/city/buildings/infill.ts`,
  run at build time by `scripts/assets/gen-infill.ts` into
  `game/city/buildings/infill.generated.ts`; `infill.test.ts` fails when it is
  stale): it finds the gaps (clear of every surface, building and solid, on a
  2 m grid), cuts the big ones into sub-blocks by 6 m service lanes, and builds
  each as two rows of buildings back to back, facing the streets and lanes, with
  a narrow back alley or a pocket yard between (`layout.ts` appends the
  buildings to `BUILDINGS`, so walls, bays, lots and the budget treat them like
  the rest; infill is dressed lightly and drawn out to `INFILL_RANGE`). Small
  gaps, Suburbia and the beach keep one yard (backyard, lot, sand).
  `game/city/buildings/yards.ts` lays out each yard (ground slabs and stripes,
  the props in `public/models/yards/`, cars joining `PARKED_CARS`, trees joining
  the tree spots). Yards are scenery, not floor (walk rules are unchanged). The
  El (`game/city/traffic/el.ts` timetable, `city/traffic/ElLine.tsx` trestle,
  stations and train, `city/traffic/ElRide.tsx` + `city/traffic/ElPanel.tsx`
  fast travel) runs over Main Avenue on the shared clock.
- `avatar/` is the doll: `human/HumanDoll.tsx` loads the Blender-built GLB
  parts, paints the face and plays baked Mixamo clips on the full skeleton
  with an AnimationMixer (`human/anims.ts` loads the core clip file and the
  on-demand packs; `game/dance/clips.ts` picks the clip, `idlePlan.ts` gives
  the player and each NPC their idle rhythm, `transitions.ts` joins sitting
  and standing). The hand-made 13-joint poses in `pose.ts` (built dances, poses for
  two, the toon doll) reach the skeleton through `BuiltPose`. Clothes are one
  model per worn garment; a far doll's low-poly garments merge into one draw
  (`human/mergeGarments.ts`).
- `net/` wires the online session into React (see Online below).

Quality tiers (`world/quality.ts`, `?quality=low|high|ultra`) keep the low tier
under 250 draw calls, 300k triangles and 4 real lights. The tiers are the
presets of the Graphics menu (`ui/menus/GraphicsPanel.tsx`): Performance is low,
Balanced is high, Realistic is ultra, and Auto starts on Balanced and steps
down by frame rate. The settings are one validated object in
`save.settings.graphics` (`game/graphics.ts`: presets, advanced switches,
migration of the old `quality` value). `World.tsx` applies them live and
provides them through `GraphicsContext`; scenes branch on `tier !== "low"` for
detail, or on a single switch (`reflections`, `shadows`) where it is one.
The `natural` switch (Realistic's default) makes `world/Effects.tsx` tone map with Neutral and drop the vignette; the other presets keep the stylized ACES look.

Dev tools (`world/DevTools.tsx`, `world/dev/`): an in-game panel (press
`` ` ``) for development only. `App.tsx` and `World.tsx` load its two
halves with a dynamic `import()` behind `import.meta.env.DEV`, so production
builds leave it out. `DevPanel` is DOM, outside the Canvas; `DevProbe` runs
inside it (stats from `gl.info`, the view switches, picking). A small module
store (`dev/store.ts`) carries state between the two React roots and
remembers the panel's layout in `localStorage`. The game exposes a few
dev-only hooks the panel calls: `setDevHour` (`city/weather/daylight.ts`),
`devStartEvent` and `devStartNight` (`city/events/eventClocks.ts`),
`devStartDanceOff` and a WebSocket frame log (`net/devNetLog.ts`). Usage is
in [docs/guides/dev-tools.md](docs/guides/dev-tools.md).

Main Avenue under the El wears
(`game/city/buildings/wear.ts`, `client/city/buildings/AvenueWear.tsx`): tire tracks, oil, patches,
drains and covers from one canvas atlas in one instanced mesh, plus a shade
band with sun stripes through the deck's ties that follows the sun.

The city's first picture waits only on what is near. Region parts (the
band shell, dog yard, market, Ferris wheel) and each street-furniture kind sit
in their own `Suspense` and fetch their models when the plan or the player first
comes near (`city/preloadNear.ts`, `city/street/CityFurniture.tsx`). Panels with big static
data (the credits ledger) and drei's `Environment` (a high-tier night) are lazy
chunks. `Warmup` compiles shaders behind the loading veil on initial world load
and standalone trips. `LateWarmup` prepares late-arriving content.
Production builds turn off `checkShaderErrors` to avoid finishing a shader link
just to read its info log. `?programs=1` logs every linked
program with its feature defines, for `scripts/perf-profile.ts`.

As walk-in venues are enabled, the city keeps its scene, camera and collision
loaded through the threshold. Nearby building shells and floors stay present.
Preload furnishings and other optional contents inside venue-local suspense
boundaries, and prepare their shaders against the city rig using late warmup.
Opening a venue keeps the street visible and the loading veil down. The city
owns sky, fog, clock and the frame budget for the combined view. Public venues
keep the city socket and derive venue from accepted position and floor.
Standalone trips keep their scene and loading path.
Which venue rooms mount is the camera's view (`src/game/city/buildings/interiorStream.ts`):
the room she is in and her doorway first, then storefronts whose glass the
camera faces, within a tier cap. On the low tier only rooms that fit the frame
from the street mount for a street view (`interiorBudget.ts`); the rest keep
their furnished proxy.
[Walk-in Interiors Design](docs/specs/2026-12-04-walk-in-interiors-design.md)

## Game logic (`src/game`)

Pure, deterministic and seeded where randomness matters, so tests and every
online player agree. The main tables:

- `economy/collections.ts`: the photo album (places visited, a save field), closet
  sets that pay a reward once complete (claimed sets, a save field) and the
  sticker book (best grade per game, from the personal bests). Snapshot
  thumbnails stay on the device (`client/albumSnaps.ts`, 12 kept): images
  would overflow the 64 KB cloud save. The panel is `ui/panels/Collections.tsx`.
- `events/events.ts`: the weekly club nights (Y2K, Latin, chiptune) on a UTC
  schedule shared by every player: on its night a club plays the night's
  track (`RoomAudio`), glows its color and its NPCs talk about it (the
  `event-*` dialogue situations); the city map lists them with Pride night,
  the fireworks and the parade (`ui/panels/EventCalendar.tsx`). `?night=<id>`
  previews a night.
- `rooms.ts`: the `RoomId` union and `ROOMS` (floor polygons, blockers,
  spawns, portals). `city/layout.ts` is the city's buildings and streets.
- `avatar/look.ts`, `save.ts`, `economy/shop.ts`, `economy/wallet.ts`: the
  doll's look, the save (`SaveV1`, salvaged field by field from untrusted JSON),
  shops and coins. `avatar/wardrobe.ts` is the mix-and-match wardrobe: garments
  by slot (top, bottom, one-piece, outerwear, legwear), the layering rules and
  the look's `wear` code; looks without one wear their outfit's garments.
- `economy/prizes.ts`, `economy/challenges.ts`: grading every scored game S to
  C, bests, daily challenges.
- One module per game in `minigames/` (`bowling.ts`, `tennis.ts`, `cookOff.ts`,
  `volleyball.ts`, ...) and `karaoke/karaokeGame.ts`, plus `dance/` (moves,
  mocap clips, couple poses, and `GAME_CLIP_IDS`: the dig, spike, sing, tuck,
  dive, stir, chop and aim clips the in-world games play), `crime/`, `police/`,
  `driving/`, `speedway/`.
- `dialogue/`: handwritten NPC lines by role, picked by `pickLine`. The
  banks are a separate chunk: `loadDialogue()` fetches them (prefetched at
  idle from `client/main.tsx`), and NPCs say "..." until then.
- `motion/`: ball flights (`lob`, `bounce`, `ballAt`) and seeded particle
  bursts for the in-world games. `core/clock.ts`: held and shifted event clocks
  (`?danceoff=<s>`, `?pride=<s>` and the city's event flags pin a clock to a
  moment, so tests can't miss a window).
- `social/peerAction.ts`: what a player is doing, packed into the 24-character
  `action` string every move carries (mood, dance, seat, car and mods,
  couple emotes, buzz).

## Audio (`src/audio`)

Everything is synthesized with Web Audio: the jukebox tracks, ambience beds,
footsteps, horns, fanfares. No audio files. `audioBus.ts` routes music and
effects to separate, mutable buses; `client/RoomAudio.tsx` picks what plays.

## Online (`src/net`, `server/`)

Online play is opt-in (`?online=1`); without it, or when `/api` can't be
reached, the game is single-player and makes no network calls.

- `src/net/networkProtocol.ts` defines and validates every client and
  server message. Both sides decode untrusted input with it.
- `src/net/client/`: `api.ts` (typed, validated `/api` calls),
  `WebSocketTransport.ts` (reconnects with backoff; some close codes are
  final), `OnlineSession.ts` (identity, the room copy, remote players with
  interpolation, throttled moves, the `game` relay, sign-in and saves).
- `src/client/net/`: React glue: `online.ts` joins the current room, `OnlinePeers.tsx`
  draws everyone else and sends your moves, `PeerCard.tsx` (friend, mute,
  block, report, couple emotes, cook-off, admin ban), `FriendsPanel.tsx`
  (account, room copies, reports for admins), and the two-player games over
  the relay (`duel.ts`, `together.ts`, `cookOff.ts`).
- `server/src/worker/index.ts` is the Worker: it serves `dist/`, answers
  `/api/*` (guests, signup and login with PBKDF2, saves, friends, reports,
  blocks, admin) against D1, and upgrades `/ws/room/<room>/<copy>` to the
  `RoomInstance` Durable Object for that room copy.
- `RoomInstance` wraps the pure `server/src/roomCore.ts`: occupants,
  interest radius, rate limits, chat filtering, blocks, kicks and bans, the
  relay. `Directory` tracks copies and who is where; `RateLimiter` keeps
  auth and report budgets in its SQLite storage.
- `server/migrations/` is the D1 schema.
- Progress is server-owned for accounts: `server/src/progressCore.ts` (pure)
  grades a reported score with the game's own prize rules, pays XP to its
  ladder under a daily cap, and pays a first visit once;
  `server/src/progressStore.ts` stores it in D1 (`progress`, with
  `weekly_scores` and `weekly_xp` for the Monday-to-Sunday boards) using
  revision-checked writes. `GET/PUT /api/save` return the server's XP and
  title, and `src/net/progress.ts` validates the replies on the client.
  Guests keep progress on the device. Threat model: `docs/guides/security.md`.
- Apartments are one copy per owner: `/ws/home/<ownerId>` reaches the
  `apartment:home:<ownerId>` Durable Object, for the owner or a friend
  (checked in D1; never a blocked one). `RoomCore`'s home mode lets a visitor
  in only while the owner is home with the door unlocked; the owner's client
  sends its layout (`home` message: door and furniture), visitors receive it
  and draw that home read-only, and locking up or leaving closes them out
  (close code 4006, `closed`). Apartments aren't listed in the Directory.
  Client side: `src/client/net/home.ts` and the Friends panel's "Visit".

Accounts: signing up uploads the guest's save; logging in loads the
account's; while signed in, changes push a few seconds later, but only after
the account's own save has loaded (`saveSync.ts`, `client/net/cloudSave.ts`).

## Art pipeline

The 3D doll is built in Blender from MakeHuman's CC0 assets
(`art/doll/blender/`), optimized with gltf-transform into
`public/models/doll/`: the body, then hair, garments (`<slot>-<id>.glb`,
`doll_outfits.py`), swimsuits and shoes as separate parts, each with a
man's fit (`-m`) and a far-LOD twin (`-lo`). Textures are CC0 PBR sets fetched by
`scripts/assets/fetch-textures.ts`. The doll's skeleton is Mixamo's 52 bones
(MPFB2's CC0 rig); `art/doll/blender/mocap.py` retargets Mixamo clips onto
it (and Quaternius' CC0 Universal Animation Library) into
`public/models/doll/anims.glb` plus one on-demand `anims-<pack>.glb` per pack
(clip tables in `art/doll/blender/mocap_clips.py`) and lists them in
`src/game/dance/mocap.ts`. Sources and licenses: `docs/assets.md`.

Crowds (club queues, the street's far walkers and cyclists, stands, the pit
crew) are the same doll, baked: `src/game/social/crowd.ts` names nine looks and
their poses, and `art/crowd/build-crowd.sh` paints their faces with the
game's own painter, poses each from the doll's clips, rebuilds it as one
closed low-poly surface (3,000 triangles near, 880 far) and Cycles-bakes its
colors onto that, writing one single-mesh GLB per look and pose into
`public/models/crowd/` for the client to instance.

The sea: `art/ocean/fetch_ocean.py` downloads the reef and sea-life models
(Poly Pizza), `art/ocean/build_ocean.py` joins and fits the reef props and
gulls, `art/animals/build_animals.py` bakes the grouper, crab and turtle, and
`scripts/imports/import-ocean.sh` compresses them into `public/models/ocean/` and
`public/models/animals/`. Seaside Swim (`venues/water/openWater.ts`) and the reef
(`minigames/dive.ts`: air, species log, seeded layout, creature paths) are pure; the
player's swim state is `src/client/world/water.ts` plus the `swim-front` and
`swim-tread` clips (`afloat` in `HumanDoll`), and the rented gear is
`avatar/human/ScubaGear.tsx` on her spine and head bones.

## Service worker

`public/sw.js` registers in production builds only
(`src/client/serviceWorker.ts`). The fingerprinted `/assets/` bundle and
the models, textures, sky maps and closet art are cache-first; pages are
network-first; `/api` and `/ws` pass straight through. The cache is named
after the build (`__BUILD_ID__`, set in `vite.config.ts`), so each deploy
gets a fresh cache. A new version waits until the player taps Reload in the
update prompt (`src/client/ui/hud/UpdatePrompt.tsx`), then deletes the old cache.

## Testing

- `npm run lint`: ESLint with typescript-eslint and the React hooks rules
  (`eslint.config.mjs`).
- `npm run lint:md`: markdownlint-cli2 over the root, `docs/` and `.github/`
  Markdown (`.markdownlint-cli2.jsonc`).
- `npm test`: Node's test runner over `src/**/*.test.ts` and
  `server/**/*.test.ts` (game rules, protocol, server cores).
- `npm run typecheck`: strict TypeScript, including the Worker.
- `npm run test:e2e:client`: Playwright against the client (headless
  WebGL runs on the CPU, so it's slow; run what you touched).
- `npm run test:e2e:online`: two browsers against a local Worker.
- `npm run test:e2e:sw`: the service worker against a production build
  (`vite preview`): a second visit loads from its cache.
- `npm run smoke:server`: the server end to end.
- `profile.yml` (`gh workflow run profile.yml --ref <branch> -f areas="spawn park"`):
  frame times, long tasks, shader links, first-load requests, bytes and JS
  chunks per city area under SwiftShader (relative numbers; run each ref
  several times, they vary by a few seconds). It runs per ref, so compare two
  refs by pushing the same commit to two `ci/` names.
- `npm run perf:budget`: after a build, fails when the initial JS (entry plus
  preloads, gzipped) passes 600 KB, and prints `dist/` by asset class; CI runs
  it after the build.
- `npm run test:coverage`: the unit tests with a coverage report
  (`coverage/lcov.info`, `coverage/summary.txt`). It fails below the coverage
  minimums: Node's threshold flags for the whole project, and
  `scripts/ci/check-coverage.ts` for `src/game/` and `src/net/` (see
  CONTRIBUTING.md).
- `npm run verify`: lint, tests, typecheck, format check and build; the
  merge gate, and what CI (`.github/workflows/ci.yml`) runs on every push
  and pull request to `main`.
