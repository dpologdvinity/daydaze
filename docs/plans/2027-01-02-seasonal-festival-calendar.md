# Annual festival calendar implementation plan (#2370)

> **For agentic workers:** Use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task by task. Steps use
> checkbox lists for tracking. The owner selected small-batch delegated
> execution.

**Goal:** Add a deterministic, tier-safe New York annual festival registry,
shared live/preview city date and annual calendar rows while preserving all
existing weekly and quick event schedules.

**Architecture:** Keep civil dates and festival expansion pure under
`src/game/events/festivals/`; use the existing New York timezone formatter,
calendar UI and dev date store. The registry starts planned-only, as the
content slices own complete experiences and the release flag for each. A
development preview can inspect planned dates and metadata.

**Tech stack:** Strict TypeScript, existing Intl city clock, React UI, Node
test runner and existing jsdom component tests.

**Spec:** [Annual festivals and seasonal city life](../specs/2027-01-02-seasonal-festivals-design.md),
especially sections 1, 3, 4, 5 and 7. Implements #2370, following #2369.
The sibling scene/activity/reward/discovery work consumes the exported
types and selectors.

## Constraints

- Annual dates use America/New_York civil arithmetic, inclusive first day
  and exclusive instant after the last day. Midnight shopping explicitly
  ends at 02:00 on its final overnight close.
- The occurrence key is `festivalId:YYYY-MM-DD` based on its start date.
  Version changes cannot create another claim key. Preserve planned,
  enabled, public and adult eligibility in pure APIs.
- All 13+ live calendar results exclude restricted and planned entries and
  their nested session and activity metadata. Public URL date preview
  cannot enable planned or restricted content. Dev preview can show planned
  entries at the eligible dev tier and labels them planned.
- Weekly schedules still use their own UTC event clock. All current weekly,
  quick, fishing derby, room music and dialogue behavior must survive.
- City date preview source and reset are explicit. Preview output can
  describe a future scene or session and cannot authorize a claim.
  Ordinary visual `?time=` stays independent.
- No new scene, asset, dialogue, prize, route or authoritative settlement
  code is needed to merge this slice. Later issues enable content.
- Follow worktree, issue, lint/test, CI and review instructions in AGENTS.md.
  Pure tests begin with a failing assertion. Keep dev-only controls behind
  the existing DEV guard.

## Files and ownership

