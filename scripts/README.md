# scripts

Build, CI and asset tooling for the repo. TypeScript scripts run with `node --experimental-strip-types scripts/<name>.ts`; the `*.test.ts` files beside them are Node tests that `npm test` runs. Most CI scripts are called by a workflow in [`../.github/workflows/`](../.github/workflows/README.md); the asset scripts are run by hand and wrap the Blender sources in `art/`. Scripts that need API keys run through `with-env.sh`.

## Files

### Quality gates

| File                                                   | What it does                                                                                                                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ci/check-headers.ts` (+ `ci/check-headers.test.ts`)   | Fails when a tracked code file under `src/`, `server/src/`, `scripts/` or `e2e/` lacks a header comment. Run by `npm run lint:headers`                             |
| `ci/check-coverage.ts` (+ `ci/check-coverage.test.ts`) | Enforces per-directory coverage floors for `src/game/` and `src/net/` from `coverage/lcov.info`, which `npm run test:coverage` writes                              |
| `perf-budget.ts` (+ `perf-budget.test.ts`)             | Checks `dist/` against the performance budget (initial JS under 600 KB gzipped, plus a per-asset-class report). Run by `npm run perf:budget` after `npm run build` |
| `ci/declared-deps.test.ts`                             | Test: every package `src/` imports by bare name is declared in `package.json`                                                                                      |
| `ci/eslint-ignores.test.ts`                            | Test: git-ignored scratch and tool directories are ignored by ESLint                                                                                               |

### CI selection and merge line

| File                                         | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `select-tests.ts` (+ `select-tests.test.ts`) | Picks which browser tests a PR runs from its changed files and the test map recorded by `e2e/test-map.ts` (and skips dependency-only and unmapped `server/` changes, and, given `BASE_REV`, files whose behavior fingerprint is unchanged: comment, whitespace and type-only edits); used by `playwright.yml` (see [`../e2e/README.md`](../e2e/README.md))                                                                                                                    |
| `ci/behavior-fingerprint.ts` (+ test)        | Hash of a code file's behavior (TypeScript output without comments or types); `select-tests.ts` drops changed files whose hash equals the base revision's. Unparseable and non-code files never drop                                                                                                                                                                                                                                                                          |
| `ci/docs-only.ts` (+ `ci/docs-only.test.ts`) | Prints `true` when a change touches only files the browser suites cannot notice, so they are skipped                                                                                                                                                                                                                                                                                                                                                                          |
| `merge-train/plan.ts` (+ test)               | Pure merge train decisions: the largest independent group, bisecting a red group                                                                                                                                                                                                                                                                                                                                                                                              |
| `merge-train/interact.ts` (+ test)           | Footprint of a PR (files, game code, browser tests) and whether two PRs interact; the pure core the merge train groups PRs with                                                                                                                                                                                                                                                                                                                                               |
| `merge-train/github.ts` (+ test, fixtures)   | The merge train's GitHub adapter (injected `gh` runner): ready PRs, tested base, changed files, `merge-train` check run, `update-branch`; every response is type-guarded                                                                                                                                                                                                                                                                                                      |
| `merge-train/tick.ts` (+ test)               | One merge train tick in three phases the workflow runs as separate jobs: `plan` (reads GitHub, resets stale successes, picks the group, updates stale PRs), `check` (runs `merge-train/check-group.sh` with no secrets and no write token, though PR code there can reach the runner's cache token, which is why fork PRs are excluded; bisects a red group, checking `main` alone first), `post` (posts `merge-train` on what was checked, validating the JSON from `check`) |
| `merge-train/check-group.sh`                 | Checks a group's combination: merges the heads onto `main` in a temporary worktree, then `npm ci` and the commands of the `ci` lint, test and build jobs (coverage thresholds included; no heads: `main` alone). Exit 0 green, 1 red, 3 infrastructure (setup or a check that died without a verdict)                                                                                                                                                                         |
| `main-merged-only.sh`                        | Prints `true` when a PR head only merges `main` into a commit whose browser suites already passed, so only the fast checks and the catch-up browser tests re-run                                                                                                                                                                                                                                                                                                              |
| `ci/catch-up-tests.ts` (+ test)              | Picks the browser tests a catch-up merge of `main` re-runs: those both the PR's changes and the merged-in `main` files reach (falls back to the PR's own selection); CLI prints `all`, `none` or a grep                                                                                                                                                                                                                                                                       |
| `ci/catch-up-pick.sh` (+ test)               | Gathers the catch-up inputs (tested base, delta files, PR's added files) and runs `ci/catch-up-tests.ts`; used by `playwright.yml`                                                                                                                                                                                                                                                                                                                                            |
| `pr-files.sh`                                | Lists a PR's changed files for the CI checks (`--added`: only the files it adds)                                                                                                                                                                                                                                                                                                                                                                                              |

### Screenshots, recording and profiling

| File                                                     | What it does                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shots/screenshots.ts`                                   | Captures review screenshots of rooms, spots and raw scenes into `docs/screenshots/`; the `screenshots.yml` workflow shards it. Needs a dev server                                                                                                                              |
| `shots/shot-plan.ts` (+ `shots/shot-plan.test.ts`)       | The screenshot token language: names, raw URL-flag queries and the `all-rooms`, `all-spots` and `tour` presets                                                                                                                                                                 |
| `shots/pr-shots.ts` (+ `shots/pr-shots.test.ts`)         | Picks which shots a PR attaches from its changed files; used by `pr-screenshots.yml`                                                                                                                                                                                           |
| `shots/merged-shots.ts` (+ `shots/merged-shots.test.ts`) | Builds the by-week, by-PR screenshot gallery on `dpologdvinity/daydaze-artifacts`: ISO week ids, slugs, the PR description, `prepare` for a PR's folder, and the PR (with previous and next links), week and root READMEs from the folders on disk; used by `merged-shots.yml` |
| `shots/shots-paths.ts` (+ test)                          | Says whether changed files can change a frame (the paths of `screenshots.yml`'s push trigger); used by `main-runs.yml`                                                                                                                                                         |
| `shots/merged-shots.sh`                                  | Publishes one merged PR's screenshots to that repo (finds the run, converts to JPEG, commits, pushes with retries); used by `merged-shots.yml`                                                                                                                                 |
| `shots/shot-carry-over.ts` (+ test)                      | Decides if a PR's screenshot approval carries over a catch-up merge of `main` (same PR patch id, no shot shared with the files `main` brought in); CLI prints the run id or nothing                                                                                            |
| `shots/shot-carry-over.sh`                               | Gathers its inputs (patch id of the PR's own diff, the merge delta, earlier `shot-approval` artifacts) and prints `patch-id=` and `carried=` lines; used by `pr-screenshots.yml`                                                                                               |
| `wait-for-frames.ts` (+ `wait-for-frames.test.ts`)       | How long a screencast frame strip keeps recording, so slow rooms still deliver frames                                                                                                                                                                                          |
| `shots/record.ts` (+ `shots/record.test.ts`)             | Records an MP4 of a scene or minigame from the dev server; used by `record.yml`                                                                                                                                                                                                |
| `threejs-bridge.ts`                                      | Opens the threejs-devtools MCP proxy page in full Chromium so the MCP can connect (`docs/guides/dev-tools.md`)                                                                                                                                                                 |
| `shots/lineup-shot.ts`                                   | Screenshots one shot of the doll lineup page into `docs/screenshots/`                                                                                                                                                                                                          |
| `appearance/face-previews.ts`                            | Renders the closet's eye and lip previews from the runtime's facial morphs                                                                                                                                                                                                     |
| `perf-profile.ts`                                        | Per-area frame-time and CPU profile against `npm run preview`; used by `profile.yml`                                                                                                                                                                                           |
| `probe.ts` (+ `probe.test.ts`)                           | Dev-only scene cost probe: prints fps, `__dd.gl.info`, top InstancedMesh entries and scene groups for any query (with `--compare <port>` for two-server diffs)                                                                                                                 |
| `cpuprofile-top.ts`                                      | Summarizes a V8 `.cpuprofile`: top functions by self time                                                                                                                                                                                                                      |
| `trace-frames.sh`                                        | Downloads `playwright-report-*` from a failed CI run (or reads a local `trace.zip`), samples `screencast/` frames, and prints `error-context.md` `data-*` lines                                                                                                                |

### Walking

Run `node --experimental-strip-types scripts/walk-sim.ts <room> <x,z> <x,z>`
to replay a single click-to-walk from the first point to the second. Coordinates
are in meters, in room space. Use world coordinates for `city`.

```sh
node --experimental-strip-types scripts/walk-sim.ts bookshop 0,4.6 -2,1
```

The script reports when the walker gets within 0.25 m of the target, where it
stopped, which portal it entered, or where it was after 60 simulated seconds.
It exits with 0 on arrival, 1 if the walk falls short, or 2 for invalid input.

### Archive

| File                                 | What it does                                                                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `ci/archive-run.sh`                  | Copies a CI run's files into a permanent release on `dpologdvinity/daydaze-artifacts`; called by `screenshots.yml` and `record.yml` |
| `ci/archive-sweep.ts` (+ `.test.ts`) | Copies expiring artifacts (screenshots, recordings, reports, profiles) to permanent releases; run daily by `archive-sweep.yml`      |

### Asset import and build

Each `import-*.sh` wraps a Blender script under `art/` (where there is one) and `gltf-transform` to write optimized GLBs into `public/models/`. Sources, licenses and credits are recorded in `docs/assets.md` and `src/game/core/credits.ts`; several scripts expect downloaded packs under `/tmp` (see each header).

The [appearance scripts](appearance/README.md) handle the appearance gallery, character lab save plugin, closet face previews and hair anchors.

The [asset scripts](assets/README.md) fetch textures, fabrics and Freesound previews, generate infill and audio, and post-process garden crops.

The [CI scripts](ci/README.md) handle quality checks, `docs-only` and catch-up selection, workflow guards, and artifact archiving.

The [hair bake helpers](hair-bake/README.md) back the manual `hair-bake.yml` workflow, and the [hair batches](hair-batches/README.md) rebuild single hairstyles by hand.

The [merge train](merge-train/README.md) groups and checks PRs for `merge-train.yml`.

The [Mixamo download utilities](mixamo-downloads/README.md) help prepare downloaded animation files for the mocap pipeline.

The [screenshot and recording scripts](shots/README.md) capture shots and MP4 recordings, pick PR shots, carry approvals across merges, and build galleries.

| File                                            | What it does                                                                                                                            |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `import-animals.sh`                             | Animals and fish into `public/models/animals/`                                                                                          |
| `import-cars.sh`                                | Road cars (and low-detail twins) into `public/models/cars/`                                                                             |
| `import-el.sh`                                  | The El train cars into `public/models/el/`                                                                                              |
| `import-fair.sh`                                | The Fairground's gondola, carousel horse and coaster pieces into `public/models/fair/`                                                  |
| `import-train.sh`                               | The Amusement Park's kiddie train into `public/models/fair/`                                                                            |
| `import-farm.sh`                                | Farm crops, soil plots, buildings and props into `public/models/farm/`                                                                  |
| `import-forest.sh`                              | Forest trail trees, logs, rocks and plants into `public/models/forest/`                                                                 |
| `import-garden.sh`, `import-garden-dressing.sh` | Community garden crops and props into `public/models/garden/`; the dressing script downloads from Poly Pizza and needs `with-env.sh`    |
| `assets/fix-garden-crop-alpha.py`               | Makes the garden crop GLBs opaque by rewriting each material's base color alpha (run after `import-garden.sh`)                          |
| `import-home.sh`                                | Apartment furniture into `public/models/home/`                                                                                          |
| `import-marina.sh`                              | Marina ships and props into `public/models/marina/`                                                                                     |
| `import-motels.sh`                              | Beachside cottages and Suburbia homes                                                                                                   |
| `import-nature.sh`, `import-trees.sh`           | Trees, bushes, flowers and grass into `public/models/nature/` (and palms into `public/models/street/`)                                  |
| `import-ocean.sh`                               | Reef props and gulls into `public/models/ocean/`                                                                                        |
| `import-speedway.sh`                            | Speedway oval assets into `public/models/speedway/`                                                                                     |
| `import-street.sh`                              | The street kit (crosswalks, manholes, bollards) into `public/models/street/`                                                            |
| `import-transit.sh`                             | Bus, van and bus stop into `public/models/transit/`                                                                                     |
| `import-vendors.sh`                             | Street vendor props into `public/models/vendors/`                                                                                       |
| `import-yards.sh`                               | Block-yard props into `public/models/yards/`                                                                                            |
| `optimize-doll.sh`                              | Compresses the doll parts Blender wrote into `public/models/doll/`, with a lower-detail twin of each                                    |
| `optimize-opponents.sh`                         | Compresses the Paintball and Laser Tag opponents into `public/models/opponents/`                                                        |
| `pruneMorphs.ts` (+ `pruneMorphs.test.ts`)      | Drops shape keys that move no vertices of a mesh; run by `optimize-doll.sh`                                                             |
| `trimClips.ts`                                  | Drops redundant bone channels from an animation GLB; run by `optimize-opponents.sh`                                                     |
| `mocap-metas.ts`                                | Writes per-pack mocap metadata from the committed catalog so `art/doll/blender/mocap.py` can re-bake one pack                           |
| `mixamo-gait.mjs`                               | Measures a Mixamo walk's knee flex and thigh pitch from its FBX, to pick walks                                                          |
| `assets/gen-infill.ts`                          | Writes `src/game/city/buildings/infill.generated.ts`, the plan that fills the city's empty blocks; rerun after changing the city layout |
| `prepare-city-copper.ts`                        | Converts collected CC0 copper textures into shared roof textures                                                                        |
| `assets/fetch-textures.ts`                      | Downloads CC0 PBR texture sets (Poly Haven, ambientCG) into `public/textures/`                                                          |
| `assets/gen-sounds.mjs`                         | Generates sound effects and music beds with ElevenLabs into `public/audio/` (costs credits; run through `with-env.sh`)                  |
| `assets/freesound.mjs`                          | Searches and downloads Freesound previews (CC0 and CC-BY)                                                                               |
| `shots/build-recordings.sh`                     | Builds recorded sounds in `public/audio/` from Freesound previews                                                                       |
| `build-hobby-recordings.sh`                     | Cuts CC0 Freesound originals into short mono Opus hobby effects in `public/audio/`                                                      |
| `tripo.sh`                                      | Runs the Tripo 3D CLI scoped to this repo (key in git-ignored `.tripo-home/`); costs credits, ask first                                 |

### Environment

| File          | What it does                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `with-env.sh` | Runs one command with keys from the git-ignored `.env` loaded, without printing the file: `bash scripts/with-env.sh <command>` |

## Notes

- Never print `.env`; use `with-env.sh` for anything that needs keys.
- Meshy, Tripo and ElevenLabs cost credits: ask the owner before running paid generation.
- Locally, run Blender and gltf-transform work under `nice -n 19`, one Blender at a time.
