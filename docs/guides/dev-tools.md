# Dev tools

An in-game panel for testing, debugging and poking around the game while it
runs. It only exists in development (`npm run dev`); production builds
leave it out entirely.

![The dev panel over the Plaza at night, with a wall picked and outlined in yellow](../screenshots/dev-panel.png)

## Open it

1. Run `npm run dev` and open `http://localhost:5173`.
2. Press `` ` `` (the backquote key, left of `1`). Press it again to hide the
   panel.

The panel remembers whether it's open, minimized, its tab, position, size,
opacity, which sections are folded and the view switches, across reloads. To
reset it, use **Reset panel layout & switches** in the Player tab's Panel section, or run
`localStorage.removeItem("daydaze:dev-panel")` in the console and reload.

- **Move it:** drag the header or the readout. Click the re-center button
  (⌖) to put it back.
- **Resize it:** drag the handle in the bottom corner; double-click it to
  reset the size.
- **Minimize it:** the – button shrinks the panel to a pill showing fps,
  calls and triangles.
- **Command palette:** Ctrl/Cmd+K (or the ⌕ button) searches rooms, city
  spots, games, nights, events, tabs and actions.
- **Fold a section:** click its title.

## The readout

The stat strip under the header refreshes twice a second. Each number turns
amber or red as it nears or passes the low-tier budget:

- **FPS, Calls /250, Tris /600k, Lights /4:** frames per second, draw calls
  and triangles in the last frame, and direct lights (ambient and
  hemisphere fills don't count).
- **cam:** the camera's position.
- **geo · tex · obj:** geometries and textures in GPU memory and every object
  in the scene graph.

Geometry and texture counts that climb room after room point to a leak.

## Tabs

The tabs are Go, View, Player, Render, Scene and Audio, plus Net once online
play sends or receives anything.

### Go

| Section                   | What it does                                                                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Jump                      | Jumps to any room (with a filter), a game, or a club night, by the same path doors use. 18+ rooms need `?adult=1`. **start event** skips fireworks, the parade, Pride night or a dance-off to its next start. |
| City clock                | Moves the city's hour live: sky, light, neon, the band. **real clock** lets go.                                                                                                                               |
| Weather                   | Forces clear, rain, storm or snow, or back to Auto.                                                                                                                                                           |
| Teleport                  | Puts your doll where the middle of the view meets the floor, inside the walkable area; copies the matching `?at=&yaw=` flags.                                                                                 |
| Recent jumps, Bookmarks   | Your latest jumps, and named bookmarks kept in `localStorage`, with a share-URL builder.                                                                                                                      |
| Time scale, Season / date | Slow the player and dolls, preview a seasonal date and optionally pin a local festival time. Reset clears both dev pins.                                                                                      |
| City schedules            | Override the farmers market, the band shell and the El train timetable.                                                                                                                                       |

The Season / date preview marks annual festival calendar rows as previews.
In development it also lists planned festivals, including reserved session
hours. The optional Festival time field is New York local time on the preview
calendar date and does not change the visual hour, weekly nights or ordinary
city event clocks. Reset restores the URL date if pinned, or the live shared
clock. Public builds show enabled festivals only. A preview cannot authorize
festival progression or rewards.

The shared festival scene layer uses the same preview pin. In development,
preview February 10, 2027 at the Chinatown Night Market or Steam Ladle Ramen,
or July 15, 2027 at the amusement park. The overlay attaches to the existing
stall roof, streamed walk-in and midway fixtures. Reset or advance past the
annual window to clear the additions. The low-tier shots `festival-market-day`,
`festival-market-night`, `festival-ramen-outside`, `festival-ramen-door`,
`festival-ramen-inside` and `festival-fair-night` preview these placements.
All festival definitions remain planned until their content slices enable them.

Event skips move that event's clock forward, so its later countdowns stay
shifted until you reload. The hour slider changes the city only; indoor rooms
light themselves.

### View

| Control                    | What it does                                                                                                                      |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| wireframe                  | Draws every material as wireframe, including meshes that stream in later.                                                         |
| free cam                   | Swaps the game camera for orbit controls: drag to orbit, right-drag to pan, wheel to zoom.                                        |
| grid + axes                | A 100 m grid and axes at the origin, drawn over everything (red x, green y, blue z).                                              |
| half res                   | Renders at half resolution, to tell whether the GPU is fill-rate bound.                                                           |
| pause                      | Stops rendering, to look at a frozen frame.                                                                                       |
| Capture & HUD              | Hide the HUD, copy the camera position, and download a PNG of the 3D view (without the high tier's bloom) at a chosen resolution. |
| Camera presets & turntable | Preset camera angles and a turntable orbit with a speed slider.                                                                   |
| Debug overlays             | Walkable area, shadow frusta and vertex normals.                                                                                  |
| Camera framing             | Live overview camera override input, `pin` current camera, and `clear` to reset.                                                  |

### Player

Walk speed (with presets), a coin balance with +100, +1,000 and +5,000
buttons (saved for real), a button that logs the save to the console as
`$save`, and **Copy save JSON**, reaction buttons, cold and health controls,
the 18+ substances controls (only with `ADULT_OK`), extras such as set
coins, reset onboarding, wipe the save and an energy slider, and the panel's
own opacity and reset.

### Render

Exposure, fog on or off, and the field of view. The game camera sets its own
field of view, so the slider only holds with free cam on. Every light in the
scene is listed with a switch, a color and an intensity.

### Scene

The live scene graph, folded, above the inspector. Click `▸` to open a node,
click a name to inspect it. The search box matches names and types
(`PointLight`, `Mesh`, `floor`) across the whole scene.

The inspector shows what you picked, by shift+click in the 3D view or a click
in the scene tree. It's outlined in yellow, and the outline follows it.

- **position, rotation (degrees), scale:** type or step to move it live. For
  one instance of an instanced mesh (a city tower, a tree), only that
  instance moves.
- **visible:** hide or show it.
- **look at:** turns on free cam and orbits the selection.
- **copy JSX:** copies `position={[…]} rotation={[…]} scale={[…]}` (rotation
  in radians) to paste into a component.
- **log as $sel:** puts the object in the console as `$sel`.
- **material:** color, emissive, roughness, metalness and opacity. Materials
  are often shared, so an edit changes every mesh that uses it.

Shift+click on empty sky clears the selection. Every edit is lost on a room
change or reload; copy what you want to keep into the source.

### Audio

The shared mixer controls and sound test boards (world and cold sound
effects).

### Net

Appears once online play (`?online=1`) sends or receives anything. It shows
message counts by type and the last few messages, without the constant
`update` and `delta` movement stream, with a filter, pause, clear and copy.

## In the console

| Handle                                | What it is                                                       |
| ------------------------------------- | ---------------------------------------------------------------- |
| `__dd.scene`, `__dd.gl`, `__dd.THREE` | The live scene, renderer and three.js.                           |
| `__dd.get()`                          | R3F's state: `camera`, `controls`, `raycaster`, `size` and more. |
| `__dd.player`                         | Your doll's state; `__dd.player.pos` is where she stands.        |
| `__dd.pick`                           | The last shift+clicked object.                                   |
| `__dd.cam`                            | Active overview camera override string (`ex,ey,ez,lx,ly,lz`).    |
| `__dd.setCam(...)`, `__dd.clearCam()` | Set live overview camera override (string, array or object).     |
| `__dd.pinCam()`                       | Pin active overview camera override to current view.             |
| `__dd.eye()`                          | The camera's world position as `[x, y, z]`.                      |
| `__dd.hold()`                         | Which room holds the camera (its `cameraHold` owner), or `null`. |
| `$sel`, `$save`                       | Set by the inspector's and game section's log buttons.           |
| `__ddNet`                             | Every online frame logged (the last 300).                        |

For example, `__dd.scene.getObjectByName("floor")` or
`__dd.gl.info.render`.

With `?debug=1` (any build), test handles sit on `window`:
`daydazeReact("trip-fall")` plays a reaction on your doll (`reaction.ts`). In
the city, `daydazeStepOut(5)` puts you in the lane 5 m ahead of the fastest
traffic car near you, too close for it to stop (`Traffic.tsx`; false when
none is moving; `daydazeStepOut(5, true)` only asks), and `daydazeKnockWalker(9)` has the walker nearest you hit
as by your car at 9 m/s (`CarHits.tsx`; her index, or -1), and `daydazeWalkerSpot()` gives
the `[x, z]` of the walker nearest you, however far (null with nobody out), so a
test can stand beside her: the street clock lags on a slow renderer and nobody
walks into reach on their own. The canvas then
shows `data-car-hit` (the outcome), `data-walker-hit` (her index) and
`data-heat` (police heat, `world/heat.ts`).

## URL flags

These work in any build, without the panel:

| Flag                                                                                                                                                         | What it does                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `?room=<id>`                                                                                                                                                 | Start in a room (ids in `src/game/rooms.ts`).                                                                                                                                            |
| `?at=x,z&yaw=r`                                                                                                                                              | Start at a spot in that room.                                                                                                                                                            |
| `?spot=<building-id>`                                                                                                                                        | Start in the city in front of that building, back to its door so `view=full` frames it (ids in `src/game/city/layout.ts`; `spots.ts`). `&yaw=r` still turns you.                         |
| `?view=room\|full\|face\|detail`                                                                                                                             | Start with that camera view.                                                                                                                                                             |
| `?time=HH:MM`                                                                                                                                                | Pin the city's hour (and the sky in indoor windows). The city runs on New York time for every player, so `HH:MM` is New York time. Shift pay uses the real city clock even in a preview. |
| `?weather=rain\|storm\|snow\|clear`                                                                                                                          | Force an outdoor weather state at any city hour.                                                                                                                                         |
| `?night=<id>`                                                                                                                                                | Start an hour into a club night (ids in `src/game/events/events.ts`).                                                                                                                    |
| `?theme=<id>`                                                                                                                                                | Pin the Catwalk's weekly runway theme (ids in `src/game/events/fashionShow.ts`, e.g. `y2k`).                                                                                             |
| `?fireworks=<s>`, `?parade=<s>`, `?pride=<s>`, `?danceoff=<s>`, `?heist=<s>`, `?chase=<s>`, `?storm=<s>`, `?blackout=<s>`, `?flashmob=<s>`, `?celebrity=<s>` | Hold that event's clock `s` seconds into a run.                                                                                                                                          |
| `?heistend=caught\|escape`                                                                                                                                   | Selects how a held preview heist ends (`eventClocks.ts`).                                                                                                                                |
| `?quality=low\|high\|ultra`                                                                                                                                  | Force a quality tier.                                                                                                                                                                    |
| `?still=1`                                                                                                                                                   | Render a few frames and stop (for screenshots).                                                                                                                                          |
| `?timescale=0.1`                                                                                                                                             | Slow the player and every doll (for frame strips).                                                                                                                                       |
| `?debug=1`                                                                                                                                                   | Room jump buttons (used by the Playwright tests).                                                                                                                                        |
| `?online=1`                                                                                                                                                  | Online play (needs `npm run dev:server`).                                                                                                                                                |
| `?adult=1`                                                                                                                                                   | Dev-only preview of the 18+ venues.                                                                                                                                                      |

### Test and screenshot flags

Mostly for Playwright tests and screenshots; each holds something still or previews it.

| Flag                                           | What it does                                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `?join=karaoke.3`                              | Opens straight into that room copy, online (an invite link; `flags.ts`).                         |
| `?slide=0.4`                                   | Starts on the Water Park's first slide 40% of the way down (`flags.ts`).                         |
| `?cam=ex,ey,ez,lx,ly,lz`                       | Pins the room's overview camera: eye, then look-at point (`CameraRig.tsx`).                      |
| `?date=2026-12-25`                             | Previews seasonal dressings, calendar-dependent weather and annual festival dates (`season.ts`). |
| `?band=30`                                     | Holds the band shell's clock 30 s into the day's first set (`BandShell.tsx`).                    |
| `?market=1`                                    | Opens the farmers market now; `?market=0` shuts it (`FarmersMarket.tsx`).                        |
| `?bays=0`                                      | Turns the New York bays off, to compare budgets (`CityScene.tsx`).                               |
| `?interiors=0`                                 | Leaves the walk-in shells empty, to compare budgets (`WalkInInteriors.tsx`).                     |
| `?elat=69`                                     | Freezes the El train timetable at that second; dev builds only (`elLayout.ts`).                  |
| `?elspeed=10`                                  | Runs the El timetable ten times faster (`elLayout.ts`).                                          |
| `?trip=5`                                      | Brings the first sidewalk trip forward to 5 m of walking (`SidewalkTrips.tsx`).                  |
| `?ride=coaster`                                | Boards that amusement park ride straight away (`AmusementPark.tsx`).                             |
| `?siren=hold`                                  | Holds Mermaid Cove's first note lit (`cove/session.ts`).                                         |
| `?prizehold=1`                                 | Keeps the prize card up until dismissed (`PrizeCard.tsx`).                                       |
| `?programs=1`                                  | Logs every linked shader program once, for `scripts/perf-profile.ts` (`World.tsx`).              |
| `?lineup=cars`                                 | Shows every roster car in the speedway paddock (`CarLineup.tsx`).                                |
| `?wrap=stripes&rims=gold&tint=smoke&glow=pink` | Mods on the `?lineup=cars` cars (`CarLineup.tsx`).                                               |

The doll lab is its own page, `/src/client/avatar/lineup.html` on the dev
server (`lineup.tsx`), with its own flags:

| Flag                                 | What it does                                                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `?shot=face`                         | The shot: `lineup` (default), `face`, `body`, `far`, `men`, `hairs`, `walk`, `pose`, `sit`, `lay`, `dance`, `piggyback` or `together`.                  |
| `?emote=kiss&at=1.5`                 | The together shot's paired emote (a `TOGETHER` id, a kiss by default) and the pair clock's pinned second (mid-kiss by default).                         |
| `?human=1`                           | The Blender-built 3D doll instead of the toon doll.                                                                                                     |
| `?men=1`                             | Face, portrait, walk and pose shots on the masculine body.                                                                                              |
| `?outfit=suit`                       | With `?men=1`, dresses the pose, sit and dance dolls in that outfit.                                                                                    |
| `?outfits=a,b,c`                     | Dresses the body shot's three dolls.                                                                                                                    |
| `?wears=tee~ff2f9a.cargos~141018,…`  | Mixed garments (`GARMENTS` ids, `id~hex` joined by `.`), one look per doll, for the body, far, walk, pose, sit and dance shots.                         |
| `?styles=a,b,c&colors=1b1014,f1d78f` | Hair styles and colors for the `hairs` shot.                                                                                                            |
| `?hair=waves`                        | Swaps the face shot's hair.                                                                                                                             |
| `?beard=<id>`                        | Puts a beard (a `BEARDS` id) on the face shot.                                                                                                          |
| `?face=<code>`                       | Puts an `encodeFace` code on the face shot's doll.                                                                                                      |
| `?iris=<id>`                         | Gives the face shot's doll an iris pattern (an `IRIS_PATTERNS` id, e.g. `snake`); `^` cannot ride in a shot token.                                      |
| `?makeup=<code>`                     | Puts an `encodeMakeup` code on the face shot's doll.                                                                                                    |
| `?skin=2`                            | Picks a skin tone by its index in `SKINS`.                                                                                                              |
| `?holds=a,b`                         | The held poses for the pose, sit and lay shots.                                                                                                         |
| `?moves=a,b`                         | The dance shot's moves.                                                                                                                                 |
| `?cam=x,y,z&target=x,y,z`            | Moves the shot's camera and the point it looks at, for a close-up.                                                                                      |
| `?clear=1`                           | A clear background.                                                                                                                                     |
| `?studio=1`                          | Plain white light and a gray backdrop (the `face`, `eyetile` and `lipTile` shots always use white light; the other shots have neon pink and cyan rims). |

The minigame kit page, `/src/client/rooms/shared/game3d/kit.html`, takes
`?freeze=1`: it stops drawing two frames after the ball first lands
(`kit.tsx`).

## Screenshot tokens

`scripts/shots/screenshots.ts` and the Screenshots workflow take a space-separated
list of tokens (the language is in `scripts/shots/shot-plan.ts`):

| Token                                             | Shots                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------- |
| `yacht`                                           | A named shot from the `SHOTS` registry in `scripts/shots/screenshots.ts`. |
| `room=city&at=10,5&yaw=1.57&view=full&time=21:00` | Any URL flags above; named by its slug (`room-city-at-10-5-...`).         |
| `spot=pulse&view=full`                            | In front of a building, the full look the tour uses.                      |
| `all-rooms`, `all-spots`, `tour`                  | Every all-ages room; every building with a door; both.                    |

A query token can also carry `name=<slug>` (the file name), `turn=N` (N
headings evenly around, named `-00` to `-NN`; needs `at=` or `spot=`) and
`w=1920&h=1080` (the viewport; add `quality=high` for docs and store pages).
Always add `view=full` to a `spot=` token: without it the shot uses the default
camera, not the full-facade framing the tour uses (`spot=<id>&view=full`).
Tune the framing with `dist`, `pitch`, `fov` and `height` as needed.
An unknown name or a bad token fails the run before a browser starts. List
the valid `spot=` ids first with
`node --experimental-strip-types scripts/shots/screenshots.ts --list-spots`; an
unknown id's error names the close ones.

Before adding a registry entry for a new `spot=` or door shot, try two or three
framings in one dispatch as raw queries (vary `dist`, `pitch`, `fov` and
`height`; see `src/client/flags.ts`), e.g.
`spot=city-precinct&view=full&dist=12&pitch=10 spot=city-precinct&view=full&dist=20&pitch=15&fov=50`
(`dist`, `pitch` and `height` only apply with a close-up `view=`; the default
`room` view ignores them, and `pitch` is in degrees).
Keep the one that shows the whole facade, sign and door, with the avatar not
covering it. `view=full` with no `dist` puts the camera on the avatar and can cut
the sign off.

```bash
gh workflow run screenshots.yml --ref feat/x -f shots="spot=pulse&view=full&turn=8 room=pulse&w=1920&h=1080&quality=high"
```

Each run publishes its branch's folder to the `screenshots` branch, a README
grid that renders on a phone: `tree/screenshots/main` (refreshed by every push
to `main` that touches the game), `tree/screenshots/feat-x`, and so on. From a
phone, Actions > Screenshots > Run workflow in mobile web takes new ones.

The gallery keeps only each live branch's latest shots, as JPEGs, and the
`screenshots` artifact expires after 7 days. The PNG originals of every run
(pull requests included) and every `record.yml` MP4 also go to a permanent
release on
[`dpologdvinity/daydaze-artifacts`](https://github.com/dpologdvinity/daydaze-artifacts/releases),
tagged `<screenshots|recording>-<branch>-<sha>-<run>-<attempt>`
(`scripts/ci/archive-run.sh`). The upload needs the `ARTIFACTS_TOKEN` repo
secret; without it, the step warns and skips.

## Character appearance gallery

The **Character appearance gallery** workflow runs only by hand (Actions tab,
or `gh workflow run appearance-gallery.yml --ref <branch>`), never on pull
requests. Run it after a change to how characters look. It renders both builds
in neutral studio light. It captures one option at a time, including unlocks,
preset colors, and minimum, midpoint, and maximum slider values. Walk styles
show a fixed pose in the gait cycle. Download the `character-appearance`
artifact from the run summary within seven days and open `index.html`. The
artifact also contains a machine-readable `manifest.json` with the look and
framing for each image. The lineup page also accepts explicit body traits on
a single appearance case (for example, `appearance=feminine-swim-lifeguard&weight=100`)
so the selected garment can be reviewed at slider extremes with `cam` and
`target` close-ups.
The `wardrobe-maxi-feminine`, `wardrobe-gown-feminine` and
`wardrobe-sundress-feminine` shots (and their `-masculine` counterparts)
frame the garment in a single seated pose for fit review.

## Inspecting with the threejs-devtools MCP

`threejs-devtools-mcp` needs a browser tab on its proxy, and the dev machine
has no desktop Chrome. Claude (`.mcp.json`), Codex (`.codex/config.toml`) and
Antigravity (`.agents/plugins/daydaze-3d/`) all connect to one shared server
instead of each spawning their own. Start it once, next to `npm run dev`:

```bash
bash scripts/threejs-devtools-server.sh   # MCP on :9231, bridge on :9230
```

It points at `http://localhost:5173` (`DEV_URL=... bash ...` for another
port) and launches its own headless full Chromium (CDP on :9229), so no tab
opens on your desktop and the agents' tools work once it is up. If it isn't
running, the MCP client shows the server as failed to connect. Playwright's
default headless shell segfaults here (exit 139), but its full `chromium`
channel works. For a specific page (`room=city&quality=low`), use the manual
flow:

