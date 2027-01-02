# Solid Physics, Climbing, and Auto-Sit Implementation Plan

Status: done for phases 1 to 5 (PR #1416); #765 is closed. Phase 6's online `y` sync (Task 10) is not started, see the tracking issue linked in the PR.

Paths since moved (now ...): `src/game/solids.ts` is `src/game/core/solids.ts`; `stepWalker3D` and `markSeatExit` live in `src/game/walker3d.ts`; `areaTypes.ts` and `walk.ts` are under `src/game/core/`; the city street modules (`dressing.ts`, `furniture.ts`, `vegetation.ts`) are under `src/game/city/street/` and `ground.ts`, `clutter.ts` under `src/game/city/buildings/`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add real-world solid collision, knee-high automatic step-up, waist-high jump/climb, multi-tier car rooftops, and front-side auto-sit on seats/benches across Daydaze.

**Architecture:** Build a pure, deterministic, allocation-free 3D solid-volume solver (`src/game/solids.ts`) with an 8 m spatial grid alongside the existing `WalkArea` polygon checks. Wire measured GLB bounds, real ground elevations (`0.14 m` sidewalk/boardwalk, `0.04 m` road, `0 m` open ground), city props/clutter/ground vegetation, parked cars, and generated city bench seats in separate phased PRs. Coordinate client jump/climb wiring in `PlayerController.tsx` with PR #1356 (`JUMP_CODES`) and walkable grass with PR #1358.

**Tech Stack:** TypeScript (strict, no `any`), Node test runner (`node --experimental-strip-types --test`), React Three Fiber / Three.js client, existing GLB models under `public/models/`.

**Spec:** [docs/specs/2026-12-23-solid-physics-design.md](../specs/2026-12-23-solid-physics-design.md)

## Global Constraints

- Pure logic in `src/game/` has zero React or three.js imports and is tested with `node --experimental-strip-types --test <file>`.
- Work strictly in git worktrees (`.worktrees/<name>` branched from `origin/main`), never in the main checkout. Symlink `node_modules` from the main checkout; never run `npm install` in a worktree.
- Run Prettier only on touched files; let CI run full `npm run verify`, `npm run lint`, and `npm run typecheck`.
- Every file starts with a header comment matching its neighbors; American spelling; strict TypeScript (`no any`, no unsafe `as`).
- Height constants: `KNEE_HEIGHT = 0.50`, `CLIMB_MAX_HEIGHT = 1.50`, `BODY_HEIGHT = 1.70`, `BODY_RADIUS = 0.35`, `GRAVITY = 20`, `STEP_DOWN_SNAP = 0.20`, `SEAT_EXIT_GRACE = 0.65`, front-side auto-sit dot threshold `> 0.35` (`±70°` cone).
- GLB files under `public/models/` use `KHR_mesh_quantization`; never use raw JSON accessor min/max as meters.
- Low-tier render budget stays under 250 draw calls, under 600k triangles, and at most 4 real lights (`src/game/city/budget.test.ts`).
- Zero per-frame allocations inside `useFrame`.
- Never place elevated/wall-mounted props (`y >= 1.50`) or `low: 0` decorative foliage (`herb-3`, `ivy`, `ivy-2`, `ivy-3`) into `CITY_SOLIDS`.
- `bicycle` is promoted to Low tier using `bicycle-lo.glb` so solid physics is identical across tiers.
- Keep `CITY_BLOCKERS` untouched in Phase 2 so unrelated `isBlocked` callers stay stable; update `carApproachRoute` and `seats.ts:withOpenApproach` to query `CITY_SOLIDS`.
- Ground `BLANKET_SEATS` stay walkable (no forced auto-sit); chairs, benches, sofas, bar stools, `chaise` loungers, and beds (`lie?: true`) auto-sit/auto-lie from their open front/seat side.
- Coordinate `JUMP_CODES` (`KeyQ`, `Slash`) in standalone rooms and `Space` + `JUMP_CODES` in `CITY_AREA` with PR #1356.

## Review Focus

- **Large frame deltas or long click-to-walk steps** must not tunnel through a thin fence, car door, or wall — subdivide steps to `<= BODY_RADIUS` (max 64 substeps) and pin a test crossing a `0.15 m`-thick wall in one `1.8 m` step.
- **Yaw convention mismatch between vehicles and walker**: `PARKED_CARS` and `TrafficCar` use `0` facing `+x`, whereas `walk.ts` uses `0` facing `+z` — pin a test checking the exact world-space corners of a parked sedan at `yaw = 0` and `yaw = Math.PI / 2`.
- **Standing up from an auto-seated bench or chair** must not immediately re-seat the player on the very next frame — pin a test confirming `seatExitCooldown` prevents re-sitting while exiting the front cone.
- **Jumping onto vs walking into a `0.45–0.50 m` seat**: walking horizontally into the front face must auto-sit (intercepting before knee auto-step-up), whereas bumping the back/side blocks as solid and pressing jump/climb lands cleanly on top without triggering auto-sit.
- **Elevated / archway props (`flower-box` at `y: 1.5`, `wisteria`, `hanging-planter`, `acunit`, `fireescape`, `ivy-arch`, `rose-arch`)**: must never create invisible blockers at ground level — pin a test walking straight under every archway center and beneath elevated florist window boxes.

---

## File Structure

### Phase 1 (PR 1 — Pure 3D solid solver)

- Create: `src/game/solids.ts` — `SolidShape`, `SolidRole`, `SolidVolume`, 8 m WeakMap-cached spatial index, circle-vs-OBB/cylinder/poly MTV push-out, `supportAt`, `climbTarget`, `autoSitCandidate`, `unstickFromSolids`.
- Create: `src/game/solids.test.ts` — unit tests for shapes, grid indexing, support height, climb cone/headroom, auto-sit front-cone vs back/side, tunneling, unstick.
- Modify: `src/game/walker.ts` — add optional/defaulted vertical & seat-exit fields (`y`, `vy`, `grounded`, `supportId`, `climb`, `lastSeatId`, `seatExitCooldown`) and `stepWalker3D` (keeping `stepWalker` backward compatible).
- Modify: `src/game/walker.test.ts` — add tests for knee auto-step, waist climb, too-tall block, gravity landing, exit grace, and step subdivision.

### Phase 2 (PR 2 — Measured bounds, ground heights, city static solids, parked cars, routing)

- Create: `scripts/measure-solid-bounds.mjs` — reads quantized GLBs via `three`/GLTFLoader or `@gltf-transform/core` and outputs measured meters per model (no runtime dependency added).
- Create: `src/game/city/solidDimensions.ts` — generated/checked prop classification table (`topY`, shape, `climbable`, `role`) for `FurnitureKind` + tests.
- Create: `src/game/city/traffic/carSolids.ts` — `carObb`, `carTierSolids` (hood/cabin/trunk or box for heavy bodies), `PARKED_CAR_SOLIDS` + `src/game/city/traffic/carSolids.test.ts`.
- Modify: `src/game/city/buildings/ground.ts` — add `groundHeightAt(x: number, z: number): number` (`0.14` sidewalk/boardwalk, `0.04` road asphalt, `0` park/open ground) + `src/game/city/buildings/ground.test.ts`.
- Modify: `src/game/city/street/furniture.ts` — promote `FURNITURE_RANGE.bicycle` from `[0, 50]` to `[22, 50]` (uses `bicycle-lo.glb`) + verify `src/game/city/budget.test.ts`.
- Create: `src/game/city/citySolids.ts` — builds `CITY_SOLIDS` from `CITY_BLOCKERS`, `FURNITURE`, `CLUTTER`, and ground `STREET_FURNITURE` (excluding elevated props, `low: 0` ivy/herbs, arch centers, and duplicates) + `src/game/city/citySolids.test.ts` (spawn/doorway/arch audit).
- Modify: `src/game/city/traffic/carRoute.ts` + `src/game/city/traffic/carRoute.test.ts` — consult `CITY_SOLIDS` + `PARKED_CAR_SOLIDS` so "Get in car" walks around parked cars and street props.
- Modify: `src/game/seats.ts` (in `withOpenApproach`) — check `CITY_SOLIDS` for city seats so seat approach points never sit inside a parked prop.

### Phase 3 (PR 3 — Client verticality, climbing, gravity, parked cars)

- Create: `src/client/city/traffic/carSolidStore.ts` — zero-allocation read-only handle for player's parked car (and later stopped traffic) read by `PlayerController.tsx`.
- Modify: `src/client/world/jump.ts` — expose climb/jump trigger compatibility with PR #1356 (`JUMP_CODES`).
- Modify: `src/client/world/PlayerController.tsx` — call `stepWalker3D` in `CITY_AREA`, apply damped step-up visual `y`, wire `Space` (city) and `JUMP_CODES` to `climbOrJump` (allowing climbing while walking), publish `data-player-y`, `data-grounded`, `data-support`, `data-climbing`.
- Modify: `src/client/city/traffic/ParkedCars.tsx` & `src/client/city/CityScene.tsx` — wire dynamic player-car solid handle.

### Phase 4 (PR 4 — Auto-sit & city benches)

- Create: `src/game/city/citySeats.ts` — generates `Seat` records from `FURNITURE` `bench`, `boardbench`, `picnic-table`, and `chaise` (multiple slots per 2 m bench; `lie: true` on `chaise`), plus `src/game/city/citySeats.test.ts`.
- Modify: `src/game/seats.ts` — merge `CITY_FURNITURE_SEATS` into `seatsIn("city")`, exclude `BLANKET_SEATS` from auto-sit solid roles, build `seatSolidsOf(room, seats)` helper emitting `role: "seat"` with `seatFacing`.
- Modify: `src/client/world/Seats.tsx` & `src/client/world/PlayerController.tsx` — share `sitInSeat(seat)` helper; trigger auto-sit when `stepWalker3D` returns `autoSit`; set `lastSeatId` and `seatExitCooldown` on stand-up.

### Phase 5 (PR 5 — Stopped traffic & indoor furniture heights)

- Modify: `src/client/city/traffic/Traffic.tsx` — publish slow/halted `TrafficCar` (`|speed| < MIN_HIT_SPEED`) into `carSolidStore` using reusable scratch arrays (zero per-frame allocations).
- Modify: `src/game/walker.ts` — optional support horizontal delta carry for slow-moving car support (`< 3 m/s`) and knock-off callback when exceeding threshold.
- Modify: room/walk-in furniture definitions (`src/game/home/decor.ts`, walk-in interiors) to supply climbable `topY` heights and enable `stepWalker3D` + `JUMP_CODES` climbing in standalone rooms (e.g., `apartment`).

### Phase 6 (PR 6 — Driving parity #765 & online `y` sync)

- Modify: `src/game/city/traffic/drive.ts` + `src/game/city/traffic/drive.test.ts` — import `carObb` from `src/game/city/traffic/carSolids.ts` to collide with `PARKED_CARS` (closes #765).
- Follow-up PR for `src/net/` + `server/` — add optional server-validated `y` and `supportId` to peer position updates so multiplayer peers see each other on cars and props without enabling flying cheats.

---

## Phase 1 Tasks: Pure 3D Solid Solver

### Task 1: Implement `src/game/solids.ts`

**Files:**

- Create: `src/game/solids.ts`
- Test: `src/game/solids.test.ts`

**Interfaces:**

- Consumes: `Vec2`, `nearestPointOnPolygon`, `pointInPolygon` from `./walk.ts`; `BODY_RADIUS` from `./areaTypes.ts`.
- Produces:
  - Constants: `KNEE_HEIGHT = 0.50`, `CLIMB_MAX_HEIGHT = 1.50`, `BODY_HEIGHT = 1.70`, `STEP_DOWN_SNAP = 0.20`, `SEAT_EXIT_GRACE = 0.65`, `SEAT_FRONT_DOT = 0.35`, `CLIMB_REACH = 0.75`, `CLIMB_CONE_DOT = 0.5`.
  - Types: `SolidShape`, `SolidRole`, `SolidVolume`, `MtvResult`, `SupportResult`, `ClimbCandidate`, `SolidQuerySource`.
  - Functions:
    - `queryNearbySolids(statics: readonly SolidVolume[], dynamics: readonly SolidVolume[], x: number, z: number, pad: number, out: SolidVolume[]): number`
    - `circleVsSolidMtv(cx: number, cz: number, r: number, solid: SolidVolume, out: MtvResult): boolean`
    - `supportAt(statics: readonly SolidVolume[], dynamics: readonly SolidVolume[], x: number, z: number, feetY: number, groundY: number, radius: number): SupportResult`
    - `climbTarget(statics: readonly SolidVolume[], dynamics: readonly SolidVolume[], x: number, z: number, yaw: number, feetY: number, radius: number): ClimbCandidate | null`
    - `autoSitCandidate(solids: readonly SolidVolume[], x: number, z: number, feetY: number, radius: number, lastSeatId: string | null, exitCooldown: number, occupied?: ReadonlySet<string>): SolidVolume | null`
    - `unstickFromSolids(statics: readonly SolidVolume[], dynamics: readonly SolidVolume[], x: number, z: number, feetY: number, radius: number): Vec2`

- [ ] **Step 1: Write failing tests in `src/game/solids.test.ts`**
      Cover:
  - `obb`, `cylinder`, and `poly` circle push-out MTV points outward and separates to exact `radius`.
  - `queryNearbySolids` uses the 8 m WeakMap grid and returns a rotated OBB crossing bucket boundaries.
  - `supportAt` returns `groundY` when clear, picks highest `topY <= feetY + KNEE_HEIGHT`, ignores volumes strictly above `feetY + KNEE_HEIGHT`, and ignores volumes far off center.
  - `climbTarget` returns a waist-high climbable solid (`topY = 0.90`, `feetY = 0`) ahead within `CLIMB_REACH`, returns `null` when facing away, returns `null` when `topY <= KNEE_HEIGHT`, returns `null` when `topY > CLIMB_MAX_HEIGHT`, and returns `null` when another solid blocks headroom (`[topY, topY + BODY_HEIGHT]`).
  - `autoSitCandidate` matches when approaching a seat from its `seatFacing` side (dot `> 0.35`) with `|feetY - baseY| <= 0.30`, rejects back and side contacts, rejects when `feetY > baseY + 0.30` (standing on top), rejects when `seatId === lastSeatId && exitCooldown > 0`, and rejects occupied seat IDs.
  - `unstickFromSolids` pushes a circle spawned inside a solid out to the nearest clear edge within `2 m`.

- [ ] **Step 2: Run test to verify it fails**
      Run: `node --experimental-strip-types --test src/game/solids.test.ts`
      Expected: FAIL (`Cannot find module './solids.ts'`).

- [ ] **Step 3: Implement `src/game/solids.ts`**
      Use an 8 m bucketed WeakMap grid for `statics`, identical to `src/game/area.ts`. Transform circle centers into local OBB space (`dx = cx - obb.cx`, `dz = cz - obb.cz`, un-rotate by `obb.yaw`) for exact corner/face MTV. Keep scratch objects module-private and avoid allocations in `queryNearbySolids` and `circleVsSolidMtv`.

- [ ] **Step 4: Run tests to verify pass**
      Run: `node --experimental-strip-types --test src/game/solids.test.ts`
      Expected: PASS (all cases).

- [ ] **Step 5: Commit**
      `git add src/game/solids.ts src/game/solids.test.ts && git commit -m "feat(game): add pure 3D solid volume solver"`

### Task 2: Extend `src/game/walker.ts` with `stepWalker3D`

**Files:**

- Modify: `src/game/walker.ts`
- Modify: `src/game/walker.test.ts`

**Interfaces:**

- Consumes: `src/game/solids.ts` exports; `WalkArea`, `stepInArea`, `clampToArea` from `./area.ts`.
- Produces:
  - `ClimbState = { from: readonly [number, number, number]; to: readonly [number, number, number]; t: number; duration: number; solidId: string }`
  - `Walker3DFields` (added to `Walker` with defaults in `createWalker`): `y: number`, `vy: number`, `grounded: boolean`, `supportId: string | null`, `climb: ClimbState | null`, `lastSeatId: string | null`, `seatExitCooldown: number`.
  - `Step3DOptions = { statics: readonly SolidVolume[]; dynamics?: readonly SolidVolume[]; groundHeightAt?: (x: number, z: number) => number; jumpPressed?: boolean; occupiedSeats?: ReadonlySet<string> }`
  - `Step3DResult = { moved: boolean; portal: Portal | null; autoSit: string | null; jumped: boolean; climbed: boolean; landed: boolean }`
  - `JUMP_VY = 5.1` (apex `~0.65 m` at `GRAVITY = 20 m/s²`), `stepWalker3D(walker, area, intent, dt, speedScale, options): Step3DResult`.
  - `markSeatExit(walker: Walker, seatId: string): void` (sets `lastSeatId`, `seatExitCooldown = SEAT_EXIT_GRACE`).

- [ ] **Step 1: Write failing tests in `src/game/walker.test.ts`**
      Cover:
  - Knee-high box (`topY = 0.40`): walking into it auto-steps `walker.y` up to `0.40` and `grounded === true`.
  - Curb step-down (`0.14 -> 0.04`): snaps cleanly to `0.04` while staying `grounded === true` (`<= STEP_DOWN_SNAP`).
  - Waist-high box (`topY = 1.00`): walking into it stops at the face (wall slide); pressing `jumpPressed: true` starts `walker.climb`, advances over `duration` (`0.30–0.45 s`), and finishes grounded at `y = 1.00`.
  - Too-tall box (`topY = 2.00`): blocks walking and `jumpPressed: true` performs a normal hop (`vy = JUMP_VY`) without climbing.
  - Falling off a `1.00 m` box: accelerates under `GRAVITY = 20` and lands at `groundY = 0` with `landed: true`.
  - Large step (`1.8 m`) toward a `0.15 m`-thick wall: subdivided step stops on the entry side without tunneling through.
  - Front-side seat (`topY = 0.48`, `role: "seat"`): walking into front face returns `autoSit` before knee auto-step-up; walking into back blocks without `autoSit`; after `markSeatExit`, walking away for `0.3 s` does not re-trigger `autoSit`.
  - Jumping onto a seat (`jumpPressed: true` near seat) climbs onto `y = 0.48` without triggering `autoSit`.

- [ ] **Step 2: Run test to verify it fails**
      Run: `node --experimental-strip-types --test src/game/walker.test.ts`
      Expected: FAIL (`stepWalker3D` not exported).

- [ ] **Step 3: Implement `stepWalker3D` and `markSeatExit` in `src/game/walker.ts`**
      Follow the 6-step order from Spec §5: (1) advance active climb, (2) jump/climb press (`climbTarget` before normal hop), (3) subdivided horizontal step checking front-side seats before `[feetY + KNEE_HEIGHT, feetY + BODY_HEIGHT]` solid MTV + wall-slide, (4) knee step-up & `STEP_DOWN_SNAP`, (5) gravity & landing, (6) `unstickFromSolids` safety at step start. Leave existing `stepWalker` untouched so flat rooms keep passing until migrated.

- [ ] **Step 4: Run tests to verify pass**
      Run: `node --experimental-strip-types --test src/game/walker.test.ts src/game/solids.test.ts`
      Expected: PASS.

- [ ] **Step 5: Commit**
      `git add src/game/walker.ts src/game/walker.test.ts && git commit -m "feat(game): add stepWalker3D with gravity, climbing, and seat triggers"`

---

## Phase 2 Tasks: Measured Bounds, Ground Heights, City Solids & Parked Cars

### Task 3: Measure GLB bounding dimensions and add `src/game/city/solidDimensions.ts`

**Files:**

- Create: `scripts/measure-solid-bounds.mjs`
- Create: `src/game/city/solidDimensions.ts`
- Create: `src/game/city/solidDimensions.test.ts`

**Interfaces:**

- Consumes: `FurnitureKind`, `FURNITURE_KINDS` from `./furniture.ts`; `BodyKey`, `BODY_KEYS` from `../driving/bodies.ts`.
- Produces:
  - `SolidDim = { kind: "obb"; hx: number; hz: number; height: number; climbable: boolean; role: "solid" | "seat" | "arch" | "skip" } | { kind: "cylinder"; r: number; height: number; climbable: boolean; role: "solid" | "skip" }`
  - `FURNITURE_SOLIDS: Readonly<Record<FurnitureKind, SolidDim>>`
  - `CAR_HEIGHTS: Readonly<Record<BodyKey | "jeepney", { hoodY: number; roofY: number; trunkY: number; hoodLen: number; cabinLen: number; boxOnly?: true }>>`

- [ ] **Step 1: Write `scripts/measure-solid-bounds.mjs`**
      Use `@gltf-transform/core` (or `three` already in `node_modules`) to load each `.glb` under `public/models/cars/`, `street/`, `park/`, `garden/`, `beach/`, `yards/` and print exact dequantized world-space `[sizeX, sizeY, sizeZ]` and `[minY, maxY]`. For cars, sample vertex Y bounds across nose, center cabin, and tail slices to capture `hoodY`, `roofY`, and `trunkY`.

- [ ] **Step 2: Write failing test `src/game/city/solidDimensions.test.ts`**
      Assert:
  - Every `FurnitureKind` in `FURNITURE_KINDS` has an entry in `FURNITURE_SOLIDS`.
  - `blanket`, `towel`, `duck`, `herb-3`, `ivy`, `ivy-2`, `ivy-3`, `wisteria`, `hanging-planter`, `acunit`, `acunit-2`, `fireescape`, `fireescape-r` have `role: "skip"`.
  - `ivy-arch` and `rose-arch` have `role: "arch"`.
  - `bench`, `boardbench`, `chaise` have `role: "seat"`.
  - `trashcan`, `dumpster`, `planter`, `hydrant`, `mailbox`, `newsbox`, `bicycle` have `climbable: true` and positive measured dimensions matching the script output (within `0.05 m`).
  - Every `BodyKey` + `"jeepney"` has positive `CAR_HEIGHTS` where `hoodY <= roofY` and `trunkY <= roofY`.

- [ ] **Step 3: Run test to verify it fails, then implement `src/game/city/solidDimensions.ts` with measured output**
      Run `node scripts/measure-solid-bounds.mjs`, populate `solidDimensions.ts` verbatim from its output.

- [ ] **Step 4: Run test to verify pass**
      Run: `node --experimental-strip-types --test src/game/city/solidDimensions.test.ts`
      Expected: PASS.

- [ ] **Step 5: Commit**
      `git add scripts/measure-solid-bounds.mjs src/game/city/solidDimensions.ts src/game/city/solidDimensions.test.ts && git commit -m "feat(city): measure GLB solid bounds for furniture and cars"`

### Task 4: Add `groundHeightAt` and promote `bicycle` to Low tier

**Files:**

- Modify: `src/game/city/buildings/ground.ts`
- Modify: `src/game/city/buildings/ground.test.ts`
- Modify: `src/game/city/street/furniture.ts`

**Interfaces:**

- Produces:
  - `SIDEWALK_HEIGHT = 0.14`, `ROAD_HEIGHT = 0.04`
  - `groundHeightAt(x: number, z: number): number` (`0.14` sidewalk/boardwalk, `0.04` road asphalt, `0` park/grass/beach/open land).

- [ ] **Step 1: Write failing tests in `src/game/city/buildings/ground.test.ts`**
      Assert road center (`[0, 0]`) returns `0.04`, avenue sidewalk (`[0, 10]`) returns `0.14`, boardwalk deck returns `0.14`, park lawn center returns `0`, beach sand returns `0`.

- [ ] **Step 2: Run test to verify it fails**
      Run: `node --experimental-strip-types --test src/game/city/buildings/ground.test.ts`

- [ ] **Step 3: Implement `groundHeightAt` in `src/game/city/buildings/ground.ts` and update `FURNITURE_RANGE.bicycle` in `src/game/city/street/furniture.ts`**
      Use `ROAD_EDGES`/`roadRect` (asphalt `0.04`), `CITY_SURFACES` sidewalk/boardwalk surfaces (`0.14`), else `0`. Change `bicycle: [0, 50]` to `bicycle: [22, 50]` (matching its `-lo.glb` twin already listed in `FURNITURE_LOD`).

- [ ] **Step 4: Run targeted tests including budget check**
      Run: `node --experimental-strip-types --test src/game/city/buildings/ground.test.ts src/game/city/budget.test.ts`
      Expected: PASS (if `budget.test.ts` exceeds limits due to `bicycle-lo`, tune low range down to the highest passing value and note it).

- [ ] **Step 5: Commit**
      `git add src/game/city/buildings/ground.ts src/game/city/buildings/ground.test.ts src/game/city/street/furniture.ts && git commit -m "feat(city): add groundHeightAt and show bicycles on low tier"`

### Task 5: Build `src/game/city/traffic/carSolids.ts` and `src/game/city/citySolids.ts`

**Files:**

- Create: `src/game/city/traffic/carSolids.ts`
- Create: `src/game/city/traffic/carSolids.test.ts`
- Create: `src/game/city/citySolids.ts`
- Create: `src/game/city/citySolids.test.ts`
- Modify: `src/game/city/traffic/carRoute.ts`
- Modify: `src/game/city/traffic/carRoute.test.ts`
- Modify: `src/game/seats.ts` (`withOpenApproach`)

**Interfaces:**

- Consumes: `BODY_LENGTH`, `BODY_WHEELS` (`../driving/bodies.ts`, `../driving/wheels.ts`), `PARKED_CARS`, `FURNITURE` (`./dressing.ts`), `CLUTTER` (`./clutter.ts`), `STREET_FURNITURE` (`./vegetation.ts`), `CITY_AREA` (`./layout.ts`), `FURNITURE_SOLIDS`, `CAR_HEIGHTS` (`./solidDimensions.ts`), `groundHeightAt` (`./ground.ts`).
- Produces:
  - `carObb(x: number, z: number, yaw: number, body: BodyKey | "jeepney"): SolidShape` (normalizing traffic yaw `0 = +x` to walk/OBB yaw `0 = +z`, reusable by `#765` in `drive.ts`).
  - `carTierSolids(id: string, x: number, z: number, yaw: number, body: BodyKey | "jeepney", baseY: number, out: SolidVolume[]): number` (writes hood/cabin/trunk OBBs or 1 box for `ambulance`/`schoolbus`/`jeepney`, zero allocations).
  - `PARKED_CAR_SOLIDS: readonly SolidVolume[]`
  - `CITY_SOLIDS: readonly SolidVolume[]` (derived from `CITY_AREA.blockers` + `FURNITURE` + `CLUTTER` + ground `STREET_FURNITURE`; skips `y >= 1.5`, `role: "skip"`, and archway centers while generating two side-pillar cylinders for `role: "arch"`).

- [ ] **Step 1: Write failing tests in `carSolids.test.ts` and `citySolids.test.ts`**
      Pin:
  - `carObb` for a sedan at `(0, 0)` with `yaw = 0` stretches along **X** (half-length `2.25` on X, half-width on Z); at `yaw = Math.PI / 2` stretches along **Z**.
  - `carTierSolids` for a sedan emits 3 tiers (hood `<` cabin roof `>` trunk) whose `baseY` sits at `0.04` (`ROAD_HEIGHT`); climbing hood -> cabin is each `<= 1.50 m`.
  - `citySolids.test.ts` verifies:
    - Every archway (`ivy-arch`, `rose-arch`) has an open walkable center (`unblocked`).
    - Elevated florist `flower-box` (`y: 1.5`), `wisteria`, `hanging-planter`, `acunit`, `fireescape` emit zero ground-level solids.
    - Walk-in doorway thresholds, city spawn, `HOME_PARKING` exit spot, and bus stop pads are clear of solids.
    - `CITY_AREA.blockers` itself is unchanged.
  - `carRoute.test.ts` verifies `carApproachRoute` detours around a parked car sitting directly on the straight-line path.

- [ ] **Step 2: Run tests to verify failure**
      Run: `node --experimental-strip-types --test src/game/city/traffic/carSolids.test.ts src/game/city/citySolids.test.ts src/game/city/traffic/carRoute.test.ts`

- [ ] **Step 3: Implement `carSolids.ts`, `citySolids.ts`, update `carRoute.ts` and `seats.ts:withOpenApproach`**
      Update `withOpenApproach` in `src/game/seats.ts` to reject approach points blocked by `CITY_SOLIDS` (at floor height) in addition to `isBlocked`.

- [ ] **Step 4: Run tests to verify pass**
      Run: `node --experimental-strip-types --test src/game/city/traffic/carSolids.test.ts src/game/city/citySolids.test.ts src/game/city/traffic/carRoute.test.ts src/game/seats.test.ts`
      Expected: PASS.

- [ ] **Step 5: Commit**
      `git add src/game/city/traffic/carSolids.ts src/game/city/traffic/carSolids.test.ts src/game/city/citySolids.ts src/game/city/citySolids.test.ts src/game/city/traffic/carRoute.ts src/game/city/traffic/carRoute.test.ts src/game/seats.ts && git commit -m "feat(city): add static city solids, car OBBs, and solid-aware routing"`

---

## Phase 3 Tasks: Client Verticality, Climbing & Parked Cars

### Task 6: Wire `stepWalker3D` and dynamic car solids in `PlayerController.tsx`

**Files:**

- Create: `src/client/city/traffic/carSolidStore.ts`
- Modify: `src/client/world/jump.ts`
- Modify: `src/client/world/PlayerController.tsx`
- Modify: `src/client/city/traffic/ParkedCars.tsx`
- Modify: `src/client/city/CityScene.tsx`

**Interfaces:**

- Consumes: `CITY_SOLIDS`, `PARKED_CAR_SOLIDS`, `carTierSolids`, `groundHeightAt`, `stepWalker3D`.
- Produces:
  - `carSolidStore`: zero-allocation scratch buffer filled by `CityScene` (player's parked car when not driving) and later `Traffic.tsx` (Phase 5).
  - Canvas debug attributes: `data-player-y`, `data-grounded`, `data-support`, `data-climbing`.

- [ ] **Step 1: Rebase/check PR #1356 integration**
      Inspect `origin/main` for `JUMP_CODES` (`KeyQ`, `Slash`) and stamina hook in `PlayerController.tsx` and `jump.ts`; adapt cleanly without regressing stamina or jump costs.

- [ ] **Step 2: Create `src/client/city/traffic/carSolidStore.ts` and update `src/client/world/jump.ts`**
      Keep a preallocated `SolidVolume[]` scratch array with `setPlayerParkedCar(...)` and `collectDynamicSolids(out)` (zero allocations per frame).

- [ ] **Step 3: Wire `stepWalker3D` in `src/client/world/PlayerController.tsx`**
  - In `CITY_AREA`, pass `CITY_SOLIDS` + `PARKED_CAR_SOLIDS` + `carSolidStore` dynamic solids + `groundHeightAt`.
  - Allow `Space` (city) and `JUMP_CODES` to trigger `jumpPressed` even while walking (`Shift`/WASD held) so players can walk up to a car hood and press jump to climb it.
  - Visually damp only step-up offset (`THREE.MathUtils.damp(..., 18, dt)`) so climbing onto a hood/curb feels crisp without popping; let `swimY` win whenever `wet !== "dry"`.
  - Write `data-player-y`, `data-grounded`, `data-support`, and `data-climbing` only when values change.

- [ ] **Step 4: Wire player's parked car into `carSolidStore` in `src/client/city/CityScene.tsx`**
      Clear it while `driving.session?.kind === "city"`.

- [ ] **Step 5: Push PR, verify CI browser checks & capture screenshots**
      Capture CI screenshots standing on a car hood/roof, stopped against a trash can/car, and walking onto a sidewalk curb (`gh workflow run screenshots.yml ...`). Inspect every screenshot before approving `screenshot-review`.

---

## Phase 4 Tasks: Auto-Sit & City Benches

### Task 7: Generate city bench/lounger seats and wire front-side auto-sit

**Files:**

- Create: `src/game/city/citySeats.ts`
- Create: `src/game/city/citySeats.test.ts`
- Modify: `src/game/seats.ts`
- Modify: `src/client/world/Seats.tsx`
- Modify: `src/client/world/PlayerController.tsx`

**Interfaces:**

- Consumes: `FURNITURE` (`./dressing.ts`), `Seat` (`../seats.ts`), `SolidVolume` (`../solids.ts`), `stepWalker3D` / `markSeatExit` (`../walker.ts`).
- Produces:
  - `CITY_FURNITURE_SEATS: readonly Seat[]` (multiple seat slots per 2 m `bench`/`boardbench`, 2 opposing bench rows per `picnic-table`, `lie: true` on `chaise`).
  - `seatSolidsOf(seats: readonly Seat[]): SolidVolume[]` (skips `BLANKET_SEATS`; sets `role: "seat"`, `climbable: true`, `seatId`, `seatFacing: [Math.sin(yaw), Math.cos(yaw)]`, `baseY: groundHeightAt(...)` in city or `0` in rooms).

- [ ] **Step 1: Write failing tests in `src/game/city/citySeats.test.ts` and `src/game/seats.test.ts`**
      Assert:
  - Every city `bench` and `boardbench` yields >= 2 seat slots facing outward along its rendered yaw.
  - `chaise` seats have `lie: true`.
  - `BLANKET_SEATS` produce zero `role: "seat"` solids.
  - `seatSolidsOf` attaches accurate unit `seatFacing` matching `seat.yaw`.

- [ ] **Step 2: Run tests to verify failure**
      Run: `node --experimental-strip-types --test src/game/city/citySeats.test.ts src/game/seats.test.ts`

- [ ] **Step 3: Implement `citySeats.ts`, `seatSolidsOf`, shared `sitInSeat(seat)` helper in `Seats.tsx`, and hook `autoSit` + `markSeatExit` in `PlayerController.tsx`**
      Ensure standing up from any chair/bench via WASD calls `markSeatExit(player.walk, currentSeatId)` so the player never re-sits immediately.

- [ ] **Step 4: Run tests to verify pass**
      Run: `node --experimental-strip-types --test src/game/city/citySeats.test.ts src/game/seats.test.ts src/game/walker.test.ts`
      Expected: PASS.

- [ ] **Step 5: Push PR, verify CI screenshots of auto-sit on a city bench and jumping onto a bench top**

---

## Phase 5 Tasks: Stopped Traffic & Room Furniture Heights

### Task 8: Stopped traffic blocking & standalone room climbing

**Files:**

- Modify: `src/client/city/traffic/Traffic.tsx`
- Modify: `src/client/city/traffic/carSolidStore.ts`
- Modify: `src/game/walker.ts`
- Modify: `src/game/home/decor.ts` (and room solid lists for walk-in venues + `apartment`)
- Modify: `src/client/world/PlayerController.tsx`

- [ ] **Step 1: Publish halted/slow `TrafficCar` (`|speed| < MIN_HIT_SPEED`) into `carSolidStore`**
      Use a preallocated scratch array in `Traffic.tsx` (zero allocations inside `useFrame`). Fast cars (`|speed| >= MIN_HIT_SPEED`) continue using `carHits.ts` / `streetKnocks.ts`.
- [ ] **Step 2: Add slow-moving support carry / knock-off in `stepWalker3D`**
      Test: standing on a parked/halted car that accelerates past `3 m/s` slides/knocks the player off instead of floating in midair.
- [ ] **Step 3: Add measured `topY` heights for apartment & walk-in furniture and enable `stepWalker3D` + `JUMP_CODES` in standalone rooms**
      Keep `Space` bound to minigames in standalone rooms; `Q`/`Slash` handles jump/climb there.
- [ ] **Step 4: Test, commit, and verify with CI screenshots inside a walk-in venue and apartment.**

---

## Phase 6 Tasks: Driving Parity (#765) & Online `y` Sync

### Task 9: Reuse `carObb` in `src/game/city/traffic/drive.ts` (Closes #765)

**Files:**

- Modify: `src/game/city/traffic/drive.ts`
- Modify: `src/game/city/traffic/drive.test.ts`

- [ ] **Step 1: Write failing test in `src/game/city/traffic/drive.test.ts`**
      Assert driving into a `PARKED_CARS` entry stops/deflects the car instead of passing through its footprint.
- [ ] **Step 2: Implement parked-car collision in `stepCityCar` reusing `carObb` from `src/game/city/traffic/carSolids.ts`**, testing against nearby parked cars using the 8 m grid.
- [ ] **Step 3: Run `node --experimental-strip-types --test src/game/city/traffic/drive.test.ts`, commit, open PR referencing `Closes #765`.**

### Task 10: Follow-up PR — Server-validated `y` sync for multiplayer peers

- Extend `src/net/` protocol and `server/` room validation with optional `y`, `supportId`, and `climbing` fields (backward compatible with older clients).
- Clamp incoming `y` server-side against nearby `CITY_SOLIDS` / `PARKED_CAR_SOLIDS` `topY` + max jump apex to prevent flying exploits.
- Render peers at replicated `y` in `src/client/net/`.

---

## Self-Review Check

- **Spec coverage:** Height tiers (`0.50 m` / `1.50 m` / `> 1.50 m`), multi-tier car rooftops, ground heights (`0.14` / `0.04` / `0`), `FURNITURE` + `CLUTTER` + ground `STREET_FURNITURE`, `bicycle` on Low, front-side auto-sit + `BLANKET_SEATS` exclusion + `lie: true` beds/chaises + bar stools, `carApproachRoute` + `withOpenApproach`, `JUMP_CODES` in standalone rooms, stopped traffic, `#765` shared `carObb`, online `y` sync — all mapped to Tasks 1–10.
- **Type consistency:** `SolidVolume`, `SolidShape`, `KNEE_HEIGHT`, `CLIMB_MAX_HEIGHT`, `BODY_HEIGHT`, `SEAT_EXIT_GRACE`, `stepWalker3D`, `markSeatExit`, `carObb`, `carTierSolids`, `groundHeightAt`, `CITY_SOLIDS`, `PARKED_CAR_SOLIDS`, `seatSolidsOf` match identically across every task.
- **Review Focus:** All 5 high-risk failure modes (tunneling, car yaw convention, auto-sit exit grace, front-only seat vs jump-onto-bench, elevated/archway props) have explicit failing-test assertions in Tasks 1, 2, 5, and 7.
