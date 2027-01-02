# Crowd-voted dance battles and duets at Pulse and the roller rink (#213)

Pulse (`src/client/rooms/nightlife/Pulse.tsx`) already has a timed dance-off
(`src/game/events/danceOff.ts`), a throbbing magenta dance-floor light, and a
full style-tagged move library (`src/game/dance/venueDances.ts`). The Starlite
Roller Disco (`src/game/venues/outdoors/rollerRink.ts`) already has a maple oval
floor and swing/disco nights. Paired emotes (`src/client/net/together.ts`)
already handle two-player invites, accepts, and mutes over the room's game
relay.

This spec adds the missing showpiece: **head-to-head dance battles** where two
players trade moves in the spotlight under a live **Hype** meter, hit combo
chains on the beat, and win the floor through a **positive-only crowd vote** —
both online against real players and offline against a styled NPC rival so
either venue pops even when you walk in alone.

The owner opted out of brainstorming questions and asked for the most fun,
immersive version. Every decision marked **my call** is the planner's and can
be overruled.

## Goals

- Turn Pulse and the Starlite Roller Disco into live battle floors with a clear
  3-round call-and-response format (Warm-up, Signature, Finale) that lasts
  about 45 seconds start to finish.
- Reward **style**, **variety**, and **timing**: repeating the same move fades
  fast, matching the venue or club-night style builds bonus hype, and hitting a
  beat-switch cue triggers a **Crowd Surge**.
- Give spectators an immediate, joyful role: live reaction taps (**Fire**,
  **Slay**, **Encore**) that drive the room's lighting pulse, camera energy,
  crowd cheers, and final verdict.
- Keep it playable offline on day one: when no player accepts (or offline),
  players can battle a named venue rival (DJ-picked NPC) judged by the room's
  seven-dancer crowd.
- Keep everything server-verified online via a small in-memory `RoomCore` tally
  (same trust model as the Catwalk fashion vote, #859).
- Zero new rooms, zero new 3D lights past the 4-light low-tier budget, zero new
  D1 tables, and zero new save fields beyond the existing `bests` map.

## Non-goals and anti-goals

- No free-text trash talk, no downvotes, no booing, and no public per-voter
  record: Daydaze is 13+, and battles should feel electric and celebratory,
  never like a pile-on.
- No bracket tournaments or cross-room matchmaking in v1. One active battle per
  floor at a time (a second pair waits or queues after the 45 s set).
- No server-owned coins or new wardrobe locks. Coins go through the existing
  prize desk (`src/game/economy/prizes.ts`); Fame XP stays excluded from
  client-submitted battle scores unless server-graded later.
- No AI-generated MC callouts. Any announcer/NPC battle lines are handwritten
  in `src/game/dialogue/`.
- No 18+ gating needed: Pulse and the Roller Rink stay all-ages for battles
  (existing venue alcohol rules remain separate behind `ADULT_OK`).

## Player experience

### 1. Call out (or step into the circle)

- **Online challenge:** Tap another player in Pulse or the Roller Disco and
  press **Challenge to battle** (right beside the existing paired-emote / duet
  invite in `PeerCard`). They get a compact **Battle challenge** toast with
  **Accept** / **Decline** and a 15 s countdown. Accepting clears both players'
  paired emotes and locks the battle circle.
- **Offline / Solo:** Open the venue's **Dance battle** panel and press
  **Battle the rival**. A named NPC matched to the venue's style (e.g.
  _Mina "808"_ at Pulse on hip-hop nights, _Sonny Glide_ at the Roller Disco on
  swing nights) rolls into the opposing spotlight.
- **Duet mode:** Existing paired-emote invites stay untouched, and a **Duet
  sync** toggle inside the battle invite lets two friends perform a co-op
  mirror routine instead of competing — same 3-round beat cues and crowd hype
  meter, scored together as a team.

### 2. The circle opens (visual & audio immersion)

