# Game-show night

Status: implemented (PR #862, screenshot test PR #1215; #416 closed; logic in
`src/game/events/gameShow.ts`)

Issue #416, a child of #216 (weekly nights). Follow-up of
[trivia nights](2026-11-21-trivia-nights.md).

## What

A weekly, all-ages game-show night in the Hotel Rooftop ("The Marquise
Rooftop"): Wednesday evening (UTC weekday 3), the usual 23:00 UTC start. While
it is on, a host stands on the open deck with a glowing pad in front; the pad
opens **Buzzer & Wheel**, a 2D minigame. Off the night there is no host and no
pad. Nothing here is age-gated: no alcohol, drugs or real brands.

## The round (pure logic: `src/game/events/gameShow.ts`)

Eight rounds. Each round deals one handwritten prompt (`src/game/events/gameShowClues.ts`, 35
across five categories) with three clues, shown one at a time, and four answer
choices.

1. **Buzz.** Clues appear every few seconds. Buzzing in locks the clues where
   they are. Fewer clues seen pays more: 300, 200 or 100 points.
2. **Answer.** Right: the stake is kept and you spin. Wrong: you are locked
   out of the round and lose half the stake (150, 100 or 50). No buzz after the
   third clue: the round scores 0.
3. **Wheel.** Only a right answer spins. Eight wedges: three cash wedges (+100,
   +150, +300), bonus (+250), double (stake x2), bankrupt-lite (the round's
   points go to 0; earlier rounds are safe) and free spin (spin once more; a
   second free spin pays +100). The landing wedge comes from a seeded hash, so
   a seed and a round fix the result exactly and tests are exact.

The running total is clamped at 0 after each round, so a loss with nothing
banked costs nothing. Payout goes through the prize desk
(`PRIZE_TABLES["game-show"]`, S/A/B/C by total points, personal-best bonus),
like Gem Glam and the Trivia cabinet.

The host talks through the round (`src/minigames/gameShow/host.ts`): welcome,
buzz, right, wrong, wheel result and a closing line by score, each 10+
handwritten lines.

## Layout

- `src/game/events/gameShowNight.ts`: host position and pad spot on open floor
  (east of the loungers, clear of the cabanas and the pool).
- `HOTSPOTS` gets a night-gated pad (`night: "game-show-night"`) so
  `hotspotsIn(room, ms)` lists it only while the night is on.
- `src/client/rooms/shared/GameShowHost.tsx`: the host doll (`TalkingNpc`, role
  `dj`) and pad, mounted in `src/client/rooms/activities/HotelRooftop.tsx`.
- `src/minigames/gameShow/`: `GameShow.tsx`, `GameShow.css`, `host.ts`.
- `CLUB_NIGHTS` entry `game-show-night`, with handwritten regular and host
  lines under `event-game-show-night` (`dialogue/eventNights2.ts`).

## Non-goals

No server scoreboard or teams, no multiplayer buzzing (a later follow-up), no
new audio or art assets (procedural CSS only), no 18+ variant.
