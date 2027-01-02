# Catwalk fashion shows with a "rate my fit" vote (#211)

Status: partly implemented (slice 1 PRs #1680 and #855, slice 2 PR #1710, wire
protocol and server tally PRs #858 and #1723, host lines #861 are merged; the
online voting UI, PR #2333 for #860, is still open, and #211 stays open)

The Catwalk (`src/game/events/catwalk.ts`, `src/client/rooms/activities/Catwalk.tsx`) already
has a show: Runway Walk, an 18-second cue routine judged like the gym's floor
routine (`createRoutineSession` in `src/client/rooms/shared/routineSession.ts`,
prize `runway` in `src/game/economy/prizes.ts`). What it judges is timing, not the
outfit. This spec adds the half the dress-up pillar in `docs/VISION.md` wants:
the crowd rates the fit, and a weekly theme gives a reason to get dressed.

The owner was not available for a detailed interview; every decision below
marked **my call** is the planner's and can be overruled.

## Goals

- Every Runway Walk ends with a crowd verdict on the outfit, offline (NPC
  crowd) and online (`?online=1`, real players in the room).
- A weekly theme, defined as data, that the outfit is matched against with
  the style tags the closet already has.
- A result card with a fit score, a theme match and a coin prize, and a best
  fit to beat, so a good outfit is worth saving in the closet.
- Positive-only voting, one vote per voter per walk, nothing a voter sends is
  trusted without server validation.
- Small slices, each its own PR, the first one shippable offline.

## Non-goals and anti-goals

- No new room, scene, queue system or runway geometry: the room, runway,
  judges' table, audience spots, photographers and the show clock exist.
- No free-text comments on an outfit, no downvotes and no public per-voter
  record: the game is 13+ and this must not become a pile-on tool.
- No server-owned wardrobe or coins (plan item A5 in
  `docs/plans/2026-10-23-next-steps.md`): coins stay in the client save; Fame
  XP stays server-graded.
- No AI-generated lines. The host's theme lines are handwritten.
- Nothing 18+: the Catwalk is an all-ages venue and stays one.

## Player experience

1. **Arrive.** Sloane (the `TalkingNpc` by the door) and the room hint
   (`ROOM_HINTS.catwalk` in `src/client/ui/hud/Overlay.tsx`) name this week's
   theme: "This week on the runway: Y2K." The Runway Walk card
   (`src/client/rooms/activities/catwalk/RunwayPanel.tsx`) shows the theme and a
   two-word read of the player's current outfit against it ("On theme",
   "Half there", "Off theme"), so they can go change before they walk.
2. **Walk.** Press "Walk the runway" as today. The eight cues, the doll on
   the runway (`strutAt`) and the judges' timing score are unchanged.
3. **Crowd.** During the walk the audience figures cheer at a level that
   follows the vote so far (the `cheer` crowd pose in `src/game/social/crowd.ts`,
   `playCheer` in `src/audio/worldSounds.ts`, and the photographers'
   `Flashes.burst`). Online, every other player in the room gets a "Rate the
   fit" strip on their HUD with two buttons, **Slay** and **Cute**, for each
   player currently walking (in a scrollable list). One tap, then the strip
   shows "Voted". No tap is an abstain.
4. **Results.** When the music ends the card shows: judges' timing score (as
   today), crowd verdict (`n` Slays, `m` Cutes out of `k` voters), theme match
   as a percentage, and a **fit score** 0 to 100. The fit score goes to the
   prize desk as a new `PrizeGame`, `fit-check`, graded S to C with coins and a
   personal-best bonus like every other game. On Runway night (the existing
   `fashion-show` club night, Saturdays) the payout doubles and the crowd is
   fuller.
5. **Leave or go again.** "Step off the runway" as today. The best fit score
   is kept in `bests["fit-check"]` in the save, so the closet has something to
   beat next week.

## The weekly theme

**Data.** A new pure module `src/game/events/fashionShow.ts`:

```ts
export type FashionTheme = {
  id: string; // "y2k"
  label: string; // "Y2K"
  blurb: string; // one handwritten sentence for the card
  styles: readonly Style[]; // from STYLES in src/game/closet.ts
  heroes: readonly GarmentId[]; // pieces that always count, e.g. "velour-hoodie"
};
export const THEMES: readonly FashionTheme[];
```