The moment a battle starts, the room shifts into show mode using existing
geometry and light budget:

- **Floor spotlights:** Reuse Pulse's magenta/cyan point lights (and the rink's
  existing overhead/rim rig) to sweep between Challenger A (left/west mark) and
  Challenger B (right/east mark) on each turn. **Zero added lights.**
- **Crowd ring:** Nearby NPC dancers orient toward the circle and switch from
  idle loops to hype/cheer poses (`src/game/crowd.ts`) scaled by the live Hype
  meter.
- **Sound:** Procedural Web Audio cues (`src/audio/worldSounds.ts`):
  - 3-2-1-DROP intro chime + sub-bass drop on round start.
  - Crisp woodblock/clap tick on each move-switch cue window.
  - Rising `playCheer(level)` burst when a combo hits 3× or a spectator taps a
    reaction.
  - Final buzzer + victory fanfare (or shared chime for a tie/duet).
- **Reduced motion:** When `useReducedMotion()` is true, lights stay steady and
  the camera holds a clean wide two-shot instead of sweeping.

### 3. Three rounds (45 seconds total)

Each battle runs **3 rounds**, **15 seconds per round** (alternating 7.5 s spotlight turns in Rounds 1 & 2, then a simultaneous **15 s Cypher Finale**):

| Round            | Format                | Move rule                                                   | Bonus                                                          |
| ---------------- | --------------------- | ----------------------------------------------------------- | -------------------------------------------------------------- |
| **1. Warm-up**   | A (7.5 s) → B (7.5 s) | Any move from `DancePicker`                                 | +15% hype for venue/night `crowdStyle`                         |
| **2. Signature** | B (7.5 s) → A (7.5 s) | Switching moves on the beat cue builds combo (1× → 2× → 3×) | Repeating a move already used this battle gives 40% hype       |
| **3. Finale**    | Both live (15 s)      | Free-for-all spotlight duel; crowd vote opens!              | **Crowd Surge**: every 3 accepted votes pulses both spotlights |

- **Offline rival:** Plays deterministic, style-appropriate moves on each turn
  from `STYLE_MOVES[crowdStyle(room, now)]` using a seeded RNG (battle start
  time), scaled to three difficulty tiers (Warm, Hot, Legend) selectable in the
  solo panel.
- **Mid-battle HUD:** A compact neon **Hype bar** splits Challenger A vs.
  Challenger B (or a single gold bar in Duet mode), showing:
  - Current round & countdown (`R2 · 0:06`)
  - Turn badge (`YOUR TURN` / `WATCH` / `FINALE`)
  - Active move name + combo chip (`×3`) + beat-switch ring.
  - Spectators see a sleek **Vote strip** (`role="group"`,
    `aria-label="Vote for the winner"`): tap **A** or **B** (one vote per
    spectator, positive-only) plus cooldown-gated reaction pops (**Fire**,
    **Slay**, **Encore**) that trigger audio/cheer bursts without skewing the
    tally.

### 4. Verdict & rewards

When the Finale buzzer sounds:

- The server (online) or NPC crowd (offline) closes the vote, counts votes for
  A and B (ties go to the higher style/timing score; still tied = draw), and
  broadcasts the `battle-verdict`.
- **My call: final score formula (0–100):**
  - `60 × performance` (style match + move variety + beat-switch combo,
    normalized 0–1)
  - `40 × crowd` (share of votes received; when `voters === 0`, falls back to
    the deterministic 7-NPC crowd verdict so an empty room never feels dead)
- In **Duet mode**, both partners share the same combined performance score +
  crowd hype ratio (reactions / eligible voters).
- The result card stays up for a snappy victory moment with rematch and leave
  buttons:

  ```text
  Dance Battle · Pulse (Hip-Hop Night)
  Round 1–3   Nova 84  vs  Mina "808" 76
  Moves       6 unique · ×3 best combo · on style
  Crowd       5 votes for Nova · 2 for Mina
  Winner      Nova  ·  +140 coins
  [Rematch]  [Step off]
  ```

