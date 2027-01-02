# Solid Physics, Climbing, and Auto-Sit Design

Status: partly implemented (phases 1-5 in PR #1416 / lives in `src/game/core/solids.ts`, `src/game/city/citySolids.ts`; phase 6 online `y` sync tracked in #2338)

Real-world movement rules for Daydaze: players cannot walk through cars or solid objects, can climb onto and stand on climbable-height surfaces, and automatically sit when walking into a chair, bench, or seat instead of passing through it. Walkable outdoor ground (grass, medians, shoreline) is handled separately by PR #1358.

Paths: `src/game/solids.ts` is now `src/game/core/solids.ts`; `CITY_SOLIDS` lives in `src/game/city/citySolids.ts`. PRs #1356 and #1358 have merged.

## Intent and the Why

Today, pedestrian collision in `src/game/area.ts` is pure 2D ground-plane polygons (`WalkArea.blockers`). Buildings, trees, lamp posts, market stalls, park pieces, and gas stations block walking, while kerb-parked cars (`PARKED_CARS`), the player's own parked car, stopped traffic, and most street furniture/clutter (`FURNITURE`, `CLUTTER`) do not. Vertical movement does not exist on land: `player.pos.y` stays `0`, and `src/client/world/jump.ts` only plays an in-place animation clip. Seats (`src/game/seats.ts`) only trigger when clicked or tapped, and city benches/picnic tables are missing from `SEATS`.

This breaks immersion immediately when walking down a street. This design gives the game consistent, real-world physical rules without sacrificing multiplayer determinism, Node unit testability, or the low-tier frame budget.

## Goals, Non-Goals, and Anti-Goals

### Goals

- Block walking through parked cars, the player's own parked car, stopped or slow traffic, street furniture, street clutter, and solid room furniture.
- Support real elevation (`y`), gravity, falling off edges, and landing on the highest solid surface below the player's feet.
- Enforce three clear height tiers relative to the player's current feet:
  - **Knee-high or lower (`<= 0.50 m`)**: automatic step-up when walking into the object (curbs, steps, low ledges, bags, low rims).
  - **Waist-high / climbable (`> 0.50 m` and `<= 1.50 m`)**: pressing the jump/climb key near the object climbs/mantles onto its top surface (car hoods/trunks, trash cans, dumpsters, planters, benches when jumped on, low walls). Standing on a car hood puts the cabin roof within climb reach of the next jump/climb press.
  - **Too tall (`> 1.50 m`)**: solid wall that blocks movement (buildings, poles, trees, tall vending machines, fences taller than reach).
- Give vehicles accurate oriented footprints and multi-tier tops (hood/trunk lower, cabin roof higher; bus/ambulance taller and boxier).
- Automatically sit (or lie) when walking into a chair, bench, stool, sofa, chaise lounger, or bed from its **front/seat side** instead of walking through it (with back and sides blocking as solid). City `bench`, `boardbench`, `picnic-table` benches, and `chaise` loungers are included. Ground picnic blankets stay walkable so crossing the park lawn never forces a sit.
- Show `bicycle` props on the low tier too (using the existing `bicycle-lo.glb` twin, within the low-tier budget) so solid physics is identical across quality tiers and no solid prop is invisible.
- Keep the design modular so driving collision against parked cars (#765) can reuse the same oriented-box vehicle footprints.

### Non-Goals

- Rigid-body ragdolls, physics impulses, or knocking over trash cans, cones, bikes, or bags (separate future enhancement).
- Installing a WASM physics engine (e.g., Rapier).
- Changing outdoor ground walkability (covered by PR #1358).
- Replacing `src/game/city/traffic/carHits.ts` / `src/game/city/traffic/streetKnocks.ts` car-vs-pedestrian knockback behavior for fast-moving traffic.
- Full online protocol redesign in this first pass (see Online / Multiplayer below).

### Anti-Goals

- Never let frame drops, tab suspensions, or long click-to-walk steps tunnel through walls, fences, or cars.
- Never trap players permanently inside a prop, parked car, or seat (always provide safe push-out/escape and seat-exit grace).
- Never let wall-mounted or elevated props (`y >= 1.50 m`, such as window flower boxes, hanging planters, wisteria, AC units, and fire escapes) create invisible ground-level blockers.
- Never allocate per-frame objects inside `useFrame` or regress the low-tier frame budget (under 250 draw calls, under 600k triangles, at most 4 real lights).
- Never re-seat the player the instant they press a movement key to stand up from a seat.

## Constraints

- **Pure game logic**: All collision, climbing, gravity, and auto-sit trigger rules live in `src/game/` with zero React or three.js imports, tested via `node --experimental-strip-types --test`.
- **Measured asset bounds**: GLB files under `public/models/` use quantized mesh accessors (`KHR_mesh_quantization`), so raw JSON accessor min/max values are not meters. A helper script (e.g., using `@gltf-transform/core`, three.js, or Blender) must measure true world-space bounds and record them in generated/checked data instead of eyeballing heights.
- **Coordinate with active PRs**:
  - PR #1356 adds stamina-backed running/sprinting and `JUMP_CODES` (`KeyQ`, `Slash`) plus `Space` in `src/client/world/PlayerController.tsx` and `src/client/world/jump.ts`.
  - PR #1358 adds outdoor ground walkability to `CITY_AREA.surfaces`.
- **Walk-in interiors**: Walk-in buildings already replace their solid footprint with wall segments and doorways (`src/game/city/buildings/walkIns.ts`); keep those apertures unobstructed and respect floor-local placement heights.

## Decisions vs. Builder Calls

**Decided by the owner:**

- Cannot walk through cars or solid objects.
- Can climb onto and stand on reasonable-height objects.
- Knee-high obstacles step up automatically; waist-high obstacles require the jump/climb key.
- Walking into a chair, bench, or seat from its front/seat side sits (or lies) you down automatically if realistic for that seat; back and sides block you.
- Parked bicycles are shown on Low quality too so they stay solid across every graphics tier.
- Real-world physical rules: if you can do it in real life, you can do it in the game; if you cannot, you cannot.
- Walkable city grass/land is handled in PR #1358, not here.

**Our defaults / architectural calls (please flag if you want any changed):**

- Pure TypeScript spatial collision + elevation solver in `src/game/` rather than adding Rapier.
- Height constants: `KNEE_HEIGHT = 0.50 m` (auto step-up), `CLIMB_MAX_HEIGHT = 1.50 m` (jump/climb reach), `BODY_HEIGHT = 1.70 m` (headroom check).
- Real rendered ground elevation via `groundHeightAt(x, z)`: `0.14 m` on sidewalks/boardwalk, `0.04 m` on road asphalt, `0 m` on park/open land (matching `CityFurniture.tsx`, `clutter.ts`, `vegetation.ts`, `boardwalk.ts`, and `trafficBodies.ts`), so feet line up cleanly with props and car hoods/roofs.
- Exact car dimensions derived from `BODY_LENGTH` and `BODY_WHEELS` in `src/game/driving/bodies.ts` / `wheels.ts`, plus measured heights from the GLBs.
- Multi-box car silhouettes: hood + cabin + trunk (or box for `ambulance`/`schoolbus`).
- Moving traffic only acts as a solid walking blocker when slow (`|speed| < 0.5 m/s`, matching `MIN_HIT_SPEED` in `carHits.ts`); faster traffic keeps its existing knock/stumble behavior in `carHits.ts` / `streetKnocks.ts`.
- `STREET_FURNITURE` (`src/game/city/street/vegetation.ts`) ground planters, hedges, and low flower-boxes (`y < 1.5 m`) are included in `CITY_SOLIDS` after a doorway-clearance audit; `low: 0` decorative foliage (`herb-3`, `ivy`, `ivy-2`, `ivy-3`) stays pass-through.
- `CITY_SOLIDS` stays separate from `CITY_BLOCKERS` so unrelated `isBlocked` callers stay stable; `carApproachRoute` (`src/game/city/traffic/carRoute.ts`) and `seats.ts:withOpenApproach` query `CITY_SOLIDS` so "Get in car" and seat approaches route around parked cars and props (`streetKnocks.ts` and `PetFollower.tsx` can follow separately).
- `role: "seat"` intercepts before knee-high auto-step-up when approached from the front/seat side at floor level. Pressing jump/climb still lets you climb onto a bench or chair top.
- Ground `BLANKET_SEATS` stay walkable (no forced auto-sit when crossing a blanket); chairs, benches, sofas, bar stools, `chaise` loungers, and beds (`lie?: true`) auto-sit/auto-lie from their open front/seat side.
- Standalone rooms use `JUMP_CODES` (`KeyQ`, `Slash`) from PR #1356 for jump/climb (leaving `Space` to room minigames); `CITY_AREA` (streets + walk-ins) supports both `Space` and `JUMP_CODES`.
- Existing baked jump animation clip plays during a climb/mantle until dedicated mantle/climb-up animations are authored.
- Static + dynamic solids stay lightweight and anchored (no rigid-body pushing/knocking props over yet).

## Architecture

### 1. Solid Volume Model (`src/game/solids.ts`)

A pure module extending the existing 2D `WalkArea` model without breaking existing callers (`stepInArea` and `isBlocked` remain valid for flat queries).

```ts
export type SolidShape =
  | { kind: "obb"; cx: number; cz: number; hx: number; hz: number; yaw: number }
  | { kind: "poly"; points: readonly Vec2[] }
  | { kind: "cylinder"; cx: number; cz: number; r: number };

export type SolidRole = "solid" | "seat";

export type SolidVolume = {
  id: string;
  shape: SolidShape;
  /** Bottom elevation of the volume in world meters (aligned to `groundHeightAt`: 0.14 sidewalk/boardwalk, 0.04 road, 0 open land/floor). */
  baseY: number;
  /** Top elevation of the volume in world meters (`Infinity` for full-height walls/buildings). */
  topY: number;
  role: SolidRole;
  /** True if a player can jump/climb onto `topY` when within reach. */
  climbable: boolean;
  /** Optional seat metadata when `role === "seat"`. */
  seatId?: string;
  /** Forward unit direction `[sin(yaw), cos(yaw)]` of the open seat face, for front-only auto-sit checks. */
  seatFacing?: readonly [number, number];
};
```

Key spatial operations:

- **8 m bucketed spatial grid** (mirroring `src/game/area.ts`) cached per static list via `WeakMap`, so city queries only test nearby volumes.
- **Dynamic query list** for cars (parked + player car + slow traffic) checked via a small reusable scratch buffer with zero per-frame allocations.
- **Signed distance / push-out** helpers for circle-vs-OBB, circle-vs-cylinder, and circle-vs-polygon, returning minimum translation vector (MTV) and outward normal.
- **Support height query** (`supportAt(solids, x, z, feetY, bodyRadius)`): returns the highest `topY` under the player's footprint where `topY <= feetY + KNEE_HEIGHT` (plus base ground level `groundY`).
- **Climb candidate query** (`climbTarget(solids, x, z, yaw, feetY, bodyRadius)`): looks along the player's forward arc (`~0.75 m` reach, `±60°` cone) for the nearest climbable solid where:
  - `topY > feetY + KNEE_HEIGHT`
  - `topY <= feetY + CLIMB_MAX_HEIGHT`
  - The landing spot on top has headroom (`>= BODY_HEIGHT` clear above `topY`) and fits inside `WalkArea` surfaces (except cars parked on streets, which are already on road surfaces).

### 2. Measured Dimensions & Prop Classification (`src/game/city/solidDimensions.ts`)

Every `FurnitureKind` in `src/game/city/street/furniture.ts` is classified once from measured GLB world bounds (scale `1`, multiplied per instance by `spot.scale`):

- **Solid & climbable (box/cylinder with real height)**: `trashcan`, `trashbags`, `bag`, `dumpster`, `hydrant`, `mailbox`, `newsbox`, `planter`, `flower-box` (when `y < 1.5`), `picnic-table`, `bikerack`, `bicycle` (promoted to low tier with `bicycle-lo.glb`, checking low-tier budget), `cone`, `sandcastle`, `basket`, `rowboat`, `popcorn-cart`, `hotdog-cart`, `kiosk-market`, `kiosk-vendor`, `kiosk-booth`, `court` (low rim ignored if flat).
- **Seats (auto-sit on walk-in, climbable via jump)**: `bench`, `boardbench`, `chaise`, and the bench sides of `picnic-table`.
- **Tall / non-climbable solids (`topY > 1.50 m` or thin post)**: `lamp`, `utilitypole`, `trafficlight`, `sign-stop`, `sign-noparking`, `meter`, `vending`, `hedge`, `palm`, `palm-2`, `gazebo` pillars, `busstop` frame/back panel, `fence-chain`, `fence-wood` (if `<= 1.50 m`, climbable; if taller, solid wall), `lifeguard`.
- **Pass-through / non-blocking**: `blanket`, `towel`, `duck`, `rail` (handled if edge barrier, else solid waist-high rail), `ivy`, `ivy-2`, `ivy-3`, `herb-3`, `ivy-arch` / `rose-arch` (walk-through archway: only side pillars block, never a full box!), and any prop placed at `spot.y >= 1.50 m` (`wisteria`, `hanging-planter`, upper `flower-box`, `acunit`, `acunit-2`, `fireescape`, `fireescape-r`).

**Cars (`src/game/city/traffic/carSolids.ts`)**:

Build oriented boxes per `BodyKey` (`sedan`, `hatch`, `suv`, `coupe`, `sports`, `cop`, `taxi`, `ambulance`, `schoolbus`) and `jeepney`:

- Footprint width/length come from `BODY_LENGTH` and `BODY_WHEELS` (same source as `src/game/city/traffic/traffic.ts` `crashState`).
- Heights come from measured GLBs (approximately: sedans/coupes/sports hood `~0.85 m`, roof `~1.40 m`; SUV hood `~1.05 m`, roof `~1.75 m` — climb onto hood first, then roof; ambulance/schoolbus single tall box `~2.4–2.9 m`, non-climbable from ground).
- Wait: **yaw convention check!** `traffic.ts` and `PARKED_CARS` use `0` facing `+x`, while `walk.ts` uses `0` facing `+z`. `carSolids.ts` must normalize explicitly and be unit-tested against rendered car corners in `ParkedCars.tsx` / `Traffic.tsx`.
- Reusable helper `carObb(x, z, yaw, body)` can be imported directly by `src/game/city/traffic/drive.ts` when implementing #765 (driving into parked cars).

### 3. Static & Dynamic Solid Sources

- **City static solids** (`CITY_SOLIDS`):
  - Existing `CITY_BLOCKERS` become `role: "solid"`, `baseY: 0`, `topY: Infinity`, `climbable: false` (except where a specific prop like the fountain rim or low planter gets an explicit measured height in a later pass).
  - `FURNITURE` (avenue, park, boardwalk, yards, plaza) filtered through `solidDimensions.ts`.
  - `CLUTTER` (extra trashcans, trashbags, bags, newsboxes, bicycles, utility poles) filtered through `solidDimensions.ts`.
  - `STREET_FURNITURE` (`src/game/city/street/vegetation.ts`) ground planters, hedges, and low flower-boxes (`y < 1.5`), excluding `low: 0` decorative foliage (`herb-3`, `ivy`, `ivy-2`, `ivy-3`).
  - Elevation alignment: `groundHeightAt(x, z)` returns rendered surface height (`0.14` sidewalk/boardwalk, `0.04` road asphalt, `0` park/open ground), and each prop/car solid adds its rendered `y` so `baseY` and `topY` match the visible mesh.
  - Careful audit of overlap with `BASE_SOLIDS` and walk-in doorways: do not duplicate lamp/tree/fountain blockers if already covered, and verify spawned positions (city spawn, walk-in door thresholds, bus stops, car entry spots) remain clear.
  - Keep `CITY_BLOCKERS` untouched in Phase 2 so unrelated `isBlocked` callers stay stable, while updating `carApproachRoute` (`src/game/city/traffic/carRoute.ts`) and `seats.ts:withOpenApproach` to query `CITY_SOLIDS`.
  - Update `FURNITURE_RANGE.bicycle` in `src/game/city/street/furniture.ts` from `[0, 50]` to a low-tier range (e.g., `[22, 50]`, using `bicycle-lo.glb`) and verify `src/game/city/budget.test.ts` stays within budget.
- **City dynamic solids** (supplied each fixed step without reallocating):
  - `PARKED_CARS` (static array, indexed once on load in an 8 m grid).
  - Player's own parked car (`HOME_PARKING` or current saved parked car position/yaw/body, omitted while the player is driving it).
  - Active `TrafficCar` instances whose `|speed| < MIN_HIT_SPEED` (0.5 m/s) or halted/crashed. Faster moving traffic keeps triggering `carHits.ts` / `streetKnocks.ts` so a speeding car knocks you rather than pinning you inside its hitbox.
- **Rooms**:
  - `roomArea(room)` keeps supporting 2D `blockers` (treated as `topY: Infinity` by default).
  - `SEATS`, `WALK_IN_SEATS`, and `homeSeats` generate `role: "seat"` volumes sized around each cushion footprint and height (`seat.height`, typically `0.45–0.50 m`).
  - Room-specific climbable furniture (e.g., apartment sofas/tables/beds, café tables) can opt into explicit `topY` heights in Phase 5 without changing the solver.

### 4. Auto-Sit Rules (`src/game/seats.ts` & `src/client/world/Seats.tsx`)

- **Trigger (front/seat side only)**: Walking horizontally into a `role: "seat"` solid at feet elevation near `seat.baseY` (within `<= 0.30 m` vertically, so jumping/standing on top of a bench does **not** pull you into a sit) triggers auto-sit **only when approaching from the open front/seat side** — i.e., the contact vector from seat center to player aligns with `seatFacing` (dot product `> 0.35`, roughly `±70°` front arc; back and sides act as solid walls). This check runs **before** knee-high auto-step-up so walking into a `0.45–0.50 m` chair seats you instead of stepping onto it. Pressing jump/climb still lets you climb onto the bench/chair top.
- **Eligible seat types**: Chairs, benches (`bench`, `boardbench`, `picnic-table` benches), sofas, bar stools (even `0.80 m` height, when approached from the open side), `chaise` loungers (auto-lie), and beds (`lie?: true`, auto-lie from an open side). Ground `BLANKET_SEATS` stay walkable (no auto-sit when crossing a blanket; click/button still sits).
- **Facing & approach**: Uses the seat's defined `at`, `height`, `yaw`, and `hold` pose; starts `seatMove` from the player's current contact point instead of snapping.
- **Exit grace**: When the player presses a movement key or clicks away to stand up, record `lastSeatId` and `seatExitGrace = 0.65 s` (or until distance from the seat exceeds `BODY_RADIUS + seatRadius + 0.15 m`). That prevents walking past or standing up from immediately re-seating the player.
- **City benches**: Generate `Seat` records deterministically from `FURNITURE` items of kind `bench`, `boardbench`, `picnic-table` (two opposing bench sides, or four seats), and `chaise` (reclined/lie pose matching existing `lie?: true` support). A `bench` at ~2 m wide gives 2–3 distinct seat slots so you sit where you walked in instead of teleporting to its center.
- **Occupied seats**: Skip auto-sit on seats occupied by an NPC diner (`FOOD_DINERS`, `VENUE_FOLK`) or another player, falling back to plain solid blocking.
- **Click-to-sit**: Continues working unchanged. Clicking a seat walks to `approach` and sits; walking straight into its front side also sits immediately.

### 5. Fixed-Step 3D Solver (`src/game/walker.ts` + `src/game/solids.ts`)

Extend `Walker` with minimal vertical state (defaults keep all existing tests passing):

```ts
export type ClimbState = {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  t: number;
  duration: number;
  solidId: string;
};

// Added to Walker (optional / defaulted by createWalker):
// y: number;          // feet elevation above floor (0 on ground)
// vy: number;         // vertical velocity, m/s
// grounded: boolean;
// supportId: string | null;
// climb: ClimbState | null;
// lastSeatId: string | null;
// seatExitCooldown: number;
```

Per fixed step (`SIM_STEP = 1 / SIM_HZ`):

1. **Active climb**: If `walker.climb` is set, advance `t` over `duration` (`0.30–0.45 s` scaled by climb height). Arc `x, z, y` smoothly up over the front edge and onto `to`. Clear `climb` on completion, set `grounded = true`, `y = to[1]`, `supportId = climb.solidId`. Cancel cleanly if the support disappears (e.g., player's car drove away or moved).
2. **Jump / climb press**:
   - Check `climbTarget(...)` first when grounded (or falling near a ledge). If a valid waist-high ledge is ahead, start `walker.climb` (spends stamina/energy if integrated with PR #1356).
   - Otherwise, if grounded, apply upward jump velocity (`JUMP_VY` calibrated for realistic hop height `~0.65 m`, gravity `GRAVITY = 20 m/s²`) and trigger the jump clip.
3. **Horizontal movement**:
   - Subdivide steps larger than `BODY_RADIUS` (up to 64 substeps, matching `area.ts`).
   - Test `WalkArea.surfaces` bounds (still respecting walls/water edges).
   - Test overlapping solids in vertical band `[feetY, feetY + BODY_HEIGHT]` for front-side seats first (before knee-high auto-step-up):
     - If overlapping a `role: "seat"` (not in exit grace, unoccupied, `|feetY - seat.baseY| <= 0.30`, and approaching within the `seatFacing` front cone), return `{ autoSit: seatId }` and stop horizontal movement into the seat.
   - Otherwise, test overlapping solids in vertical band `[feetY + KNEE_HEIGHT, feetY + BODY_HEIGHT]` and resolve MTV push-out + wall slide along tangents (same 45°/90° corner sliding spirit as `area.ts`).
4. **Automatic knee-high step-up & ground snap**:
   - Base floor elevation is `groundHeightAt(x, z)` (`0.14 m` sidewalk/boardwalk, `0.04 m` road asphalt, `0 m` park/open ground in city; `0` in flat rooms).
   - Compute `support = supportAt(..., walker.pos[0], walker.pos[1], walker.y, BODY_RADIUS)`.
   - If `walker.grounded` and `support.y > walker.y` and `support.y - walker.y <= KNEE_HEIGHT`, step smoothly up to `support.y` (visually damped in `PlayerController.tsx` so camera/feet don't pop).
   - If `walker.grounded` and `support.y < walker.y` and `walker.y - support.y <= 0.20`, snap down (prevents tiny bumps from triggering a brief falling state on curbs/steps).
   - Otherwise if `walker.y > support.y`, set `grounded = false`.
5. **Gravity & landing**:
   - When `!grounded`, integrate `vy -= GRAVITY * dt` and `y += vy * dt`.
   - Clamp to `support.y` when falling onto a solid or ground (`vy <= 0 && y <= support.y`), zero `vy`, set `grounded = true`, `supportId = support.id`.
6. **Unstick / recovery**:
   - If the player ends up inside a full-height solid at step start (e.g., exiting a car beside a curb prop, loading an old save, or a traffic car halting over them), push out along the shortest MTV to the nearest clear position; if none exists within `2 m`, fall back to `topY` if climbable and clear, else leave at `from` without teleporting across buildings.
7. **Support movement (optional Phase 5)**:
   - If standing on a dynamic car that begins moving (`speed < 3 m/s`), carry the player by the car's horizontal delta; if it accelerates faster than `3 m/s` or turns sharply, trigger a stumble/knockdown via `carHits.ts` / `reactions.ts`.

### 6. Client Integration

- **`src/client/world/PlayerController.tsx`**:
  - Read `player.walk.y` (when dry / not riding a slide or sitting) instead of always `0`, damping only the visual step-up offset (`~0.08 s`) so standing on a car or climbing onto a dumpster feels solid without snapping.
  - Keep `swimY` taking precedence in water (`wet !== "dry"`).
  - Pass static + dynamic solid lookup into the walker step.
  - Trigger `climbOrJump` on `Space` (in `CITY_AREA`) and `JUMP_CODES` (`KeyQ`/`Slash` in all rooms, matching PR #1356). Allow climbing while walking (`Shift`/WASD held) — unlike the old stationary-only jump guard in `PlayerController.tsx`.
  - Apply `autoSit` result by delegating to `Seats.tsx` (shared `sitInSeat(seat)` helper, no duplicated `startSit` logic).
  - Keep camera/name tag pinned to actual `player.pos.y` (already follows `drawnPos`!).
  - Expose debug attributes on canvas (`data-player-y`, `data-grounded`, `data-support`, `data-climbing`) for Playwright assertions and CI screenshot verification.
- **`src/client/world/ParkedCars` & `Traffic`**:
  - Expose a lightweight read-only handle (e.g., `dynamicCarSolids` module store with zero allocations) so `PlayerController.tsx` can query nearby parked/player/stopped-traffic car OBBs each fixed tick without coupling React state.
- **Click-to-walk on top of objects**:
  - When a user clicks directly on a climbable object's mesh (or parked car), keep its hit point as target; if the walker hits a waist-high climbable solid blocking its click target, auto-trigger a climb only if the original click target was above/on top of that solid (otherwise stop cleanly beside it). Wait — or let keyboard jump/climb handle waist-high while click-to-walk stops at walls unless clicking onto the top surface. Keeping both consistent respects the owner's "waist high should be jump/climb key; knee high should be automatic" rule!

### 7. Online / Multiplayer Considerations

- Keep the existing server movement protocol backward compatible in Phase 1–4.
- Peer positions today send `[x, z, yaw]` (floor-keyed for walk-ins). Follow-up issue: add optional `y` + `climbing` + `supportId` (clamped server-side to valid height above ground/climbable props) so friends see each other standing on cars and climbing dumpsters.
- Server-side validation must never allow arbitrary flying (`y` bounded by nearby solid `topY` plus max jump apex).

### 8. Performance & Risk Check

- **Zero allocations in `useFrame`**: Reuse scratch vectors, MTV outputs, and dynamic query arrays.
- **Spatial bucketing**: Static city props/furniture/clutter and `PARKED_CARS` live in 8 m WeakMap-cached grids. Walking checks at most a few nearby boxes/cylinders per fixed tick (microseconds).
- **Doorway & spawn safety**: Add a unit test asserting every room spawn, walk-in doorway threshold, city `HOME_PARKING` exit point, and bus stop pad is not trapped inside any solid or seat.
- **No accidental soft-locks**: Audit narrow sidewalk spots (e.g., between a building facade, trashcan, and parked car) so at least `2 * BODY_RADIUS = 0.70 m` clear width remains, or ensure the prop itself is climbable (`<= 1.50 m`) so the player can always get over or around it.

## Phased Delivery Plan

Each phase ships as its own small, reviewable PR:

1. **Phase 1 — Pure 3D solid solver (`src/game/solids.ts`, `src/game/walker.ts`)**:
   - `SolidVolume`, spatial grid, OBB/cylinder/polygon push-out, `supportAt`, `climbTarget`.
   - Extend `Walker` with `y`, `vy`, `grounded`, `climb`, gravity, knee auto-step, waist climb, unstick.
   - Unit tests covering all height tiers, diagonal sliding, tunneling prevention, and zero-overlap recovery.
2. **Phase 2 — Measured dimensions & city static solids**:
   - Script to extract true world-space bounding boxes from quantized GLBs under `public/models/`.
   - `groundHeightAt(x, z)` returning `0.14 m` sidewalk/boardwalk, `0.04 m` road asphalt, `0 m` park/open ground.
   - `src/game/city/solidDimensions.ts` + `CITY_SOLIDS` wired from `FURNITURE`, `CLUTTER`, and ground `STREET_FURNITURE` (filtering out elevated/wall-mounted props, `low: 0` ivy/herbs, and arch openings).
   - Update `FURNITURE_RANGE.bicycle` to draw on low tier (`bicycle-lo.glb`) and verify `src/game/city/budget.test.ts` stays within budget.
   - `src/game/city/traffic/carSolids.ts` shared OBB builder for `PARKED_CARS` and player's car (also reusable by #765).
   - Wire `carApproachRoute` (`src/game/city/traffic/carRoute.ts`) and `seats.ts:withOpenApproach` to `CITY_SOLIDS`.
   - Audit test verifying spawns, doorways, and key paths are unblocked.
3. **Phase 3 — Client verticality, climbing & parked cars (`PlayerController.tsx`, `jump.ts`)**:
   - Coordinate cleanly with PR #1356 (`JUMP_CODES`, stamina).
   - Enable `y`/gravity/auto-step-up/jump-to-climb in the city against `CITY_SOLIDS` + `PARKED_CARS` + player's own parked car.
   - Expose `data-player-y`, `data-grounded`, `data-support`, `data-climbing`.
   - Capture CI screenshots showing standing on a car hood/roof and blocked by a trash can/car.
4. **Phase 4 — Auto-sit on seats & city benches**:
   - Generate `Seat` records for `FURNITURE` `bench`, `boardbench`, `picnic-table`, `chaise`.
   - Trigger `startSit` automatically when walking into any unoccupied seat at floor level.
   - Add exit grace/cooldown so standing up never re-seats immediately.
   - Verify jumping onto a bench works without forced sitting.
5. **Phase 5 — Stopped traffic & indoor furniture heights**:
   - Feed halted/slow `TrafficCar` OBBs into dynamic solids.
   - Optional carry/knock-off if a car starts moving while someone stands on it.
   - Add climbable heights for major room furniture (walk-in venues inside `CITY_AREA`, plus standalone rooms like `apartment` using `JUMP_CODES`).
6. **Phase 6 — Online `y` sync & driving parity (#765)**:
   - Reuse `carObb` from `carSolids.ts` in `src/game/city/traffic/drive.ts` to close #765.
   - Add optional validated `y` replication so multiplayer peers see each other on top of cars and props.
