# High-Stakes City Life: Thrill Systems Specification

Status: partly implemented (heat and chases #209, courier runs #251 and street duels #252 are closed; backroom heists and safe-cracking #253 and chemical rush #254 are open). Approved direction from the 2026-11-19 brainstorm. The code layout in section 7 is the original plan: the shipped modules live in `src/game/wanted/`, `src/game/city/events/courier.ts`, `src/game/city/events/heist.ts`, `src/game/city/traffic/chase.ts` and `src/client/net/duel.ts`.

Tracking issues:

- [#209](https://github.com/dpologdvinity/daydaze/issues/209) (`feat(city): heat, chases and jail consequences for crime`)
- [#251](https://github.com/dpologdvinity/daydaze/issues/251) (`feat(city): smuggling courier runs with heat risk and cargo decay`)
- [#252](https://github.com/dpologdvinity/daydaze/issues/252) (`feat(city): open-city street drag duels, nitrous drafting, and cash betting`)
- [#253](https://github.com/dpologdvinity/daydaze/issues/253) (`feat(rooms): venue backroom infiltration and safe-cracking heists`)
- [#254](https://github.com/dpologdvinity/daydaze/issues/254) (`feat(effects): chemical rush sensory dilation and handling hazards`)

---

## 1. Vision & Core Principles

Per `docs/VISION.md`, Daydaze is "GTA meets IMVU": an open city to drive, explore, and get into trouble in. Trouble must have real stakes, unpredictability, and consequences:

1. **Trouble has teeth:** Getting caught means losing illicit cargo, forfeiting bets, paying bail, or spending time in City Jail.
2. **Skill-based evasion:** Players outdrive and outmaneuver pursuers using road geography, alleyways, drift maneuvers, and drafting—not combat or weapons on city streets.
3. **No guns on the street:** Guns remain restricted to game zones (Laser Tag, etc.) and personal apartments. Police enforce via interceptors, pit maneuvers, roadblocks, and physical apprehension.
4. **Networked parity:** Chases, street duels, and courier runs sync to room peers at 12 Hz with standard interpolation and peer delta framing.
5. **Age-tier safety:** All core driving, chases, heat, courier missions, and duels are available on 13+ servers. Illicit substance cargo and sensory chemical rushes remain strictly behind `ADULT_OK` (`src/game/core/age.ts`).

---

## 2. System 1: 5-Star Heat, Pursuits & City Jail (#209)

### 2.1 Heat Tiers

Heat is modeled as a numeric rating `0.0` to `5.0` tracked in player state (`src/game/city/heat.ts`).

| Tier                 | Trigger Threshold                            | Police Response                                             | Escape Conditions                                            |
| -------------------- | -------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ |
| **0 (Clear)**        | 0.0                                          | None. Standard civilian traffic.                            | None needed.                                                 |
| **★☆☆☆☆ (Alert)**    | 1.0 (Minor collision, reckless speeding)     | Nearby patrol squad flashes lights, tails player.           | Break line of sight for 15 seconds.                          |
| **★★☆☆☆ (Pursuit)**  | 2.0 (Shoplifting, fleeing Alert patrol)      | 1-2 active pursuit cruisers match speed, attempt to box in. | Break line of sight for 25 seconds or enter garage.          |
| **★★★☆☆ (Lockdown)** | 3.0 (Smuggling transit, ramming squad car)   | 3 cruisers, tactical PIT maneuvers, dynamic spike strips.   | Respray car at auto shop or 40s hidden cooldown.             |
| **★★★★☆ (Manhunt)**  | 4.0 (Failed venue heist, multi-car wreckage) | Cruisers + road blockades on major avenue bridges.          | Pay high-value fixer contact or respray car + ditch vehicle. |
| **★★★★★ (Maximum)**  | 5.0 (Prolonged felonious evasion)            | Full downtown gridlock pursuit, searchlights overhead.      | Survive 90-second cooldown without line of sight.            |

### 2.2 Apprehension & Jail Consequence

- **Busted trigger:** Vehicle brought to a full stop (< 1 m/s) with an active pursuer within 3.5 meters for 3 continuous seconds, or tackled on foot by a bouncer/officer.
- **Consequences:**
  - Car impounded to police impound lot (retrievable for fee).
  - Current courier cargo seized; escrowed duel bets forfeited.
  - Player teleported to the `jail` room (`ROOMS["jail"]`).
- **Release mechanisms:**
  - Pay bail via wallet cash.
  - Bail rhythm minigame (community service chore).
  - Wait out short sentence timer (1–3 minutes).
  - Triggers handwritten `state-released-from-jail` dialogue upon exit.

---

## 3. System 2: Smuggling Courier Runs (#251)

### 3.1 Contract Lifecycle

1. **Pickup:**
   - Accepted at street phone booths or from back-alley NPCs in Gallery Row, Marina alley, or Canal District.
   - Puts down a refundable cargo deposit from player wallet.
2. **Transit:**
   - Destination waypoint randomly chosen from distant district drop points (e.g. Docks, Speedway warehouse, Uptown club alley).
   - Dynamic countdown clock runs (e.g. 90 to 180 seconds).
   - Generates constant baseline Heat (Tier 2 minimum) while carrying contraband.
3. **Cargo Health & Decay:**
   - Cargo starts at 100% integrity.
   - High-impact vehicle collisions (> 15 m/s delta-v) subtract 15–25% integrity.
   - Final payout scales with remaining cargo health: `payout = baseReward × (cargoHealth / 100)`.
4. **Completion:**
   - Pulling into target drop marker delivers package, returns deposit, pays cash reward, and drops heat by 1 star.

---

## 4. System 3: Street Drag Duels & Nitrous Drafting (#252)

### 4.1 Peer Challenges & Escrow

- **Trigger:** Double-tap headlight flash (`H` key / HUD icon) when behind or next to another player vehicle.
- **Wager selection:** Quick HUD modal to propose bet ($50, $200, $1000, or custom wrap/rims).
- **Escrow:** Online session handles wager acceptance via `sendGame(targetPeerId, payload)`. Both deposits locked before race countdown.

### 4.2 Sprint Route & Checkpoints

- Race start selects an avenue sprint line (800m – 1500m) along existing `ROAD_NODES` / `ROAD_EDGES`.
- Synchronous 3-2-1 countdown on both clients.
- First vehicle bounding box to trigger destination finish line wins the escrow pool.

### 4.3 Nitrous & Drafting Mechanics

- **Slipstream drafting:** Driving directly within 12 meters behind an opponent car reduces aerodynamic drag by 20% and fills the Nitrous Meter over 3 seconds.
- **Near-miss charge:** Passing civilian traffic cars within 1.2 meters at > 20 m/s awards an instant 25% nitrous charge.
- **Nitrous boost:** Press `Space` / `Shift` to discharge nitrous: delivers +35% acceleration and +15% top speed for 2.5 seconds with exhaust flame particles and camera FOV kick.

---

## 5. System 4: Venue Backroom Infiltration & Safe Heists (#253)

### 5.1 Restricted Zones & Infiltration

High-end nightlife venues feature locked VIP management backrooms and vaults:

- **Velvet Room:** VIP safe behind lounge partition.
- **Casino / Arcade Bar:** Cage cash drop safe.
- **Marina Yacht:** Captain's private cabin vault.

### 5.2 Stealth & Detection

- **Guard cones:** Bouncers and security guards project dynamic vision cones (60-degree FOV, 6-meter range, blocked by scene geometry).
- **Laser grids:** Rotating or cycling infrared beams across vault doorways. Touching a beam trips the alarm instantly.
- **Keycard lift:** Approach a patrolling guard or VIP patron from behind outside their vision cone and hold interact for 2.5 seconds to pickpocket credentials.

### 5.3 Rhythm Safe-Cracking Minigame

- Interacting with the vault safe opens the safe-cracking interface.
- Utilizes the rhythm accuracy engine from `src/minigames/bassline/engine.ts`:
  - 3 tumbler rings rotate.
  - Player presses key on beat with tumbler clicks.
  - 3 clean hits crack the lock.
  - 2 consecutive misses trip the silent alarm, spawning venue bouncers and escalating player to 3-Star Heat upon exiting to the sidewalk.

---

## 6. System 5: Chemical Rush & Sensory Perception (#254)

### 6.1 Substance-Driven Driving & Perception Physics

All chemical effects integrate cleanly with `src/game/effects/substances.ts` and `src/client/effects/DrunkPost.tsx` (adult tier only):

1. **Adrenaline / Cocaine Rush:**
   - **Visual:** FOV shifts from standard 50° to 75° tunnel view; chromatic fringe on screen edges.
   - **Timescale:** World timescale dilates to `0.85x` (bullet-time perception for sharper reaction times).
   - **Handling:** Steering angular velocity multiplier increases by 35%, making high-speed vehicle control hyper-responsive and twitchy.
2. **Acid / Psychedelic Overdrive:**
   - **Visual:** Contrast and saturation bloom; street light tracers persist across screen buffer.
   - **Audio:** Procedural Web Audio introduces subtle Doppler-shifted phantom sirens and muffled urban reverberation.
   - **Spatial:** Road blocker boundaries appear to subtly breathe; minimap markers pulse.
3. **Alcohol / High Buzz:**
   - Vehicle steering exhibits input lag (120ms smoothing delay); camera sways rhythmically with chassis roll.

---

## 7. Architecture & Code Organization

```text
src/
├── game/
│   ├── city/
│   │   ├── heat.ts           # Pure logic: heat levels, decay curves, bust conditions
│   │   ├── heat.test.ts      # Unit tests for heat states and thresholds
│   │   ├── courier.ts        # Pure logic: cargo health, routes, reward calculations
│   │   ├── courier.test.ts   # Unit tests for delivery contracts
│   │   ├── duel.ts           # Pure logic: racing checkpoints, drafting, betting escrow
│   │   └── duel.test.ts      # Unit tests for duel outcomes
│   ├── heist/
│   │   ├── safecrack.ts      # Pure rhythm engine for vault safe-cracking
│   │   └── safecrack.test.ts # Unit tests for safe tumbler mechanics
│   └── effects/
│       └── rush.ts           # Handling multipliers and perception curves
├── client/
│   ├── city/
│   │   ├── PolicePursuit.tsx # Render component: pursuit AI, light-bars, sirens
│   │   ├── Roadblocks.tsx    # Spikes and barricade obstacles
│   │   └── StreetDuel.tsx    # Checkpoint markers, race countdown HUD, nitrous flames
│   ├── rooms/
│   │   └── shared/
│   │       ├── GuardCone.tsx # Vision cone geometry shader and collision checks
│   │       └── SafeModal.tsx # Tumbler minigame UI overlay
│   └── effects/
│       └── RushPost.tsx      # Shader pass: tunnel vision, time-dilation post-processing
```

---

## 8. Performance Budget & Quality Gates

1. **Frame rate:** 60 fps floor on mid/low-tier target hardware.
2. **Render calls:** Low-tier budget under 250 draw calls, under 300k triangles. Light-bars and sirens must be instanced (`InstancedMesh`); real dynamic lights capped at 4.
3. **Allocations:** Zero object or array allocations inside `useFrame` in pursuit or racing loops. Vector arithmetic reuses hoisted scratch instances (`Vector3`, `Matrix4`).
4. **Test coverage:** 100% test coverage for pure logic in `src/game/city/heat.ts`, `courier.ts`, `duel.ts`, and `safecrack.ts`.