- **Club night bonus:** During Pulse's existing dance-off window (`danceOffOn`)
  or matching club nights (`disco-night`, `eighties-night`, `y2k-night`,
  `rave-night`, `latin-night`), coin payouts double (`nightMultiplier` pattern).

## Pure rules module (`src/game/dance/battle.ts`)

No React or three.js imports; 100% unit-test covered:

- `BATTLE_ROUNDS`: `[ { id: "warmup", seconds: 15, turn: "ab" }, { id: "signature", seconds: 15, turn: "ba" }, { id: "finale", seconds: 15, turn: "both" } ]`
- `roundAt(elapsedSec)`: returns current round, active spotlight (`"a" | "b" | "both"`), and remaining seconds.
- `moveHype(move, style, usedMoves, onBeat)`: returns hype gain (0–15), combo multiplier, and whether it matched the venue/night style or triggered variety decay.
- `npcRival(room, ms, difficulty)`: deterministic rival name, look preset id, and move plan seeded from `ms`.
- `npcBattleVerdict(scoreA, scoreB, seed)`: simulates 7 crowd voters with probabilities tilted by the performance gap; deterministic for a seed.
- `battleScore(performance, votesFor, totalVoters)`: integer 0–100 (`60/40` split, floored/clamped).
- `resolveWinner(scoreA, scoreB, perfA, perfB)`: `"a" | "b" | "tie"`.

## Online protocol & `RoomCore` tally

