# Catwalk fashion show implementation plan

Status: in progress. Tasks 1 to 6 and 8 are merged (PRs #1224, #1225, #1680, #1723 and the dialogue commit c89650167); task 7, the online voting UI, is open as PR #2333. Parent issue #211 stays open.

Paths since moved (now ...): `src/game/fashionShow.ts` is `src/game/events/fashionShow.ts`; `src/game/prizes.ts` is `src/game/economy/prizes.ts`; `src/game/challenges.ts` and `src/game/contracts.ts` are under `src/game/economy/`; `src/client/rooms/Catwalk.tsx` is `src/client/rooms/activities/Catwalk.tsx` and `src/client/rooms/catwalk/` is `src/client/rooms/activities/catwalk/`; `src/client/ui/Overlay.tsx` is `src/client/ui/hud/Overlay.tsx`; `src/client/ui/RoomPanels.tsx` is `src/client/ui/panels/RoomPanels.tsx`; `src/client/ui/prizeDesk.ts` is `src/client/ui/state/prizeDesk.ts`; `tests/*.spec.ts` is `e2e/*.spec.ts`. `fashionVote.ts` and `VoteStrip.tsx` arrive with PR #2333.

**Spec:** [Catwalk fashion shows with a "rate my fit" vote](../specs/2026-12-19-catwalk-fashion-show-design.md)
(issue #211).

**Goal:** the crowd rates the outfit at the end of every Runway Walk, against
a weekly theme, offline first and then online through a server-side tally.

## Constraints

Reuse the Runway Walk session, the `prizes.ts` prize desk, the closet's
`STYLES` and `GARMENT_STYLES`, the crowd `cheer` pose and `playCheer`. No new
room, mesh, light, save field or D1 migration. Pure logic in `src/game/` is
written test-first. Each task below is one PR; a task's issue should carry
the labels listed with it plus `area: avatar` and `enhancement` (the parent
issue #211 keeps `defer: after launch`; the first two tasks do not depend on
anything online and can ship before launch).

## Tasks

### 1. Theme data, rotation and matching (pure)

Labels: `model: sonnet`, `effort: medium`, `priority: **`, `size: S`.

- Move `weekOf` and `weekStartMs` from `server/src/progressCore.ts`
  (l.132-140) into `src/game/challenges.ts` next to `dayOf`; the server
  imports them, and `progressCore.test.ts` (which imports them from
  `progressCore.ts`) is updated to import from `src/game/challenges.ts`, or
  `progressCore.ts` re-exports them. Existing cases keep passing.
- New `src/game/fashionShow.test.ts`, red first: `themeOfWeek` changes
  between Sunday 23:59:59 and Monday 00:00 UTC and not across a Saturday
  night; `THEMES` has eight unique ids, every `styles` entry is in `STYLES`
  and every hero is a `GarmentId`; `themeMatch` returns 1 for a hero-only
  dress, 0 for a fully off-theme fit, 0.5 for one of two matching slots, 0 (finite, not `NaN`) for an empty `wear`, and
  the all-black theme matches by `colorFamilyOf`.
- New `src/game/fashionShow.ts`: `FashionTheme`, `THEMES`, `themeOfWeek`,
  `themeMatch` (spec section "The weekly theme"). Header comment like its
  neighbors.
- Acceptance: `nice -n 19 node --experimental-strip-types --test src/game/fashionShow.test.ts src/game/challenges.test.ts server/src/progressCore.test.ts` green.

### 2. Fit score, NPC verdict and the `fit-check` prize (pure)

Labels: `model: sonnet`, `effort: medium`, `priority: **`, `size: S`.

- `src/game/fashionShow.test.ts`: `fitScore` is 0 with no votes and no
  match, 100 with all Slays, full match and an 11-point judges' score, and
  one Slay from one voter scores as if three voted; `npcVerdict` is
  deterministic for a seed, has `voters === 7`, and more theme match gives
  more Slays on average over 100 seeds.
- `src/game/prizes.test.ts`: `fit-check` grades S at 85, A at 70, B at 55,
  C below; `server/src/progressCore.test.ts`: `isPlausibleScore("fit-check", 100)`
  is true and `1e4` is false; `applyScore` for `fit-check` records the best
  but pays no Fame XP (a forged 100 through `parseScoreSubmission` earns none).
- Add `Verdict`, `fitScore`, `npcVerdict` to `src/game/fashionShow.ts`; add
  `"fit-check"` to `PRIZE_GAMES` and `PRIZE_TABLES` in `src/game/prizes.ts`
  (label "Fit check", room `catwalk`, grades `[85, 70, 55]`), plus a
  `fit-check` entry in the exhaustive `GAME_LADDERS`
  (`src/game/progression/activities.ts`, same ladder as `runway`) and
  `GAME_LADDER` (`src/game/contracts.ts`) maps, or the type check fails and
  `applyPrize` reads an undefined ladder. In `applyScore`
  (`server/src/progressCore.ts`) skip the Fame payout for `fit-check`. Check
  `src/game/challenges.ts` and the weekly board accept the new game without
  edits (they iterate `PRIZE_GAMES`).
- Acceptance: the three test files green.

### 3. Offline fashion show in the Catwalk (client)

Labels: `model: sonnet`, `effort: medium`, `priority: **`, `size: M`.

- `src/client/ui/prizeDesk.ts` first (test first): `pending` is a single slot,
  so `award("runway")` then `award("fit-check")` back to back would lose
  one. Make `pending` a FIFO queue (`award` appends, `postPrize` shifts) and
  test two awards in a row both post.

- `src/client/city/events/eventClocks.ts`: `?theme=<id>` override, exported as
  `themeNow(): FashionTheme`, documented in `docs/guides/dev-tools.md`.
- `src/client/rooms/catwalk/session.ts`: wrap `createRoutineSession` so that
  when the routine reaches `over` it records `{ theme, verdict, match, fit }`
  in the session store (theme read at `start`), calls `npcVerdict` at walk start with the
  walk's start time as seed (revealing it in the last four seconds, see task
  4), and awards `fit-check` with `fitScore` next to
  the existing `runway` award. Do not change `routineSession.ts` behavior for
  the gym and the rink; add an optional `onOver` hook if needed.
- `src/client/rooms/catwalk/RunwayPanel.tsx`: theme banner in `intro`, the
  outfit read ("On theme" ≥ 0.75, "Half there" ≥ 0.4, else "Off theme") from
  `themeMatch(wearOf(look), theme)` using the current `Look`, and the result
  block from the spec's HUD sketch with `data-fit-score` on the card.
- `src/client/ui/Overlay.tsx`: `ROOM_HINTS.catwalk` mentions the weekly
  theme. `scripts/shots/screenshots.ts`: add `{ name: "catwalk-theme", query: "room=catwalk&theme=y2k" }`.
- `tests/client.spec.ts`: after the existing Catwalk test, a new test loads
  `?theme=y2k&room=catwalk`, asserts the banner says "Y2K", walks, waits for
  `data-fit-score` to be a number and a grade letter in the status, and that
  no console errors were collected. Run it on CI with
  `gh workflow run browser-test.yml --ref <branch> -f grep="fit"`.
- Acceptance: the new browser test green on CI; the `catwalk-theme` shot
  reviewed.

### 4. Crowd reaction and Runway night bonus (client)

Labels: `model: sonnet`, `effort: medium`, `priority: *`, `size: S`.

- `src/client/rooms/Catwalk.tsx`: the audience `CrowdFigure`s take the
  `cheer` pose and `Flashes.burst` fires as the verdict lands (offline: the verdict is computed at walk start;
  ramp its seven NPC votes in over the last four seconds of the walk so the
  room reacts before the card does and the final tally is that same verdict;
  online: react to each `tally` message). `playCheer(level)` with level from
  `(2 * slay + cute) / (2 * voters)`. Read the store with a ref inside
  `useFrame`; no per-frame allocation.
- Runway night: when `nightsAt("catwalk", nightClock())` is non-empty at walk
  start, the `fit-check` prize coins double (pure helper `nightMultiplier` in
  `fashionShow.ts`, tested; the score handed in stays the real fit) and the card says "Runway night: double prize".
- Acceptance: unit test for `nightMultiplier`; existing Catwalk tests green;
  `room=catwalk&night=fashion-show` screenshot reviewed.

### 5. Protocol: `walk`, `vote`, `verdict` messages (net)

Labels: `model: sonnet`, `effort: medium`, `priority: *`, `size: S`.

- `src/net/networkProtocol.test.ts` first: round-trip of each message,
  rejection of a bad `mark` (`tally` included), a non-network `id`, a non-boolean `on`, and
  negative counts in `verdict`.
- `src/net/networkProtocol.ts`: add `WalkMessage`, `VoteMessage` to
  `ClientMessage`; `WalkBroadcast`, `VerdictMessage` to `ServerMessage`;
  decode and encode cases; add `TallyBroadcast` (`id, walk, slay, cute`, no
  voter ids) to `ServerMessage` with a `tally` entry in `SessionEvents`.
- `src/net/client/OnlineSession.ts`: `sendWalk(on)`, `sendVote(id, walk, mark)`,
  and `walk`, `verdict` entries in `SessionEvents`; tests in
  `src/net/client/*.test.ts` where the other send methods are covered.
- Acceptance: `src/net` tests green.

### 6. Server tally in `RoomCore` (server)

Labels: `model: sonnet`, `effort: high`, `priority: *`, `size: M`.

- `server/src/rateLimit.ts`: `WALK_LIMIT` (cap 2, refill 1 per 20 s) and
  `VOTE_LIMIT` (cap 4, refill 1 per 2 s), tested like `STREET_LIMIT`.
- `server/src/roomCore.test.ts` first: open walk broadcasts to visible
  occupants only and snapshots them as `eligible`; a vote from a player who
  joined or became visible after the open is dropped (`slay + cute <= voters`
  always); a `tally` goes to the walker and eligible voters after each
  accepted vote and carries no voter ids; leave broadcasts `walk off`; a second open is ignored; self-vote, duplicate vote,
  vote on a closed or unknown walk, vote across a blocked pair are dropped
  without a refusal; a malformed vote counts a refusal; `verdict` carries the
  right `slay`, `cute`, and `voters` (visible occupants at open); the walk
  closes on `on: false`, on leave, and 30 s after open, lazily on the next message (`now` argument, no alarm); limiters apply.
- `server/src/roomCore.ts`: the tally map and the three cases, modeled on
  `"street"` (`parse`, `refuse`, limiter `take`, `broadcast`). Drop the
  entry on `leave`.
- `server/src/worker/roomInstance.ts`: nothing new if `RoomCore` already
  receives every decoded message; verify with the type check CI runs. The
  tally is not persisted across hibernation (spec: Online); add a note to the
  test list that a missing walk is dropped silently.
- `docs/guides/security.md`: one paragraph on the vote: what the server checks,
  what a forged vote can and cannot do.
- Acceptance: `server/src` tests green; `npm run smoke:server` still passes.

### 7. Online voting UI and spec (client)

Labels: `model: sonnet`, `effort: medium`, `priority: *`, `size: M`.

- `src/client/net/fashionVote.ts` (pattern: `src/client/net/triviaNight.ts`):
  a store of open walks in the room from `walk` events, `vote(id, walk, mark)`
  that sends once and marks "Voted" locally, and the walker's pending
  `verdict`. The catwalk session sends `sendWalk(true)` at start and
  `sendWalk(false)` as soon as the routine reaches `over` (and on leave). It
  then shows "Counting votes", awaits the `verdict`, and awards `fit-check`
  only after it resolves: a `verdict` with `voters > 0` is used, and a
  `voters` of 0 or a 3 s timeout (also covers hibernation) falls back to the
  NPC verdict. The store clears a walker on `walk off` and on the existing
  leave event, and expires an entry 30 s after it appeared.
- `src/client/rooms/catwalk/VoteStrip.tsx`: `role="group"`,
  `aria-label="Rate the fit"`, one row per open walker (no row cap, scrolls past three),
  buttons "Slay" and "Cute", hidden offline, locally muted walkers filtered
  out; register with the catwalk panel in
  `src/client/ui/RoomPanels.tsx`.
- `tests/online.spec.ts`: two players in `room=catwalk`; player A walks;
  player B sees the strip naming A and taps Slay; A's card shows `1 Slay`
  and a fit score; a third player who joins after A starts has no strip. Call `recordTestMap(test)` like the other tests.
- Acceptance: the online spec green on CI
  (`gh workflow run browser-test.yml --ref <branch> -f grep="rate the fit"`),
  offline Catwalk tests unchanged.

### 8. Sloane's theme lines (content)

Labels: `model: sonnet`, `effort: low`, `priority: *`, `size: XS`.

- `src/game/dialogue/`: a `runway-theme` situation with at least 10
  handwritten lines, `when: { venue: "catwalk" }`, at least four of them
  using a `{theme}` token (the dialogue engine already fills `{name}`; add
  `{theme}` there, test-first, filled with `themeNow().label`); Sloane's
  `TalkingNpc` in `Catwalk.tsx` draws from it on greet. The dialogue tests
  that count lines per situation must pass.
- Acceptance: dialogue tests green; one screenshot with the speech bubble.

## Review focus

Cover a walk that ends while the voter has left the room, two walkers at
once, a verdict with zero voters, a theme flip during a walk, a reload
mid-walk (no prize, no stuck strip), and a blocked pair trying to vote. Check
that the gym and rink routines are untouched by the session change in task 3.

## Review triage (PR #865)

Triaged inline bot review comments from PR #865:

- **Blocked players:** Check current visibility (`RoomCore` block state) in addition to the opening `eligible` snapshot before accepting votes or broadcasting `tally` / `verdict` (still delivering to the walker).
- **NPC verdict timing:** Defer `npcVerdict` until the judges' score is complete (after the final cue); use a theme-only preview for any early reaction ramp.
- **Online cheer level and voter count:** Include the opening eligible `voters` count (excluding the walker) in `tally` payloads.
- **Live tally privacy:** Omit exact live counts when `eligible.size < 2` so a sole eligible voter's choice is not exposed mid-walk.
- **Fit-check Fame XP:** Skip Fame XP in offline `scorePrize`/`applyPrize` and exclude `fit-check` `CHALLENGE_XP` in server `applyScore`.
- **Back-to-back prize cards:** Keep the first prize card visible until its display period ends before showing the next queued award.
- **Vote-strip layout:** Aligned spec with plan on a scrollable row list (no 3-row cap).
- **Stale tabs:** Preserve unknown best-score keys when migrating or merging saves across older tabs.