**My call: eight themes** (the repo's "variants, not one" rule), using only
styles and garments that exist today: thrift flip (heroes
`vintage-sweater-dress` and the other secondhand pieces, styles `casual` +
`cultural`), Y2K (`velour-hoodie`, `track-pants`, `street`), all black (color
family `black` on every slot instead of a style), neon night (`festive`,
`glam`), streetwear (`street`, `sporty`), red carpet (`formal`, `glam`), beach
day (`summer`), cozy winter (`winter`). Exact lists are the first task of the
plan and are data, so adding a theme is one row.

**Rotation.** `themeOfWeek(ms)` returns `THEMES[weekOf(ms) % THEMES.length]`.
`weekOf` (Monday 00:00 UTC weeks) lives in `server/src/progressCore.ts`
today; the plan lifts it into `src/game/economy/challenges.ts` next to `dayOf`, with
the server importing it, so client and server agree. A Monday boundary keeps
one theme across the whole of Runway night (23:00 Saturday to 05:00 Sunday
UTC). Dev override: `?theme=<id>` in `src/client/city/events/eventClocks.ts` next to
`?night=`, so tests and screenshots can pin a theme.

**Matching.** `themeMatch(wear: Wear, theme: FashionTheme): number` in
`src/game/events/fashionShow.ts`, 0 to 1:

- For each worn slot (`Wear` from `src/game/avatar/wardrobe.ts`), the garment
  matches if `GARMENT_STYLES[id]` (`src/game/avatar/closet.ts`) shares a style with
  the theme, or the id is a hero, or (all black) `colorFamilyOf(color)` is the
  theme's color family.
- Match = matching slots / worn slots (an empty `wear` is defined as 0, never
  a divide by zero, so the score stays finite), plus 0.25 if any hero is worn, clamped
  to 1. A dress counts as one slot (`isWearValid` already allows dress or top
  plus bottom).
- Jewelry (`JEWELRY_STYLES`) is a later slice; the function takes `wear`
  only.

No new tags are required for the first eight themes. **My call:** do not add
an `era` or `secondhand` field to `GARMENTS` yet; hero lists cover thrift and
Y2K. If more era themes are wanted, one optional `era?: "90s" | "y2k" |
"vintage"` on `GARMENTS` is the right place, and `themeMatch` grows one
clause.

## The vote

### Scoring (pure, `src/game/events/fashionShow.ts`)

```ts
export type Verdict = { slay: number; cute: number; voters: number };
export function fitScore(
  verdict: Verdict,
  themeMatch: number,
  judges: number,
): number;
```

**My call:** fit score = 50 × crowd + 35 × theme + 15 × timing, where crowd =
(2 × slay + cute) / (2 × max(voters, 3)) so one friend's Slay with nobody else
present cannot max it; theme is `themeMatch`; timing is the judges' score over
its 11-point ceiling (`PRIZE_TABLES.runway.grades[0]`). The result is rounded
to an integer 0 to 100. Grades for `fit-check`: S 85, A 70, B 55; coins through
`payoutFor` like every other prize.

### Offline: the NPC crowd

`npcVerdict(themeMatch, judges, seed): Verdict` draws the four audience
figures plus the three judges (seven voters) with a seeded hash (`seed` is the
walk's start time), each voting Slay with probability `0.15 + 0.7 × theme`,
else Cute with probability `0.5 + 0.4 × timing`, else abstaining. Pure and
deterministic for tests; the session computes the final verdict once the
judges' score is complete (after the final cue) so timing affects the vote,
and uses a theme-only preview for any early reaction ramp.

### Online: votes through `RoomCore`

The relay (`game` messages) goes to one target and is not checked by the
server, so a walker tallying their own votes would be trivially forgeable.
**My call:** a small server-side tally in `RoomCore`
(`server/src/roomCore.ts`), the "small server tally" option plan item A4
already names.

New messages in `src/net/networkProtocol.ts`, decoded and encoded like
`street`:

| Direction | Type      | Fields                                          | Rule on the server                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------- | --------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C to S    | `walk`    | `on: boolean`                                   | One open walk per player; opening one while open is ignored; `on: false` or leaving the room closes it (the client sends `on: false` the moment the routine reaches `over`, so a finished walk never stays open while the player stays in the Catwalk). A walk also closes itself 30 s after it opened (`PROGRAM_SECONDS` plus slack). Rate: `WALK_LIMIT` (cap 2, refill 1 per 20 s).                                                                                                              |
| S to C    | `walk`    | `id, on, walk` (walk number)                    | Broadcast to everyone who can see the walker (`RoomCore.visible`), so their HUD shows or removes the strip. Leaving the room while a walk is open also broadcasts `walk off`; the client store clears that walker on the existing leave event too. A player who joins or becomes visible after the open is not eligible and gets no strip.                                                                                                                                                         |
| C to S    | `vote`    | `id` (walker), `walk`, `mark: "slay" \| "cute"` | Refused (`refuse`, counting toward the ten-strikes disconnect) if `mark` is not one of the two or `id` is not a network id. Dropped silently if: voter is the walker; no open walk `walk` for `id`; voter already voted on this walk; voter is not currently visible to the walker or not in the walk's opening `eligible` snapshot (excludes the walker, late joiners, and anyone blocked after the open, so `slay + cute <= voters` always holds). Rate: `VOTE_LIMIT` (cap 4, refill 1 per 2 s). |
| S to C    | `verdict` | `id, walk, slay, cute, voters`                  | Sent to the walker and everyone who can currently see them when the walk closes. `voters` is the number of distinct other players (excluding the walker) who could see the walker when it opened, so abstains count in the denominator.                                                                                                                                                                                                                                                            |
| S to C    | `tally`   | `id, walk, slay, cute, voters`                  | Running aggregate counts sent to the walker and currently visible eligible voters after each accepted vote (bounded by `VOTE_LIMIT`), so the crowd can cheer before the walk closes. When `eligible.size < 2`, omit exact live counts until the verdict so a sole eligible voter's choice is not exposed mid-walk.                                                                                                                                                                                 |

The tally is a `Map<walkerId, { walk, openedAt, voted: Set<id>, slay, cute, eligible: Set<id> }>`
on `RoomCore`, dropped when the walker leaves. Nothing is persisted on the
server. **My call:** a Durable Object hibernation mid-walk loses the tally
(walks last 30 s at most, and persisting them is not worth a storage write per
vote). Recovery is client-side: the walker waits for the verdict with a 3 s
timeout and then falls back to the NPC verdict, and a voter's strip expires
locally 30 s after it appeared. Expiry on the server is lazy (checked on the
next message or leave) because the walker's own `walk off` or disconnect
already closes every walk that matters. When the routine ends the walker's client sends `walk off`, shows "Counting votes" and awaits the `verdict` event from `OnlineSession` (new
`SessionEvents` entry), then computes `fitScore` with its own theme match and
judges' score and awards `fit-check`. If no verdict arrives within 3 s, it
uses the NPC verdict; offline it uses `npcVerdict` directly. The award waits
for the verdict so an online player is paid for the crowd's vote, not the NPCs'. **My call:** when
online but `voters` is 0 (nobody else in the room), the client falls back to
the NPC verdict so an empty room is not a dead room.

Trust: everything from the network passes `decodeClientMessage` /
`decodeServerMessage` and the `RoomCore` rules above; the only client-trusted
number is the final fit score the client posts for coins, which is the same
trust level as every other prize today (`docs/guides/security.md`: coins are
client-owned). **Fame XP is not paid for `fit-check`:** the progress endpoint only sees
the client's number, and `parseScoreSubmission` and `isPlausibleScore` accept
any finite score up to 85 × `PLAUSIBLE_FACTOR`, so a forged 85 would earn S-grade
Fame without a walk. `applyScore` therefore records the best and the daily challenge but owes no
Fame XP (neither prize XP nor `CHALLENGE_XP`) for `fit-check`; offline
`scorePrize` and `applyPrize` likewise skip Fame XP for `fit-check`. Fame from
the catwalk keeps coming from `runway`.

## Rewards and progression

- Coins: `fit-check` joins `PRIZE_GAMES`, `PRIZE_TABLES` (label "Fit check",
  room `catwalk`, grades `[85, 70, 55]`, `format: (s) => String(s)`) and so
  the prize desk, daily challenges (`src/game/economy/challenges.ts`) and the weekly
  score board get it for free.
- Fame XP: `runway` pays on the Fame ladder as before; `fit-check` has a
  ladder entry (the type needs one) but pays no Fame XP (see Trust); the progression spec already lists "catwalk" and "best-dressed
  votes" as Fame sources.
- Runway night: `nightsAt("catwalk", nightClock())` non-empty doubles the
  coin prize client-side (same pattern as the trivia host's hosted round) and
  adds the extra audience the night decor already brings.
- Titles and unlocks tied to fit bests are out of scope; a follow-up issue.

## Persistence and failure modes

- Save: only `bests["fit-check"]` (existing `Bests` map, cleaned by
  `cleanBests` in `src/game/save.ts`). No new save fields, no migration.
- Server: no D1 change. The tally is in-memory per room and per walk.
- Rollout: a stale tab from before this ships drops `bests["fit-check"]`
  in `cleanBests` when it loads and saves. Accepted: ship the server and client
  together (the client is a static bundle), and the loss is one best a player
  re-earns; unknown keys are not preserved because `cleanBests` is the
  trust boundary for save data.
- Reload or disconnect mid-walk: the routine session is memory-only today and
  resets to `off`; the server closes the walk when the socket leaves, voters'
  strips disappear on the `walk off` broadcast, and no verdict is sent. The
  walker gets nothing, which matches a quit anywhere else.
- Two walkers at once: both have open walks with their own ids; voters see
  two strips; each verdict is independent.
- The theme flips mid-walk at Monday 00:00 UTC: the card reads the theme once
  at walk start and keeps it for the result.
- A voter leaves before the walk closes: their vote still counts (it is in
  the tally), and they stay in `voters`.
- Clock skew: the fit result uses the walk start on the client for the NPC
  seed only; nothing crosses machines as a timestamp.

## Audio, HUD and 3D

- Audio stays procedural: `playCheer(level)` on each vote received, level
  from the running crowd ratio; the result card's grade uses the prize desk's
  existing stinger. No sound files.
- HUD (text sketch). Walker's card, result state:

  ```text
  Runway Walk · This week: Y2K
  Judges  9.812
  Crowd   5 Slay · 2 Cute · of 9
  Theme   75% on theme (velour hoodie, track pants)
  Fit     82  ·  A  ·  +120 coins
  [Walk again]  [Step off the runway]
  ```

  Voter's strip (online only, `role="group"`, `aria-label="Rate the fit"`):
  `Nova is walking  [Slay] [Cute]` → `Nova is walking  Voted`.

- 3D: no new meshes or lights. The room has a hemisphere light and two point
  lights; the cheer reuses `CrowdFigure` poses and the existing flash quads.
  Vote state is read in `useFrame` from a store ref; no allocations per
  frame. Low-tier budget is unaffected (nothing added to the scene graph).

## Age gating

None needed: all ages, positive-only votes, no text. Blocked players
cannot vote on each other (the `visible` rule). Mutes are local to the
client, so the vote strip hides locally muted walkers (client-side only; the
server does not know mutes), and names on strips come from
the existing moderated name tags.

## Testing

- `src/game/events/fashionShow.test.ts`, written first: `themeOfWeek` boundaries
  (Sunday 23:59 and Monday 00:00 UTC pick different themes; a Saturday night
  spans one theme), `themeMatch` for a dress, a top plus bottom, a hero, all
  black, and an off-theme fit; `fitScore` bounds, the three-voter floor, and
  rounding; `npcVerdict` determinism and ranges.
- `src/game/economy/prizes.test.ts`: `fit-check` grades and the plausible range.
- `src/net/networkProtocol.test.ts`: round-trips and rejections for `walk`,
  `vote`, `verdict`.
- `server/src/roomCore.test.ts`: self-vote dropped, second vote dropped,
  vote on a closed walk dropped, blocked pair dropped, verdict counts and
  `voters`, walk closes on leave and on the 30 s timer, rate limits.
- Playwright (`tests/client.spec.ts`, now `e2e/venues.spec.ts`, after the existing Catwalk test):
  `?theme=y2k&room=catwalk`, walk, wait for the result region to show
  `Fit` and a grade; assert `data-fit-score` on the card. Online: extend
  `tests/online.spec.ts` (now `e2e/online.spec.ts`) with two players, one walks, the other sees the
  strip, taps Slay, the walker's card shows `1 Slay`.
- Screenshots: `ROOM_SHOTS`/`scripts/shots/screenshots.ts` already have `catwalk`
  and the `fashion-show` night; add one query `room=catwalk&theme=y2k` so the
  theme banner is reviewed.

## Open questions for the owner

1. **Vote vocabulary.** "Slay" and "Cute" are my call for a positive-only
   pair. Recommended: keep; swap words freely, the data is two marks.
2. **Fit score weights** (50 crowd / 35 theme / 15 timing). Recommended:
   ship, then tune after a week of online play.
3. **Theme list and names.** Eight listed above. Recommended: ship these
   eight; themes are rows, add or rename at will.
4. **Should voting exist outside Runway night?** My call: yes, every day,
   with Runway night paying double. Alternative: votes only on the night,
   which makes the room dead six days a week.

## Slices (each its own PR)

1. **Theme and scoring, offline** (`src/game/events/fashionShow.ts`, `weekOf` lift,
   `fit-check` prize, NPC verdict, card result state, theme banner, hint,
   `?theme=`). Playable alone.
2. **Crowd reaction** (cheer poses, flashes and `playCheer` driven by the
   verdict as it lands; Runway night double payout). Visual polish, small.
3. **Online vote** (`walk`/`vote`/`verdict` messages, `RoomCore` tally,
   limiters, `OnlineSession` events, voter strip, online spec).
4. **Host lines** (a `runway-theme` dialogue situation for Sloane, 10+
   handwritten lines, `when: { venue: "catwalk" }`), and the hero-garment
   pass over `GARMENTS` if more era themes are wanted.