Reuses the exact security posture of the Catwalk fashion show (#858/#859):
votes never trust the client, and `RoomCore` owns the single active battle per
room copy.

### Relay (challenge handshake, `src/net/client/OnlineSession.ts`)

Reuse the existing `game` relay (same pattern as `together.ts` and
`karaokeDuet.ts`):

- `db-invite` (`mode: "battle" | "duet"`)
- `db-accept` / `db-decline` / `db-cancel`
- `db-move` (`move: DanceMoveId`, `at: number`, throttled) — mirrors each
  dancer's move and combo state for both players and spectators.

### Server messages (`src/net/networkProtocol.ts` + `server/src/roomCore.ts`)

| Direction | Type             | Fields                                                  | Server rule                                                                                                                                                                                                                           |
| --------- | ---------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C → S     | `battle-start`   | `opponentId, mode: "battle" \| "duet"`                  | Only accepted in `pulse` or `roller-rink`. Both players must be visible to each other. One active battle per room copy. Snapshots `eligible` (all other visible occupants at start). Rate: `BATTLE_LIMIT` (cap 2, refill 1 per 30 s). |
| S → C     | `battle-state`   | `battleId, a, b, mode, phase, startedAt, eligibleCount` | Broadcast to everyone who can see either battler. Late joiners receive no vote eligibility.                                                                                                                                           |
| C → S     | `battle-vote`    | `battleId, pick: "a" \| "b"`                            | Refused (counting toward strikes) on malformed id/pick. Dropped silently if voter is A or B, not in `eligible`, no longer visible, or already voted. Rate: `BATTLE_VOTE_LIMIT` (cap 4, refill 1 per 2 s).                             |
| C → S     | `battle-react`   | `battleId, kind: "fire" \| "slay" \| "encore"`          | Rate-limited cheer pop broadcast to room; never changes score or winner.                                                                                                                                                              |
| C → S     | `battle-end`     | `battleId, perf` (0–100 finite int)                     | Each battler reports final performance; server also auto-closes at `45 s + 5 s` slack lazily on next message/leave.                                                                                                                   |
| S → C     | `battle-verdict` | `battleId, votesA, votesB, voters, reactions`           | Sent when battle closes. Privacy rule: while open, if `eligible.size < 2`, omit exact split counts until verdict so a sole voter's pick stays private.                                                                                |

- **Disconnect / leave mid-battle:** Server closes the battle, broadcasts
  `battle-verdict` (or cancel), clears voter strips, and forfeits nothing
  persistent.
- **No D1 migration / no persistence:** Battles live in memory on `RoomCore`
  for ~45 s max. Client waits up to 3 s for `battle-verdict` before falling
  back to `npcBattleVerdict`.

## Rewards & progression

- New prize game ids in `src/game/economy/prizes.ts`:
  - `"dance-battle"` (label `"Dance battle"`, room `"pulse"`, grades `[85, 70, 55]`)
  - `"dance-duet"` (label `"Dance duet"`, room `"pulse"`, grades `[85, 70, 55]`)
  - Note: Roller Disco uses the same prize ids (coins are room-agnostic in
    `PRIZE_TABLES`); both rooms record bests under `bests["dance-battle"]` and
    `bests["dance-duet"]`.
- **Fame XP:** Excluded for client-reported battle scores (same reason as
  `fit-check` in #211 — prevents forged 100s from granting server Fame XP).
  Existing `dance-off` rewards keep working unchanged.

## Failure modes & edge cases

- **Empty room / zero voters:** Client falls back to `npcBattleVerdict` so a
  solo or two-friend room still gets a lively crowd verdict.
- **Sole eligible spectator:** Exact vote split stays hidden until verdict.
- **Muted / blocked players:** Blocked pairs cannot challenge, see invites, or
  vote on each other (`RoomCore.visible`). Locally muted players are hidden
  from invites and vote strips.
- **Battle already running:** A third player's challenge returns a polite
  "Floor is busy" toast.
- **Window/tab reload mid-battle:** Session resets cleanly to idle; server
  closes the battle when the socket drops.
- **Reduced motion:** No strobe sweeps or dynamic camera swings.

## Testing plan

1. `src/game/dance/battle.test.ts` (test-first): `roundAt` boundaries,
   `moveHype` style bonus / repeat decay / combo cap, `npcRival` determinism
   for Pulse and Roller Disco, `npcBattleVerdict` determinism and range,
   `battleScore` bounds and zero-voter handling, `resolveWinner` tie-breakers.
2. `src/game/economy/prizes.test.ts`: grades for `dance-battle` and
   `dance-duet`; Fame XP skipped.
3. `src/net/networkProtocol.test.ts`: round-trips and rejections for
   `battle-start`, `battle-vote`, `battle-react`, `battle-end`, `battle-verdict`.
4. `server/src/roomCore.test.ts`: visibility/eligibility snapshot, self-vote &
   duplicate drop, sole-voter privacy, lazy 50 s timeout, leave closes battle,
   rate limits.
5. Client unit tests: `src/client/net/danceBattle.test.ts` (invite flow, mute
   filter, single vote, 3 s verdict fallback, duet mode).
6. Playwright: offline solo battle in Pulse (`room=pulse`) and Roller Disco
   (`room=roller-rink`); online two-player battle + spectator vote in
   `e2e/online.spec.ts` (remembering to update `e2e/config/test-durations.json`).

## Slices (each its own PR)

1. **Pure rules & prize desk** (`src/game/dance/battle.ts`, prize entries,
   tests).
2. **Offline solo battle in Pulse & Roller Disco** (session store, rival NPC,
   battle HUD, hype meter, combo ring, result card, spotlight sweep + audio).
3. **Duet sync mode** (co-op mirror scoring, shared hype bar, wired into
   `together.ts` invite card).
4. **Protocol + `RoomCore` tally** (`battle-*` messages, limiters, privacy
   guard, `docs/guides/security.md` paragraph).
5. **Online challenge & crowd voting UI** (`danceBattle.ts`, `BattleVoteStrip`,
   `PeerCard` challenge button, reaction pops, online Playwright spec).
6. **Announcer / rival dialogue** (10+ handwritten lines per venue/situation in
   `src/game/dialogue/`, using existing dialogue tests).
