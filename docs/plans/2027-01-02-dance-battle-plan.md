# Crowd-voted dance battles implementation plan (#213)

**Spec:** [Crowd-voted dance battles and duets at Pulse and the roller rink](../specs/2027-01-02-dance-battle-design.md)
(issue #213).

**Goal:** Add a 3-round, 45-second crowd-voted dance battle (plus co-op duet
sync mode) to Pulse and the Starlite Roller Disco — playable offline against a
venue rival first, then online with a server-verified `RoomCore` tally.

## Constraints

- Reuse `src/game/dance/venueDances.ts` (`crowdStyle`, `STYLE_MOVES`),
  `src/game/events/danceOff.ts`, `src/client/net/together.ts`,
  `src/game/economy/prizes.ts`, `src/audio/worldSounds.ts`, and the existing
  room light rigs (zero new lights).
- Follow the Catwalk #858/#859 security pattern for online voting.
- Pure logic in `src/game/` is written test-first with 100% coverage target.
- Every slice is its own PR with `harness: antigravity`, `model: gemini-4-helium`,
  and matching area/priority/size labels.

## Tasks

### 1. Pure battle rules & prize entries

Labels: `area: rooms`, `area: events`, `effort: medium`, `priority: ★`, `size: S`.

- Create `src/game/dance/battle.test.ts` first: test `roundAt`, `moveHype`
  (style bonus, repeat decay, combo multiplier cap), `npcRival` determinism for
  `pulse` and `roller-rink`, `npcBattleVerdict` determinism and ranges,
  `battleScore` bounds + zero-voter floor, and `resolveWinner` tie-breakers.
- Create `src/game/dance/battle.ts` with the spec's pure types and functions.
- Add `"dance-battle"` and `"dance-duet"` to `PRIZE_GAMES` / `PRIZE_TABLES` in
  `src/game/economy/prizes.ts` and exhaustive ladder maps, excluding Fame XP
  from client-submitted scores (same pattern as `fit-check`).
- Acceptance: `src/game/dance/battle.test.ts` and `src/game/economy/prizes.test.ts` green.

### 2. Offline solo battle, spotlights & audio

Labels: `area: rooms`, `area: ui`, `area: audio`, `effort: medium`, `priority: ★`, `size: M`.

- Add `src/client/rooms/nightlife/pulse/battleSession.ts` (shared by Pulse and
  Roller Disco): 3-round clock, move tracking, combo/beat-switch timer, rival
  NPC autoplay, `npcBattleVerdict`, and prize award.
- Add `BattleHud.tsx` (hype bar, round clock, turn badge, combo chip, beat
  ring, result card with Rematch / Step off and `data-battle-score`).
- Wire existing Pulse / Roller Disco lights and `CrowdFigure` poses to turn
  focus + hype level (respecting `useReducedMotion()`), with zero new lights
  and zero per-frame allocations.
- Add procedural intro drop, beat tick, cheer burst, and finale buzzer via
  `src/audio/worldSounds.ts`.
- Add offline Playwright check in `e2e/venues.spec.ts` (update
  `e2e/config/test-durations.json`).
- Acceptance: unit tests + offline browser test green; low-tier screenshot
  reviewed.

### 3. Co-op duet sync mode

Labels: `area: rooms`, `area: ui`, `effort: small`, `priority: ★`, `size: S`.

- Extend `battleSession.ts` and `BattleHud.tsx` with `mode: "duet"` (shared
  gold hype bar, synchronized beat cues, combined score).
- Add "Duet sync" option beside the existing paired-emote invite flow in
  `src/client/net/together.ts`.
- Acceptance: unit tests for shared duet scoring and HUD state green.

### 4. Protocol & `RoomCore` battle tally

Labels: `area: net`, `security`, `effort: high`, `priority: ★`, `defer: after launch`, `size: M`.

- Add `battle-start`, `battle-state`, `battle-vote`, `battle-react`,
  `battle-end`, and `battle-verdict` message codecs in
  `src/net/networkProtocol.ts` + tests in `src/net/networkProtocol.test.ts`.
- Add `BATTLE_LIMIT` and `BATTLE_VOTE_LIMIT` in `server/src/rateLimit.ts`.
- Add single-active-battle state, `eligible` snapshot, visibility checks,
  sole-voter privacy guard, lazy 50 s timeout, and leave cleanup in
  `server/src/roomCore.ts` + tests in `server/src/roomCore.test.ts`.
- Document the threat model paragraph in `docs/guides/security.md`.
- Acceptance: `src/net` and `server/src` tests green.

### 5. Online challenge & crowd voting UI

Labels: `area: net`, `area: ui`, `effort: medium`, `priority: ★`, `defer: after launch`, `size: M`.

- Add `src/client/net/danceBattle.ts` + `danceBattle.test.ts`: challenge
  handshake, mute filter, single vote, reaction pops, 3 s verdict timeout
  falling back to `npcBattleVerdict`.
- Add `BattleVoteStrip.tsx` (`role="group"`, `aria-label="Vote for the winner"`).
- Add "Challenge to battle" action to `PeerCard.tsx` when in `pulse` or
  `roller-rink`.
- Add two-player + spectator test to `e2e/online.spec.ts` (and
  `e2e/config/test-durations.json`).
- Acceptance: unit tests + online CI spec green.

### 6. Handwritten battle callouts & rival lines

Labels: `area: dialogue`, `effort: low`, `priority: ★`, `size: XS`.

- Add 10+ handwritten battle hype lines in `src/game/dialogue/` for Pulse and
  Roller Disco (`when: { venue: "pulse" }` / `"roller-rink"`).
- Acceptance: dialogue tests green.