| File                                                    | Responsibility                                                                                                                            |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game/events/festivals/civilDate.ts`                | Validated civil dates, date arithmetic, DST-aware conversion to New York instants.                                                        |
| `src/game/events/festivals/dateRules.ts`                | Rule expansion, Easter/Carnival and Lunar New Year anchors.                                                                               |
| `src/game/events/festivals/registry.ts`                 | IDs, types, data definitions, typed locations, priorities, planned/enabled status and narrower sessions.                                  |
| `src/game/events/festivals/schedule.ts`                 | Pure occurrence/session expansion and status/tier selectors.                                                                              |
| `src/game/events/festivals/stage.ts`                    | Pure stage-session precedence using the existing weekly selector.                                                                         |
| `src/game/events/festivals/*.test.ts`                   | Date, registry, schedule, stage and tier verification beside the implementation.                                                          |
| `src/game/city/weather/season.ts` and test              | Share the lunar date helper, preserve dressings and existing strict date parser.                                                          |
| `src/client/city/weather/season.ts` and new test        | One live/preview date reading, subscriptions and dev time preview.                                                                        |
| `src/client/city/weather/daylight.ts`                   | Consume shared date snapshot for calendar-dependent weather/dressings while preserving visual hour and existing independent event clocks. |
| `src/client/world/dev/GoExtras.tsx`                     | Existing Season/date control gains optional festival time and reset.                                                                      |
| `src/client/ui/panels/EventCalendar.tsx` and test       | Annual section using existing calendar/ticker, date/time labels and accessible row rendering.                                             |
| `src/client/ui/styles/menu.css` (only if needed)        | Use current calendar styles for annual rows.                                                                                              |
| `src/game/events/README.md`, `docs/guides/dev-tools.md` | Document new pure modules and preview control.                                                                                            |

## Review focus

- UTC and New York date boundaries occur at different instants. Verify both
  annual and weekly selections and the stage restoration.
- Multiple annual occurrences start in the same year; winter begins in one
  and ends in the next and can include leap day. Verify prior-year lookup
  and stable identity.
- Preview and planned metadata must never become live eligibility. Test
  explicit tiers, invalid preview, dev override reset and no active planned
  rows returned by the live selector.
- A pinned date and clock update must affect calendar and decor consistently,
  with no stale subscriptions on unmount or change.
- Calendar changes must preserve weekly, quick and derby rows, and users
  must be able to focus/scroll the annual list without status announcements
  every timer tick.

## Task 1. Civil arithmetic and holiday rules

**Files:** Create `civilDate.ts`, `civilDate.test.ts`, `dateRules.ts` and
`dateRules.test.ts` in the new festivals folder. Update weather
`season.ts` and its test.

**Interfaces:**

- `CivilDate = {year: number; month: number; day: number}`,
  `CivilTime = {hour: number; minute: number}`.
- `isCivilDate(value: unknown): value is CivilDate`,
  `civilDateAt(nowMs: number): CivilDate`,
  `civilDateId(date: CivilDate): string`,
  `addCivilDays(date: CivilDate, days: number): CivilDate`,
  `endOfMonth(year: number, month: number): CivilDate`,
  `nthWeekday(year: number, month: number, weekday: number, ordinal: 1 | 2 | 3 | 4 | 5 | "last"): CivilDate | null`,
  `cityInstant(date: CivilDate, time?: CivilTime): number`.
- `easterDate(year: number): CivilDate`,
  `lunarNewYearDate(year: number): CivilDate`,
  `isLunarNewYearDate(date: CivilDate): boolean`,
  `hasVerifiedLunarAnchor(year: number): boolean`.
- `DateBoundary` discriminates fixed month/day, end-of-month,
  ordinal weekday, Easter or Lunar New Year. Include signed `yearOffset`
  and `dayOffset` on boundaries where appropriate. `DateRule` describes a
  start and inclusive end boundary with optional explicit end clock and
  a list of multiple occurrences for one start year.
  `resolveDateRule(rule: DateRule, startYear: number): readonly DateWindow[]`,
  where `DateWindow` includes `startDate`, `lastDate`, `startMs`, `endMs`.

- [ ] Write failing civil-date tests for invalid month, day, leap and
      noninteger input, March 14 and November 7 2027 DST differences, ordinal
      Friday and last Saturday, signed offsets crossing year and month, and
      date IDs. Assert `cityInstant({year: 2027, month: 3, day: 14})` is
      `Date.UTC(2027, 2, 14, 5)` and the next civil midnight is 23 hours later.
      On November 7 the midnight-to-midnight span is 25 hours. Assert a
      nonexistent 02:30 resolves to 03:00 local, and a repeated 01:30 takes
      the earlier instant.
- [ ] Run
      `nice -n 19 node --experimental-strip-types --test src/game/events/festivals/civilDate.test.ts`.
      Expect failure because functions do not exist yet.
- [ ] Implement civil validation and arithmetic using UTC as a calendar
      representation, with actual epoch conversion derived from
      `cityTime` in `cityClock.ts` for offsets. Restrict input to the supported
      Gregorian calendar and handle the Date constructor's year 0–99 quirk.
      Compute real local time candidates for DST gaps/repeats and keep conversion
      outside animation loops. Reject impossible rules and nonexistent fifth
      weekdays explicitly.
- [ ] Run the civil tests again and confirm they pass.
- [ ] Write failing date-rule tests covering Easter 2027-03-28 and
      2028-04-16, Mardi Gras 2027-02-09 and 2028-02-29, Lunar New Year
      2027-02-06 and 2028-01-26 with 15 inclusive days, last Saturday
      2027-06-26 and 2028-06-24, December 2027 through February 2028
      (inclusive February 29), and final overnight closing Monday 02:00.
      Test fixed dates, missing ordinal, invalid range, offsets and repeated
      rules independently of event metadata. Assert the verified 2027 anchor
      is February 6 regardless of Intl data, both for dressings and schedule.
      Assert 2036 is past the verified live horizon.
- [ ] Run
      `nice -n 19 node --experimental-strip-types --test src/game/events/festivals/dateRules.test.ts`.
      Expect failure.
- [ ] Implement computus. Add verified Chinese New Year civil anchors from
      2025 through 2035 inclusive, sourced to the
      [Hong Kong Observatory conversion tables](https://www.weather.gov.hk/en/gts/time/conversion.htm).
      Use shared data for live years (Node 26/ICU 78.3 reports the 2027 first
      lunar day a day later than the official February 6). For farther
      provisional previews use the existing Intl numeric month/day
      technique on UTC noon civil days. Derive the fifteen-day range from
      the anchor and share it with `dressings`, including leap-month handling.
      Keep other season/date flags unchanged. Verify 2027 dressing and
      schedule agree on February 6 across runtime versions.
- [ ] Run the civil/date-rule tests and
      `nice -n 19 node --experimental-strip-types --test src/game/city/weather/season.test.ts`.
      Expect all green. Commit the civil/calendar rule work.

## Task 2. Registry and pure selectors

**Files:** Create `registry.ts`, `registry.test.ts`, `schedule.ts` and
`schedule.test.ts` in festivals.

**Interfaces:**

- `FestivalId` is derived from the stable ID list for every calendar row
  in sections 3 and 4 of the spec. For events sharing a child issue,
  retain separate IDs. Sports, retro and traveling attractions have
  multiple occurrence rules on one ID.
- `FestivalLocation = {kind: "room"; room: RoomId} | {kind: "neighborhood"; neighborhood: Neighborhood}`
  using `src/game/core/roomTypes.ts` and the type from `city/layout.ts`.
  Use existing `ROOMS` and `CITY_PLACES` labels for display.
- `FestivalDefinition` carries `id`, title, rule, minimum
  `ContentTier`, `status: "planned" | "enabled"`, version, typed locations,
  decor priorities, activity/vendor ID lists and session definitions.
  Nested activity, vendor and session references include minimum tier so
  selectors can filter them without importing a scene.
- `FestivalOccurrence` contains definition ID, occurrence ID, start date,
  last date, start/end ms, and version. `FestivalSession` includes occurrence
  ID, session ID, location, tier, status, start/end ms, priority and resource
  channel. Status carries the parent planned/enabled state.
- `FESTIVALS: readonly FestivalDefinition[]`,
  `occurrencesForYear(definition: FestivalDefinition, startYear: number): readonly FestivalOccurrence[]`.
- `festivalSchedule(nowMs: number, tier: ContentTier): FestivalScheduleRow[]`,
  `activeFestivals(nowMs: number, tier: ContentTier): FestivalOccurrence[]`,
  `festivalPreviewSchedule(nowMs: number, tier: ContentTier, includePlanned: boolean): FestivalScheduleRow[]`.
  Rows include public filtered metadata, occurrence, active/upcoming status,
  label, locations, `inMs` and `leftMs`. Provide
  `eligibleSessions(occurrence: FestivalOccurrence, tier: ContentTier): FestivalSession[]`
  and `eligibleActivities(occurrence: FestivalOccurrence, tier: ContentTier)`
  plus the equivalent eligible vendor reference selector for sibling
  issues. Keep internal registry expansion pure and testable with injected
  fixture definitions for enabled and restricted cases.

- [ ] Add failing tests verifying all spec calendar IDs exactly once, valid
      known locations and unique occurrence IDs, ordering and repeat dates,
      all definitions initially planned, and no live planned results.
- [ ] Implement registry metadata for the full schedule in sections 3–4,
      with empty implementation-dependent activity/vendor arrays for now.
      Populate special session dates explicitly prescribed by the spec, including
      Halloween gala, Pride, July/anniversary fireworks, meteor and New Year's.
      Use public-safe titles and locations for the initial registry. Keep a
      candidate position in an existing known room or neighborhood where exact
      placement belongs to a content slice.
- [ ] Add failing selector tests using typed enabled fixtures to check
      start−1, start, end−1 and end, New York midnight, prior-year winter in
      January, leap winter and multiple quarterly IDs, upcoming occurrence,
      overlaps, stable sort and upcoming dates across December/January.
      Assert public tier sees neither adult-only definitions nor restricted
      nested sessions/activity/vendor references. Test dev planned preview
      inclusion and ordinary URL preview exclusion. Live selectors must omit
      Lunar New Year occurrences outside the verified anchor coverage, while
      dev previews can show the provisional dates.
- [ ] Implement occurrence expansion and eligibility. Use previous, current
      and next start years, filter before returning any nested metadata and
      sort active rows first, then start date and stable ID. Mark provisional
      Lunar New Year rows outside the verified horizon in dev preview. Extend
      the verified table before those years go live. Do not pass a
      preview selector to any live eligibility consumer. Preserve authorized
      adult tier in the pure API, then apply actual runtime `ADULT_OK` separately.
- [ ] Run
      `nice -n 19 node --experimental-strip-types --test src/game/events/festivals/registry.test.ts src/game/events/festivals/schedule.test.ts`.
      Expect all green. Commit registry and pure schedule work.

## Task 3. Stage precedence contract

**Files:** Add `stage.ts` and `stage.test.ts` in festivals.

**Interface:** `StageOwner = {kind: "festival"; session: FestivalSession} |
{kind: "weekly"; night: ClubNight} | {kind: "ordinary"}`.
`resolveStage(room: RoomId, weeklyNowMs: number, festivalNowMs: number,
tier: ContentTier, activeSessions: readonly FestivalSession[]): StageOwner`.

- [ ] Write failing tests with existing `nightsAt` fixtures for ordinary
      venue, weekly overlap, unrelated venue, planned/restricted session,
      session reservation and two equal-priority hosted sessions. Assert stable
      ID tie-break, and exact stage start/end. Test restoration to the current
      winning weekly night across its UTC start/end and the annual New York
      midnight independently, including preview reset.
- [ ] Implement the pure resolver using the registered eligible stage
      session and existing `nightsAt(room, weeklyNowMs)[0]`. Preserve the
      existing weekly/quick-night behavior outside a reserved festival session.
      The #412 and decor slice integrate this contract with actual event
      audio/dialogue/visual consumers once the first hosted festival exists.
      Do not change ordinary `RoomAudio`, `TalkingNpc` or quick cycles here.
- [ ] Run the new stage tests and
      `nice -n 19 node --experimental-strip-types --test src/game/events/events.test.ts src/game/events/prideNight.test.ts src/client/city/events/eventClocks.test.ts`.
      Expect all green. Commit stage contract.

## Task 4. Shared city-date and development preview

**Files:** Modify client weather `season.ts`, add `season.test.ts`
beside it, update `daylight.ts` and `GoExtras.tsx`.

**Interfaces:**

- `CityDateSnapshot = {nowMs: number; date: CivilDate; source: "live" |
"url-preview" | "dev-preview"}`.
- `resolveCityDateSnapshot(liveMs: number, search: string,
devDate: string | null, devFestivalTime: string | null): CityDateSnapshot`
  is a deterministic resolver. Only feed dev overrides from the DEV
  gate at the client boundary.
- `readCityDateSnapshot(): CityDateSnapshot` uses
  `wallSeconds() * 1000`, `locationSearch()` and validated dev overrides.
  `useCityDateSnapshot(refreshMs = 15_000): CityDateSnapshot` subscribes
  to date changes and cleans up its interval and listeners.
- Preserve `setDevDate(iso)`, `getDevDate()`, `subscribeDevDate(fn)`
  and `useDressings()`. Add `setDevFestivalTime(time: string | null): void`
  and `getDevFestivalTime(): string | null`, where time is strict HH:MM
  and accepted only with a valid dev/URL civil date. Dev Live/reset clears
  the dev date and time override and falls back to URL or live.
  `?time=` never changes this snapshot.

- [ ] Write failing pure resolver tests for live, server-offset instant,
      valid and invalid URL date, dev date winning over URL, nighttime
      dev preview and rejected invalid time. Test the actual wall-clock read
      with `syncServerClock`/reset and fake Date. Exercise hook lifecycle with
      installDom, a controlled timer, and dev listener reset (use the pure
      resolver for environments without Vite's dev flag).
- [ ] Run
      `nice -n 19 node --experimental-strip-types --import ./scripts/register-tsx.mjs --test src/client/city/weather/season.test.ts`.
      Expect failure.
- [ ] Implement snapshot resolver and read/hook. Reuse `parseDateFlag`
      and the existing dev date store. Refresh at least every 15 seconds in
      the calendar and 30 seconds for dressings and immediately on dev change.
      Share the date snapshot for calendar-dependent weather and dressings in
      `daylight.ts` without changing service or event schedules that are
      intended to use the ordinary live/visual clock. Keep all night/tour
      lighting flags intact. Use existing dev Season/date input and add a
      labeled optional festival time input and one reset path.
- [ ] Re-run the client and pure season/clock/event clock tests. Confirm
      server offsets are reset after each test. Commit the date integration.

## Task 5. Annual calendar UI and verification

**Files:** Modify `EventCalendar.tsx`, `EventCalendar.test.ts`, relevant
calendar CSS if required, and the listed guide/README files.

**Interface:** `AnnualFestivalCalendar` accepts pure
`rows: readonly FestivalScheduleRow[]` and
`source: CityDateSnapshot["source"]`. `EventCalendar` reads snapshot and
eligible tier from `contentTier(ADULT_OK)`, selects enabled rows through
`festivalSchedule` or `festivalPreviewSchedule` (planned only when DEV and
a preview is active), and renders this section only when it has rows.
Use stable occurrence IDs as list keys.

- [ ] Extend the existing jsdom suite with failing tests using enabled
      and planned fixture schedule rows. Verify active/upcoming row ordering,
      location, full New York dates (including cross-year January), local
      session time where present, accessible countdown labels, preview and
      planned text, and focusable scroll list. Assert an empty annual section
      is absent on regular live play and existing Marina Derby, weekly and
      quick rows still render. Verify timer refresh and unmount cleanup.
- [ ] Run
      `nice -n 19 node --experimental-strip-types --import ./scripts/register-tsx.mjs --test src/client/ui/panels/EventCalendar.test.ts`.
      Expect failure in new cases.
- [ ] Render the annual section alongside the existing weekly section.
      Reuse `formatWait`, `ROOMS` and city places, with semantic `time`
      elements/accessible labels and existing calendar style. Display current
      and upcoming dates in America/New_York (name the zone). Keep the
      existing list's keyboard scrolling. Do not make changing countdown text
      a live announcement every tick. Keep map routing and phone/markers with
      #2375.
- [ ] Run the full set of touched pure and component tests, format changed
      files, and update game events README and dev tools guide with preview
      controls and planned behavior. Let CI run the full verification.
- [ ] Open/update the PR with one annual-calendar screenshot request or
      staging capture using a deterministic dev date (e.g. `?date=2027-10-31`)
      if the calendar UI changed visibly. Verify a planned dev preview, a
      date without enabled annual rows, and ordinary weekly rows. The visual
      review uses existing debug/map UI and canvas-ready conventions. Record
      exact tests and reviewed results in the PR; mark ready only when done.