1. `npm run dev -- --port <port> --strictPort &` (note the PID).
2. MCP `set_dev_port <port>`, then `bridge_status` prints the proxy URL
   (`http://localhost:53305` and so on).
3. `PROXY_URL=<proxy> QUERY="room=city&quality=low" node --experimental-strip-types scripts/threejs-bridge.ts &`
   (note the PID). It opens the page in full Chromium and prints
   `scene rendering` once the canvas has drawn. A cold start takes minutes
   while Vite bundles; the machine is shared, so be patient.
4. `bridge_status` says connected; `scene_tree`, `draw_call_breakdown` and
   the rest work. Kill both PIDs when done.

Notes:

- A live software-rendered city starves the page, so calls can fail with
  "timed out" (a busy machine looks the same). Retry, or lower `depth` and
  `maxChildren`. `still=1` does not help in development: the dev probe
  (`DevProbe.tsx`) puts the frame loop back to `always`; pausing from the
  panel's view section stops it.
- If the bridge connects but the tree is empty (`(unnamed) [Scene]`), a scene
  part failed to load (`page error:` in the script's output); rerun.
- No browser at all (or an MCP that can't connect): drive the same scene from
  `run_js`, `browser_evaluate` or the console with `__dd.scene` (every scene
  but the R3F lab) or `window.labScene` (the lab page,
  `src/client/avatar/lineup.tsx`). See "In the console" above.

## Local Playwright runs

Because Playwright's default headless shell segfaults on this machine,
`e2e/config/playwright.local.config.ts` runs full Chromium (`channel: "chromium"`) against
an already-running dev server (`PORT`, default `5195`, and `PW_GREP` for
filtering):

1. Start the dev server: `npm run dev -- --port 5195 --strictPort &` (note the PID).
2. Run one test: `npm run test:e2e:local -- -g "<title>"`.
3. Kill only the dev server PID you started and delete `test-results/`.

## Measuring scene cost from the CLI

The game canvas publishes `data-calls` and `data-triangles` from the most
recent render during its first 10 ready frames, then refreshes both every 30
frames. The city browser tests check both counters on the low tier.
`data-interiors` lists the walk-in rooms mounted in the city (comma-separated venue ids; set on the first change, `WalkInInteriors.tsx`).

`scripts/probe.ts` opens a URL query in full Chromium (SwiftShader, onboarded
save), waits for `data-frames` 10 (and `data-street` ready when `room=city`),
measures `requestAnimationFrame` fps, reads `__dd.gl.info` (calls, triangles,
programs, geometries, textures), and lists the top 20 `InstancedMesh` entries
and scene groups by triangles. It needs a running dev server (`npm run dev`,
not `preview`, because `__dd` is dev-only):

```bash
npm run dev -- --port 5195 --strictPort &
npm run probe -- "room=city&at=-100,262&quality=low" --port 5195 --seconds 20
```

To compare a branch against `main`, run two dev servers on different ports and
pass `--compare <main-port>`:

```bash
# terminal 1 (feature worktree)
npm run dev -- --port 5195 --strictPort
# terminal 2 (main checkout)
npm run dev -- --port 5196 --strictPort
# terminal 3
npm run probe -- "room=city&at=-100,262&quality=low" --port 5195 --compare 5196
```

## Browser extensions

The panel registers the scene with the
[Three.js Developer Tools](https://chromewebstore.google.com/detail/threejs-developer-tools/ebpnegggocnnhleeicgljbedjkganaek)
extension, which adds a scene inspector tab to Chrome DevTools. Others that
help here:

- [Spector.js](https://spector.babylonjs.com/): captures one WebGL frame,
  every draw call, texture and shader.
- [React Developer Tools](https://react.dev/learn/react-developer-tools):
  the component tree and what re-renders.
- Chrome's own Rendering panel (frame stats, paint flashing) and the Network
  tab's WS filter for online frames.

## How it's built

- `src/client/world/DevTools.tsx` re-exports the two halves. `App.tsx` and
  `World.tsx` load them with a dynamic `import()` behind
  `import.meta.env.DEV`, so production builds drop them.
- `src/client/world/dev/`:
  - `store.ts`: the shared state and remembered prefs. `canvas` holds the
    live scene and renderer; `actions` holds buttons that act in the Canvas.
  - `DevProbe.tsx`: inside the Canvas. It samples stats, applies the view
    switches, handles picking, teleport and look-at, and sets `__dd`.
  - `DevPanel.tsx` with `Inspector.tsx`, `SceneTree.tsx`,
    `RenderSection.tsx` and `widgets.tsx`: the DOM panel.
  - `sceneUtil.ts` and `transform.ts`: pure helpers, unit-tested.
- Game-side hooks, each a no-op unless the panel uses it:
  - `setDevHour` in `src/client/city/weather/daylight.ts`
  - `devStartEvent` and `devStartNight` in `src/client/city/events/eventClocks.ts`
  - `devStartDanceOff` in `src/client/rooms/nightlife/pulse/danceOffClock.ts`
  - the frame log in `src/client/net/devNetLog.ts`

To add a control, put it in a `Section` in `DevPanel.tsx` (or a new file
next to it). If it needs the scene, read `canvas` from `store.ts`. If it
must run inside the Canvas, add an entry to `actions` and fill it in
`DevProbe.tsx`. Call `patch({})` after editing a live object so the panel
redraws.

## Character appearance editor

Open **Open Character Lab** from the development wardrobe, or visit
`/?lab=character` on the development server. Fit hair, clothing and independent
jewelry slots, edit color/transparency/materials, adjust body and face
proportions, and drop local GLBs into the studio. Presets and settings exports
keep experiments; **Save to code** writes the validated appearance source file.
See [Character Lab](character-lab.md) for controls, source-saving behavior and
import limitations. The editor and its source writer are development-only.

The plaza pop-up clocks can be held with `?street-performer=20`,
`?traveling-merchant=20`, or `?popup-party=20` to preview 20 seconds
into a visit. The dev panel also starts these events.
