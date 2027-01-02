# Annual festivals and seasonal city life

**Status:** Not started. Design approved by the owner on 2027-01-02 (#2369).

Design and phased release plan for [#214](https://github.com/dpologdvinity/daydaze/issues/214).
The approved January 2027 scope expands the summer fair, Haunted October and
winter rink market into a full year of city celebrations. This specification
is the deliverable for #2369. The implementation remains in the linked child
issues and retains the parent's after-launch priority.

## Experience and scope

Players can discover a temporary celebration on an ordinary visit to Daydaze,
walk or drive there, join an activity, browse an earned-prize stall, and keep
a memento. Active and upcoming dates are visible even if the player has never
visited the location. The city remains open, with its usual businesses,
nightlife, driving, sports, events and trouble. Joining festivals is optional,
including for new players, and each festival has meaningful solo participation.

Aim for the celestial garden city's glamour and neighborhood-specific
architecture ([vision](../VISION.md), [city design](2026-11-14-dream-city.md)).
Decor, temporary stalls, costumes and music distinguish celebrations.
Stage spectacles are limited to scheduled moments, leaving plenty of time for
exploration and social play. Players who miss an event can see its dates and
their past participation, and can return when it recurs.

Launch the public 13+ experiences first. Mature additions follow the age
policy in the vision, with development-only previews until real age
verification and separate 18+ servers exist. Never require an adult-only
activity for a stamp, collection or public achievement.

## 1. Calendar and event authority (#2370)

### Existing systems

The city already uses America/New_York in
`src/game/city/weather/cityClock.ts`. The pure `season.ts` computes foliage
seasons and overlapping decorative themes including Lunar New Year, Pride,
Halloween and winter holidays. The client has a shared time source
(`src/game/core/clock.ts` and `src/client/city/weather/daylight.ts`) that
corrects for the connected server clock, and the client weather/season hook
already accepts a URL date or dev-panel date.

Weekly nights (`src/game/events/events.ts`) use a UTC weekly schedule,
including a registry-order preference for competing room music and dialogue.
The quick recurring shows, band, flash mob, seasonal weather and street
events have independent rules in `src/game/city/events/`,
`src/game/events/` and the client `eventClocks.ts`. Keep those clocks and
baseline behavior. Annual festivities are an additional schedule; a preview of
October must not advance an ordinary weekly club night, heist or player shift.

### Pure registry

Introduce `src/game/events/festivals/` for registry, civil dates,
occurrences, activities, and later participation and prizes. The following
names describe the interfaces that other slices consume. Implementations may
split modules as the registry grows.

- `CivilDate` is a validated Gregorian year, month and day in New York.
  `DateRule` is a finite discriminated union of a fixed month/day range,
  relative-to-holiday offsets, ordinal weekday ranges and a recurring
  seasonal list. Its civil boundary rules support month/day,
  `endOfMonth(month, yearOffset)`, first through fifth or last weekday of
  a month, and signed day offsets from a named holiday or other resolved
  anchor. Explicit year offsets describe cross-year windows. Resolve
  endpoints before converting to instants. Each definition enumerates
  its recurrence rules.
- `FestivalDefinition` has stable `FestivalId`, public title, recurrence,
  minimum tier, typed location references, a list of activity and vendor IDs,
  planned/enabled status, public decor channels with priorities and optional
  scheduled sessions. A separate tier variant can restrict activities or
  visuals. Definitions are data with a typed reference to the registered
  location, rather than an array of free-form coordinates.
- `FestivalOccurrence` has ID, definition ID, start civil date, inclusive
  start instant, exclusive end instant and content version. ID is
  `festivalId:YYYY-MM-DD` using its New York start date (the start year
  identifies its annual passport). Distinct seasonal occurrences within
  one year get distinct keys. Annual themes and reward catalogs have a
  version recorded with the occurrence; versions do not reset claims.
- `occurrencesForYear(definition, startYear)` expands civil dates to epoch
  milliseconds. `festivalSchedule(nowMs, tier)` returns active and next
  occurrences with dates, locations and status for enabled content the
  tier can see. `activeFestivals(nowMs, tier)` returns all active enabled
  occurrences. Expand the previous, current and next start years to find
  January continuations and upcoming dates. Sort active rows first, then
  next start, then ID for equal start times.
- `FestivalSession` is an optional narrower interval with stable session
  ID, start/end instants, location and resource channel (stage, procession,
  fireworks or market). Evaluate it only within its parent occurrence.
  A recurring overnight market from 22:00 to 02:00 spans two civil dates;
  record the opening date as its session key.

All date windows in the tables below show inclusive civil days. Resolve the
first day at local midnight and the midnight after the last day as an
exclusive bound. Use Gregorian civil arithmetic for advancing days and
convert each boundary to its proper UTC instant using the city timezone.
Do not add 24-hour milliseconds to advance civil dates. This keeps dates
correct across the spring-forward and fall-back transitions and leap years.
Schedule local session times away from the DST transition hour when possible.
A nonexistent clock time advances to the first valid instant, and an
ambiguous clock time uses its earlier instant. Test both explicitly. An
explicit final-night closing time can extend an occurrence beyond its last
displayed opening date, as for midnight shopping. Publish that closing time
and use it as the authoritative cutoff.

Keep the Chinese lunar calendar rule used by `season.ts`, with the first
lunar month's first through fifteenth days. The current Intl conversion
can disagree between calendar data versions. Node 26/ICU 78.3 returned
February 7 for the first lunar day of 2027, while the published Chinese
calendar has February 6. Use shared verified civil anchors for launch
years 2025–2035 from the
[Hong Kong Observatory conversion tables](https://www.weather.gov.hk/en/gts/time/conversion.htm)
(including the [2027 table](https://www.hko.gov.hk/en/gts/time/calendar/pdf/files/2027e.pdf)).
Extend the anchor coverage before live future years are reached. Live
festival eligibility excludes lunar occurrences outside verified coverage.
For provisional farther-date previews reuse Intl at UTC noon representing
the New York civil day, handling leap-month labels correctly. The
seasonal dressing and festival registry use the same anchor helper.
Respect distinctive cultural dates within the wider festival program
when traditions differ, including Korean New Year (Seollal). Derive
Western (Gregorian) Easter with a deterministic computus and Carnival
from its offsets. Use recurring multi-year data rules. The cherry blossom
event uses a fictional fixed city window without promising real-world bloom
timing.

The registry distinguishes planned from enabled entries. Enable an occurrence
only once its actual discovery route, decor, activities and rewards are
available. A release can include a stub definition in tests or development
previews without advertising an unfinished event to players.

### Live and preview clocks

Share one client date snapshot between weather dressings, annual calendar,
decor and activity prompts. Have it carry `nowMs`, civil date and
`source: live | url-preview | dev-preview`. Resolve dev override, valid
`?date=YYYY-MM-DD`, then live `wallSeconds() * 1000`. Keep the current
strict URL parser and dev setting/subscription, refreshing within 30 seconds
and immediately on dev changes. The existing date flag resolves to daytime
for deterministic shots. Add a development-only session/time preview for
night-only festivities, with the same preview marker and reset path. Keep
the existing `?time=` visual lighting override separate from festival
eligibility.

Mark previews throughout event rows, actions and results. Preview activities
can demonstrate gameplay, scores and prize presentation in transient state.
A preview cannot write festival or ordinary progression from a preview round,
spend actual tickets, send a real claim, vote, change online room state or
submit a competitive result.
The live server validates its own clock, enabled definition and tier for
every authoritative action. A supplied client date never authorizes a claim.
Returning to live re-evaluates entry and clears preview session state.
Invalid preview input falls back to the usual clock.

### Overlap and schedule precedence

Many city events may be active. Keep every eligible row, distinct location
and activity available. For two decor additions at the same location,
partition channels (facade, street fixtures, stall footprint, stage, ambience)
and compose different channels. For the same channel choose its explicit
priority, then stable festival ID. Prefer specific single-day celebrations
over longer festival overlays, then broad festivity decor, then ambient
seasonal dressings. Design stall positions to coexist where possible, and
reserve nonconflicting stage or parade route sessions ahead of time.

Ordinary weekly nights retain their music and dialogue precedence. Add a pure
`resolveStage(room, weeklyNowMs, festivalNowMs, tier, activeSessions)` function
whose single `StageOwner` result is a hosted festival session, the existing
winning weekly night, or the ordinary venue program. A festival session
wins only if explicitly reserved, eligible and active at that venue. For
conflicting reservations choose their explicit priority and stable session
ID. Otherwise defer to the existing weekly selector at its own UTC instant.
All music, decor and dialogue for that stage use the same result. On
festival-session end, expiry, leave, or preview reset, recompute against the
current weekly clock and restore its current theme. Never create parallel
overlapping sound sources for the same stage. A scheduled festival fireworks
or parade show uses an explicit city-session clock and the existing render
machinery; if a baseline show occupies the same resource, render it once and
preserve the baseline show timing. Do not increase the frequency of the
existing quick cycles. Emergency city events, physical travel, venue access
and safety take precedence over festival effects.

## 2. Shared infrastructure (#2371–#2375)

### Scene integration and ambience (#2371)

Start from `src/client/city/weather/SeasonalDressing.tsx` (instanced lamps,
lanterns, pumpkins, trees and facade lights), the city event components
(`src/client/city/events/`), and `NightDecor` in rooms/nightlife. Create
festival layer components with typed venue/placement, distance, floor and
tier inputs. Pure registry metadata must stay independent of React/three.js.

- City layers mount with the local streamed neighborhood or existing event
  component, and rooms mount their local overlay with the streamed venue.
  Walk-ins use `WalkInInteriors` and their building, placement, floor and
  opening rules. Standalone trips retain `SCENES` entry, arrival and return.
  Each new room follows the room ID, hints and screenshot registry checklist.
- Reusable kits include bunting, lights, lanterns, signs, temporary stalls,
  scenery, low-cost crowd and stage props, and localized effects. Keep stall
  and parade footprints clear of door thresholds, crossings, roads and
  required walking/vehicle/water paths. New playable spaces must have a
  physical route from the sidewalk or a registered standalone trip.
- Resolve festival eligibility upstream of mounting. Visibility, prompts,
  NPCs, sounds, collision and interaction must all use the same tier and
  live/preview selection. Use `useDetail()` for model/LOD selection; instance
  repeated props and cull distant additions. Budget under 250 draw calls,
  600k triangles and at most four real lights on low, with zero allocations
  in frame loops. Keep near geometry and distant variants per asset rules.
- On date rollover, walking out of range, changing scene, tier, preview or
  unmount, stop temporary sounds, animations and schedules, unregister
  prompts, clear collision and dispose of owned resources. A player in a
  temporary attraction gets a safe exit to its permanent nearby landing
  before teardown; avoid moving someone merely because a decorative prop
  disappeared. Already-entered bounded rounds may finish through their
  existing session UI as defined below.
- Use the shared audio bus and volume controls, procedural Web Audio first
  for interaction sounds in the game's established workflow. Reuse original
  music or authorized recordings. Record downloaded assets and their licenses
  and original checksums through the archive and credits workflow. Respect
  reduced-motion settings, provide static/quiet alternatives for flashes or
  scares, and include clear visual feedback for important sounds.

### Playable activity adapters (#2372)

Use the existing minigame and session state machines, including Boardwalk
Arcade Skee-Ball, ice show/curling, haunted run, catwalk and score-driven games.
Ordinary prizes are currently emitted by game sessions to the client
`prizeDesk`, then graded and committed by
`src/game/progression/prizeRewards.ts` in the app. An ordinary run can continue
to award its existing prize even when a festival happens to be active.

Register `FestivalActivityDefinition` with an ID, occurrence definition ID,
entry place/route, minimum tier, round type, result validator, measurable
completion threshold, time limit and reward policy. Reuse existing score
directions (some games use elapsed time rather than higher score), rules and
audio. New activities should use the same explicit terminal-state pattern.
The registry identifies entry points and result shape; game-specific scoring
remains with the game, not in scene rendering.

A festival entry action creates an immutable `FestivalRunContext` containing
occurrence ID and version, activity ID, run ID, entry instant, settlement
deadline and live/preview mode. A normal game entry has no festival context.
Use the existing contest model (`src/game/events/contests.ts`, whose derby
already has last-call and grace concepts) as the precedent for bounded rounds.

State transitions and ownership:

| From      | Action                                       | To                                                |
| --------- | -------------------------------------------- | ------------------------------------------------- |
| Available | Enter while eligible, location valid         | Running with immutable run context                |
| Running   | Reach terminal validated game outcome        | Completed and eligible for settlement             |
| Running   | Leave, cancel, reload or exceed deadline     | Aborted, no uncommitted festival reward           |
| Completed | Commit one reward receipt for this outcome   | Claimed, with durable ledger and inventory update |
| Completed | Transient write or network failure           | Pending, retry the same receipt/run ID            |
| Claimed   | Replay receipt, retry or repeat presentation | Claimed with same outcome                         |

The festival admits new runs until its cutoff. Each activity declares a
maximum round duration; default grace is up to three minutes after cutoff
for rounds begun within the window. Settlement deadline is the earlier of
entry plus permitted duration and cutoff plus grace. Shorter session
intervals use their own end. Longer races or tournaments declare their
bounded finishing policy and display last entry/last call accordingly.
Completion exactly at the deadline is rejected. The deadline gates the
validated gameplay completion timestamp. If completion was timely, its
immutable receipt remains committable and retryable after that deadline
and the prize redemption tail. A late retry must present the existing
server-recorded or locally durable completion; it cannot invent a fresh
outcome after the deadline. An admitted round that finishes in grace
belongs to its original occurrence, including across midnight and a year
boundary. An expired round ends safely, without
removing the player's access to the permanent activity. Store a committed
terminal outcome before showing prizes. Closing the result card, rerendering
or replaying its callback cannot grant again. A load after an interrupted
offline game abandons the in-flight run and preserves already committed
rewards; online tournaments may resume with server-held state (#2409).

Separate festival claims from the existing regular reward display/commit path.
Keep ordinary reward amounts and eligibility. Adapters should return typed,
validated outcomes. An online scoring endpoint independently verifies
authoritative results for competitive activities. A raw reported client
score may provide local entertainment but cannot mint online prizes,
leaderboard results or shared contributions.

### Participation, passport and persistence (#2373)

Introduce an optional validated festival field in `SaveV1` (`src/game/save.ts`).
Missing means empty, so existing saves need no destructive migration. Retain
stable `profileId` and account identity checks. Validate IDs, timestamps,
integer ranges, duplicate keys and content versions on loads; preserve
well-formed historical records from retired occurrences. Salvage valid
parts of old or malformed saves. Use a ledger with:

- Occurrence identity and version, start year, completed activity IDs,
  stamps, archived achievement and prize receipts, and total earned/spent.
- Durable claim key `occurrenceId/activityId/rewardTier` for first completions,
  or a capped repeat key including validated run ID when explicitly allowed.
- Stable immutable completion/receipt ID and outcome, including the exact
  prizes. A locally committed reward and its ledger, tickets, XP and granted
  inventory changes land in one functional save update.
- Separate pending online receipt/retry metadata scoped to account identity,
  durable until acknowledgement. A preview has no persistent ledger writes.

Use the existing progression reward helpers (including XP), milestones and
history as precedents. Existing progression event latches represent recent
events rather than annual history. Keep past stamps and titles in the
festival passport under their original start year, including winter festivals
whose January/February activities belong to the preceding December start.
The passport lists earned stamps, activity progress and discovered events,
separately from its archived years, and makes clear when an event is closed.

Guest progression stays local, including XP from the existing pure
progression reward helpers. Signed-in account XP already has server
authority via `progressSync.ts`. Award festival XP to a signed-in account
only through the authoritative progression receipt/revision transaction.
The separate festival ledger records participation and its receipt, and
the signed-in client adopts the returned canonical XP rather than applying
a second local XP grant. Signed-in practice without verified settlement
can display scores but cannot change account XP or festival balances.

The #2373 save slice updates validation and the existing profile-checked
persist/adopt/merge paths in `save.ts` and `App.tsx`. Provide a transactional
same-profile merge for the festival field. Under the lock or equivalent
transaction, re-read the latest persisted record, validate and deduplicate
immutable receipt IDs, reconcile claims once, and apply resulting balance,
XP and ownership deltas to the latest record as one update. Preserve
unrelated newer fields. A stale snapshot cannot replace the current
festival balance. An account merge adopts the newest canonical server
revision for server-owned fields, with pending retries kept separate.

Signed-in online festival balances, claims, voting and shared goals require
server authority as in section 5. A future account transfer of guest
progress requires an explicit trusted migration policy. Until then, guest
receipts remain local and are ineligible for authoritative account grants.

### Earned tickets, prizes and stalls (#2374)

Use event-specific tickets earned from participation as the default. Ordinary
coins, purchases and gameplay continue through their existing systems.
The opening balance is zero for each occurrence. Default first qualified
completion earns one stamp and ten tickets, once per activity/occurrence.
Offer a basic souvenir for ten, a standard collectible for twenty, and a
larger cosmetic for thirty tickets where enough distinct accessible
activities exist. Participation, completion and medal thresholds may be
different but shall be visible up front. Tune those initial design values
with the slice's actual activity count and accessibility tests. Every event
must offer a reachable prize without requiring a social partner or a top
score. Additional competitive or repeat prizes require an explicit finite
cap and cannot be used for wagering.

Model a catalog entry with stable prize ID, allowed tier, integer price,
typed grant, stock limit and applicable occurrence/version. Select rotating
stock deterministically from the approved catalog using occurrence/version
and any declared day slot; the list visibly includes price and next expiry.
Keep the base souvenir available throughout its event. Use typed grant
variants for souvenirs, trophies, titles/badges, clothing, cosmetics, home
decor, emotes, vehicle and pet accessories. Apply through existing wardrobe
ownership/equip, home stash, garage, pet, achievements and progression
functions. Seasonal mementos get their own item domain; the drug-specific
inventory is unsuitable. Only registered IDs are granted; reject missing,
restricted, unaffordable and sold-out entries at commit time.

Earn/spend/claim and item ownership form one transaction. Verify quote
version, available balance, stock, tier, window and unique request ID;
return the same receipt on an exact retry. Duplicate permanent ownership
must not double-spend. Use per-player stock limits at first, avoiding global
scarcity. Temporary food vendors and themed menus reuse ordinary order and
needs systems where appropriate, with separate exclusive seasonal stock.
New earning runs and in-world vendors close at cutoff. Timely admitted
completions remain eligible through their declared grace, and their durable
receipts can settle after expiry as described in #2372. Offer a fixed
24-hour redemption-only tail via the passport. It controls new spend
requests only. A valid purchase already committed before expiry returns
the same grant receipt on a retry, including after the tail. Archive totals
and unspent balance after the tail, with no conversion to regular coins or
future festival balances. A pending timely completion confirmed after the
tail updates its archived earned total and grants any direct prize/XP.
Its archived tickets do not reopen spending. Display the expiry and pending
receipt status before earning and purchasing. Earned ownership and titles
remain available after expiry.

No real-money wagering, loot boxes, random paid draws, cash-out, teen
gambling, or trading festival currency. Rewards remain purely in-game.

### Discovery and accessible presentation (#2375)

Extend `EventCalendar` in `src/client/ui/panels/` with active and upcoming
annual rows alongside its weekly nights and contest/quick rows. Reuse
`formatWait`, show actual New York date ranges and local session times,
label current/upcoming/preview status in text, and keep the existing
focusable scroll region. Announce meaningful arrival/start/finish changes
without an aria-live announcement on every countdown tick.

Use the map's existing location/route requests to navigate to a nearby
street anchor, walk-in or existing trip entry. Show local activity markers,
opt-in phone/calendar reminders and festival headlines in CityNews. Keep
city score news intact and announcements dismissible. Deduplicate reminders
by occurrence/session and user preference, clear old routes/markers on
close, and avoid repetitive prompts on reload. Upcoming festivities
provide dates and a location without opening festival-only interactions.
Arrival and entry must work with the map, calendar and normal walking
rather than requiring debug room jumps.

Use the established UI tokens and accessible form controls. Keyboard nav,
visible focus, readable contrast, touch-size targets, text descriptions of
sounds/visual clues, adjustable sensitivity and reduced motion apply to
event UI and play. No reward requires exposure to startling or flashing
effects, speed-clicking a dismissive overlay, or a social/romantic action.

## 3. Annual festival program (#2376–#2391 and #412)

The following are proposed game dates established by this design. Relative
weekday rules use New York dates, with Friday–Sunday meaning three inclusive
days. Recurring date definitions must be testable independently of their
content. Each table row identifies the owning implementation issue, public
activities and baseline reuse. Where a new activity is listed, deliver a
complete playable start, objective, feedback, completion and exit, plus
the festival adapter. A venue reference is a placement candidate, subject
to the physical route and site budget checks before enabling it.

### Flagship festivals

Deliver these end to end before expanding the calendar, exercising both
long-running windows and one that crosses years.

| Issue | Festival ID and annual window                          | Places, decor and playable program                                                                                                                                                                                                                                                                                       |
| ----- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| #2376 | `boardwalk-fair`, July 1–31                            | Boardwalk Arcade, amusement park, fairground midway. Illuminated booths, bunting, rides, ring toss, balloon darts, bumper cars, Skee-Ball challenges, food and earned-prize stalls. Reuse current arcade scoring/session and ride systems; coordinate #245, #247, #248 and #307. Permanent rides and walkways stay open. |
| #2378 | `haunted-october`, October 15–31                       | Haunted House and fairground (existing seasonal pumpkins and bats). Fog, costume events, haunted maze, ghost hunt, pumpkin carving, escape-room puzzles, trick-or-treating and supernatural clues; extend `hauntedRun` and `hauntedSets`, coordinate #246. Offer a low-scare participation path.                         |
| #412  | `halloween-night`, October 31, gala 19:00–23:00        | Dedicated club costume night, themed decor and music with a handwritten situation bank of at least ten lines. Distinct calendar listing from goth night; an explicitly hosted local stage interval preserves ordinary weekly event precedence outside it. #2378 integrates this night.                                   |
| #2379 | `winter-rink-market`, December 21–last day of February | Ice Rink and its approach. Lit market stalls, snowball arena/sculptures, skating competitions, curling, seasonal warm food and mocktails. Reuse ice show and curling session/scoring; themed snow arena works even when the weather happens to be clear. Keep rink and exits accessible on all dates.                    |

### Remaining recurring festivals

| Issue | Festival ID and annual window                                                                                        | Places, decor and playable program                                                                                                                                                                                                                                                                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #2380 | `lunar-new-year`, lunar month 1 days 1–15                                                                            | Chinatown/Koreatown, Night Market, boba/ramen venues. Expand existing lantern dressing into culturally researched food stalls, performances, activities and keepsakes; avoid conflating different cultural traditions.                                                                                                          |
| #2381 | `valentine-masquerade`, February 10–14                                                                               | Plaza, Velvet Room, Catwalk and photo spots. Masks, fashion/dance rounds, consensual dates, friendship gifts and solo alternatives. Coordinate #265 and #266 for interactions.                                                                                                                                                  |
| #2382 | `carnival`, Easter −51 to Easter −47 days                                                                            | Friday before Mardi Gras through Mardi Gras Tuesday. City/boardwalk route, brass performances, floats, masks and costume events; reuse Parade and BandShell with tier-appropriate refreshments.                                                                                                                                 |
| #2383 | `flower-festival`, April 1–7; `cherry-blossom`, April 8–14                                                           | Garden, florist, parks and waterfront. Garden parties, picnics, flower-arranging, botanical hunt and garden photography; cherry blossom lantern walks and themed photo rewards. Reuse bouquets and photo mode; coordinate #681 and #215.                                                                                        |
| #2384 | `st-patricks-hunt`, March 15–17; `easter-hunt`, Good Friday through Easter Monday (Easter −2 to +1 days)             | Distinct city treasure and egg hunt clues, props, stalls, reward progress and clear routes. Keep the St. Patrick's celebration alcohol-free in public play; derive movable Easter.                                                                                                                                              |
| #2385 | `earth-day`, April 22–24                                                                                             | Park and Garden cleanup, planting and recycling activity counts. Reuse gardening and city finds; offer solo goals and a verified contribution interface for #2410.                                                                                                                                                              |
| #2386 | `fashion-week`, second Friday of September through following Thursday                                                | Catwalk runway shows with themed outfits, designer pop-up boutiques in shopping venues, red carpets, photo shoots and seasonal collections. Extend existing fashion scoring/wardrobe, coordinate #268 and #241.                                                                                                                 |
| #2387 | `pride`, June 1–30                                                                                                   | Existing Pride decor and boardwalk parade, rooftop/city club celebrations, rainbow Roller Rink, vendors and inclusive dance/social goals. Keep `prideNight` and parade quick cycle timing; reserve headline parade for last Saturday of June, 18:00.                                                                            |
| #2388 | `beach-festival`, August 1–15; `fireworks-festival`, July 3–5; `mermaid-festival`, August 16–22                      | Beachside and Surf Shack volleyball, sandcastles, surfing and parties; waterfront scheduled fireworks at 21:00 on July 4; Mermaid Cove, Open Water and Reef Dive underwater treasure and apparel. Reuse respective sports, dive and fireworks systems.                                                                          |
| #2389 | `outdoor-music`, third Friday of August through Sunday                                                               | Park BandShell, separate themed stage areas, Music Studio and suitable hangout/camping places, DJ sets, scheduled performances and dancing. Reuse dance-off and audio bus, keep stage sound proximity and crowd budgets.                                                                                                        |
| #2390 | `oktoberfest`, September 20–October 5; `night-food`, October 8–10; `harvest-market`, November 1–9                    | Farm, Uptown Farmers Market, Night Market and dining venues. Distinct seasonal stalls, food challenges, produce, meals and bands; mocktails and foods in public tier. Oktoberfest uses the game's fictional window and alcohol-free public presentation. Research authentic traditions. Coordinate #215 and #880.               |
| #2391 | `holiday-market`, December 1–January 6; `city-lights`, December 15–January 6; `new-years-eve`, December 31–January 1 | Plaza market, tree, illuminated neighborhood displays and home decor, Secret Santa/gifts where #2411 permits. Lights festival walking/photo trail. Synchronized New Year's countdown at 23:59 December 31, midnight fireworks and recap at the waterfront/plaza. Inclusive presentation; reuse seasonal dressing and fireworks. |

On overlap, the Christmas/holiday market and rink market have different
locations; New Year's Eve shares the city-lights window but uses a reserved
countdown/stage session. Carnival, Valentine's, and Lunar New Year may be
concurrent, with distinct routes and themed hosts. Pride's June programming
can coexist with the seasonal sports calendar and retro nightlife. Garden
and harvest programming supplements rather than replaces ordinary produce,
farm, floral and cookery activities.

## 4. Special city festivals and traveling attractions (#2392–#2407)

| Issue | Festival ID and annual window                                                                                         | Places, decor and playable program                                                                                                                                                                                                                                                                                                                                                                             |
| ----- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #2392 | `city-anniversary`, October 13–14                                                                                     | October 14 is the proposed anniversary of the first Daydaze repository commit in 2026. Major city parade, customizable floats, neighborhood block parties, performances, fireworks at 21:00 on October 14, commemorative prizes. Reuse city parade/float system and keep streets traversable.                                                                                                                  |
| #2393 | `yacht-week`, first Friday of May through following Thursday                                                          | Marina, Yacht and existing boat routes; yacht parties, sailing race with safe start/finish/rescue, fashion shows and luxury rewards. Reuse existing travel and yacht schedules.                                                                                                                                                                                                                                |
| #2394 | `film-festival`, first Friday of February through Sunday; `comic-convention`, first Friday of November through Sunday | Drive-in, screening venue and arcade/convention spaces: red carpets, screenings, celebrity appearances, original cosplay, collectibles, games and photo opportunities. Use original/authorized films, designs and characters.                                                                                                                                                                                  |
| #2396 | `midnight-shopping`, first Friday of December through Sunday                                                          | Night Market, Galleria, Thrift Temple and legal street stalls. Flash sales with deterministic stock, fashion shows and merchant caravans. Sessions 22:00–02:00 starting each of the three days; occurrence closes Monday at 02:00 so the final overnight market remains valid. Normal shops keep regular routes and prices.                                                                                    |
| #2397 | `formal-weekend`, third Friday of January through Sunday                                                              | Casino Royale formalwear gala in eligible clubs with non-wagering skill rounds and original formal-event imagery; any 18+ casino-themed games use a separate restricted variant, only after age policy permits. No real-money stakes, cash-out or gambling for teens. No protected movie or brand assets. Coordinate #270.                                                                                     |
| #2398 | `food-truck-championship`, second Friday of May through Sunday                                                        | Food trucks/stalls and participating restaurants. Timed cook-offs against clear scores, themed menus, diverse cuisines and order/service rounds; reuse `cookOff`, cooking/orders and careers #261.                                                                                                                                                                                                             |
| #2399 | `beauty-expo`, first Friday of March through Sunday                                                                   | Salon, Piercing and fashion spaces. Tattoo/face-art, makeup, nails, hair and accessories demos/earned rewards; use existing editor and wardrobe fit rules. Coordinate #238 and #402.                                                                                                                                                                                                                           |
| #2400 | `car-culture`, third Friday of May through Sunday                                                                     | Dealership, Speedway and legal city race route. Car meet, paint/decoration, parade-ready cars, drag and drift competitions and street-race championship; reuse existing cars/races and coordinate #405, #1386, #677 and #512.                                                                                                                                                                                  |
| #2401 | `pet-festival`, fourth Friday of May through Sunday                                                                   | Park and Zoo/pet areas. Agility, pet fashion, adoption fair, seasonal companions/accessories. Reuse pet training and bond, coordinate #1372/#269; provide activities for people without a pet.                                                                                                                                                                                                                 |
| #2402 | `art-festival`, third Friday of April through Sunday                                                                  | Gallery, Museum, Pottery and city mural/photo sites. Creative rounds, exhibitions, photography contests, bounded moderated submissions and collectibles; reuse painting/pottery/photo, coordinate #215, #889, #892, #403.                                                                                                                                                                                      |
| #2403 | `sports-championship`, first Friday of January, April, July and October through following Sunday                      | Winter boxing at Boxing Gym, spring tennis at Courtside, summer basketball and autumn skateboarding; existing games and venues, with a score, registration, result, cancellation/tie policy per competition. #270, #677 and #679 for tournaments.                                                                                                                                                              |
| #2404 | `retro-weekend`, third Friday of March, June, September and December through following Sunday                         | Rotate 1970s, 1980s, 1990s and Y2K respectively at clubs/warehouses; fashion and dance rounds, era decor, pop-up and secret nightlife. Reuse weekly decade-night visuals/music. Restricted venues retain their own tier gating.                                                                                                                                                                                |
| #2405 | `mystery-weekend`, third Friday of October through Sunday                                                             | Public mystery clues across ordinary venues, suspects and a final accusation, extending #417 coordinated with #216. Keep mystery suitable for the public tier, and gate any optional Back Room scenes separately. Handwritten story/scripts. Distinct quest route from Haunted October.                                                                                                                        |
| #2406 | `meteor-shower`, August 11–13                                                                                         | Orbit/Hotel Rooftop and other legal stargazing sites. Scheduled fictional meteor viewing at 22:00 on August 12, telescope/photo targets and celestial keepsakes. Use current stargazing and sky effects; keep rare show rare.                                                                                                                                                                                  |
| #2407 | `traveling-attractions`, second Friday of February, May, August and November through following Sunday                 | Seasonal rotation among traveling circus, temporary amusement fair, outdoor screening and merchant/celebrity neighborhood tour; public announcements and discoverable block parties. Reuse city joinable events, celebrity and flash-mob logic, dance battles, park attractions; coordinate #259, #513 and #990. Preserve genuinely surprising street and secret party moments on existing independent clocks. |

For #2403, use the named sport as the default featured competition for that
quarter, with each sport playable by its own registered date. Additional rounds
can be scheduled at other times when #2409 ships. For #2407, start each
seasonal occurrence with one of the four themed programs in table order.
Reserve venue resources in advance, particularly when traveling attractions
overlap yacht week or cook-offs. Surprise street shows retain their existing
deterministic short windows and can be themed by nearby active festivities
without requiring a new annual claim or changing their independent schedules.

Exact stage times for short-hosted performances, fashion runway heats,
tournament starts and local stall hours belong to the content slice.
Register them as typed session definitions and advertise them once there is
a complete route, tested terminal behavior and an approved asset set.
Default ordinary festival activity hours are the entire displayed window.

### Handwritten dialogue and creative assets

Existing authored dialogue is indexed through `src/game/dialogue/`; filter
with the relevant venue or existing situation. Reuse the appropriate
carnival-barker, ride-operator, cotton-candy-vendor, ticket-cashier, DJ, fan,
bandleader, club-dancer, event-night, florist, gardener, farmhand,
produce-vendor, street-food-vendor, stylist, nail-tech, piercer, potter,
gallerist, harbormaster, captain, lifeguard and pit-crew banks. Reuse the
haunt's authored material, existing joining/city-event reactions and current
night dialogue wherever contexts match.

The dedicated Halloween gala implementation (#412) reserves the Velvet Room
stage on October 31 from 19:00 to 23:00 New York time. It reuses the room's
existing dance floor, routes and ordinary age-filtered venue dialogue, amber
lantern decor and the existing procedural club track. Before the draft can
ship, the owner or designated human author must supply a dedicated Halloween
host situation with at least ten handwritten 13+ lines from a costume gala
host (the existing club-dancer role); the final content slice must mount a
talking host at the Velvet Room and register this situation.
Suitable lines should support the costume gala, dance floor and welcoming
players without alcohol references.

New NPC situations require at least ten handwritten lines each. The owner
or designated human author supplies new Halloween host lines, new festival
hosts/vendors where current banks cannot fit, culturally specific
celebration lines, clues and mystery scripts, quests, traveling show hosts,
new event jobs and social celebration dialogue. No AI-generated dialogue,
clues presented as character lines, or story scripts. Register authored
banks and verify the existing dialogue content tests, including adult
filters. Use descriptive UI instructions and localization-friendly event
metadata for mechanics, distinct from NPC speech. This design contains no
NPC lines or creative scripts.

Asset-driven slices review current inventory before importing/building new
models, sound, animations and textures. Search suitable free assets first,
archive originals and credit approved imports, inspect geometry, routes and
LOD cost, and use the game's unique visual style. For cultural celebrations
research details before building, with human review of names, foods,
costumes, symbols and authored text. Keep them inclusive and age-appropriate.

## 5. Server authority and age access

The current game supports offline play and optional guest/account multiplayer.
The normal online room relay and score-report paths are useful for presence
and practice but do not verify a claimed competition result. Do not treat
arbitrary client score messages, cloud-save fields or a client tier flag as
authoritative. Existing server progression receipt and revision handling
(`server/src/progressCore.ts`, `progressStore.ts`, and
`src/net/client/progressSync.ts`) provides an integration precedent.

- Put shared/competitive lifecycle rules in pure game/server units. Treat
  Cloudflare Worker endpoints as authenticated, validated adapters. A
  server-owned occurrence+tier+division room or Durable Object handles
  ephemeral registration, schedule, round state and synchronized scores;
  durable D1 records hold account registrations, authoritative claims and
  results, votes, goal contributions and revisions. Use unique keys and
  atomic conditional commits for claims and currency. Scope every access by
  account, occurrence and server tier. Do not use the player ID sent in a
  payload as account authorization.
- On online start, accept a typed activity choice, resolve current live
  occurrence and tier on the server, validate prerequisites/location as
  appropriate and issue a run ID with deadline, server seed and content
  version. On completion, verify the gameplay results on the server (for
  example, validate deterministic action history against rules, observed
  milestones or authoritative simulation). Cap rates and input sizes.
  A minigame without verifiable evidence may run in local practice mode
  with only local noncompetitive progression. Ship online claims for that
  activity only once it has an authoritative settlement path.
- Return immutable settlement receipts with server revision, canonical
  balances and canonical progression XP for a signed-in account. Retry
  the same request ID after interruption. Reject an unknown request,
  changed payload, wrong account or run without a timely recorded
  completion. An idempotent retry of a verified timely completion remains
  valid after the run deadline or redemption tail. Apply returned receipts
  once and adopt newer revisions on reconnect. Ordinary cloud-save updates must not claim authority over
  their values. Guest local progress remains local and cannot produce
  online leaderboard results, transferable gifts or communal totals.
- In #2373, implement local persistence serialization for the
  same-profile read, validate and
  read-modify-write, including concurrent ordinary save updates, through an
  available cross-tab lock or transaction
  (for example, a browser lock or transactional local storage layer with
  durable recovery). Re-read the durable record under the lock, then
  produce one functional update. If storage or serialization is unavailable,
  show a retryable error for currency writes rather than report a durable
  success. StrictMode/repeated save reducers cannot emit multiple prizes.
  Merge immutable receipts idempotently with identity validation, never
  blindly union mutable ticket balances. Bound pending history and compact
  closed occurrences to archive summaries with enough claim identity data
  to preclude repayment.
- Apply `ContentTier`, `allows` and `mayEnter` from
  `src/game/core/age.ts` to registry and route eligibility. Implement pure
  `festivalSchedule(nowMs, tier)`, `eligibleActivities(occurrence, tier)`,
  `eligibleSessions(occurrence, tier)` and
  `eligibleCatalog(occurrence, tier, nowMs)` against the explicit tier.
  Use these same gates in both server and client. The pure registry should
  exclude restricted rows and nested session/activity/catalog definitions
  from the public result. Use
  `ADULT_OK` in client gating and the server's independently verified age
  and server tier for real 18+ content. Until birthdate checks and 18+
  servers ship, restricted content is development-only. In the public
  tier filter before UI, news, map pins, route, asset mount, NPC lines,
  activity, result, catalog and claim. Direct room/route access and forged
  client messages must still be rejected. Public completions must be
  possible independently of any adult variant. For an ordinary venue
  used by a festival (including Back Room), gate restricted elements where
  required and preserve the venue's existing public access rules.
- Default parties and nighttime events serve fictional-brand mocktails,
  sodas and food. The adult club/food/hangout variants may follow existing
  policy for alcohol or other restricted content only where explicitly
  appropriate. Casino-themed 18+ games remain free, with no real-money
  wagering or randomized paid prizes. Teen gala uses ordinary skill games
  and formalwear; no gambling presentation or restricted assets.
- Use existing chat moderation, block/mute/report and privacy systems for
  online events. Never share player-hosted event location, private
  relationship details, photos or age without the relevant consent. Keep
  public and adult servers, competitions, votes and aggregate counts
  separated. Apply safe display-name/UGC rules, rate limits and moderation
  to scoreboards, custom float designs, creative displays, cosplay,
  invitations, gifts and photo sharing. Use opt-in participation and
  reversible decisions; leaving or declining an invitation costs no reward.

The #2372 activity slice owns the typed admission and result-evidence
contracts. The #2373 ledger slice owns the initial authenticated server
run issuance, account and tier checks, verification, idempotent completion
receipt/revision, server XP integration, profile save merge, local cross-tab
lock and one authoritative example activity. The #2374 economy slice owns
server ticket settlement, allowlisted grant/purchase transaction and
receipt recovery, including expiry. More online competitive formats and
shared authoritative round state build on these in #2409. Each content
slice adds its own server-verifiable evidence adapter if it enables an
online-earning activity. Guest-local features can release independently
while the authenticated variants remain disabled.

## 6. Long-term social and progression slices (#2408–#2413)

### Seasonal quests (#2408)

Extend city finds and the existing journal (`city/events/finds.ts`,
`findLocations.ts`, `useCityFinds`) and story/hobby work #258/#269.
Register quest definitions keyed to occurrence/version with unique clue IDs,
physical locations, prerequisite clue or action IDs and explicit eligible
reward. A pure progress state holds discovered-ID set, current objective,
terminal outcome and claim receipt. Allow any order consistent with
prerequisites, reject duplicate pickups, check location/access and support
reload and interrupted chains. Implement at least one route across multiple
venues with meaningful final discovery. On expiry archive progress and
remove markers/interactive props; a future occurrence starts fresh with
new claim keys. Reuse permanent collectibles independently and never
consume permanent find IDs as temporary clues. Every new scene and
character line requires human-written content.

### Cooperative challenges and tournaments (#2409)

Register accounts ahead of a declared round, group by tier and eligible
division, then transition registration open → locked → running → completed
or canceled. A server round seed and clock drive starts/deadlines. Validate
actions or server-observed outcomes; aggregate cooperative counters and
leaderboards from unique verified results. Support ties (shared placement
and capped reward), deterministic bracket progression, cancellation without
penalty, bounded reconnect and documented forfeit at deadline. An account
can reconnect into its existing registration without new rewards. Keep
spectator presence distinct from participants and the solo path available.
Existing room message relay is for synchronization/presence and not
proof of a score. Coordinate dance battle #213, derby board #904 and
tournament #270, using shared verification/receipt interfaces from section 5.

### Community goals, jobs and volunteers (#2410)

Goals keyed by occurrence, tier and goal ID declare an eligible contribution
kind, target, reward unlock and bounded duration. Server records each verified
contribution ID once, updates aggregate and revision atomically, and crosses
a target exactly once to unlock the announced shared celebration. A snapshot
on reconnect reflects that revision, including an already fulfilled goal.
Public totals never include restricted groups. Reward contributors through
eligible unique claims with a clear personal participation threshold.
Provide independent solo achievements when shared targets are missed.

Build temporary festival photographer, ride operator and promoter shifts
using current shift desk and career rules (#261, #361, #403), with entry,
observable tasks, progress, exit and completion. Volunteer levels and event
reputation accrue from capped verified participation. Bound shifts by local
session deadline and record earned XP in the established progression system.
Leaving/expiry cancels unfinished work safely.

### Celebrations, gifts and invitations (#2411)

Coordinate with hosted parties/social relationships #265/#266. Provide
themed parties and friendly competitions, holiday house parties and home
decor, opt-in personal celebrations, Secret Santa and friendship gifts,
consensual Valentine's dates and wedding anniversaries. Ordinary home
ownership and earned furniture remain usable after expiry. Extend the
existing party and online block/report infrastructure.

Server invitation state is pending, accepted, declined, revoked or expired.
Rate-limit sends and notifications; validate friendship/host eligibility,
tier, space access, consent and mutual blocks at send, receive and accept.
Revoke access on leave or block. A birthday is opt-in using a chosen display
month/day or celebration date; never publish or infer actual age/full
birthdate. Recipient consent is required before acquiring social gifts.
Use allowlisted server-owned grant entitlements, single-use gift receipts,
recheck block/consent on claim and expire unused requests. Do not enable
client-owned inventory transfers before the authoritative social systems
exist. Decline/leave and platonic alternatives carry no penalties. For gifts
that require stock or tickets, settle atomically and visibly recover from
failed or rejected gifts.

### Memories, albums and yearly recap (#2412)

Add event photo booths/locations and album metadata linking optional
photo ID, originating occurrence/start year, souvenirs and stamps. Reuse
photo mode, paired photo-booth consent and the album snapshot validation.
Keep image binaries out of the cloud save; existing local album storage
and export bounds are the model. Retain compact achievement/archive
metadata if a player deletes a photo, avoids taking photos or clears local
image storage. Make local retention and explicit sharing/delete controls
clear. Paired photos require consent and no automatic image relay. Public
display must follow current moderation and block rules.

Produce summaries per occurrence start year (including winter participants
in the next calendar year), stamps, activities and earned keepsakes from
the ledger. Show personal annual recaps when opening the passport or
New Year's event, and support private, opt-in resolutions. No cross-player
comparison needed. Store compact archive data separately from mutable
current ticket state, and bound local image retention by existing album
capacity. Preserve earned items, stamps and yearly summaries over multiple
years; design archival compaction around the validated save-size cap and
smaller browser keepalive uploads. Higher storage or sharing capacity
would require an explicit storage/privacy decision.

### Yearly themes and player planning votes (#2413)

Before the next occurrence, expose a committee poll for approved themes,
reward rotations, vendors and special surprises, with a fixed opening and
closing instant, options, poll ID/version, age-tier field and visible result
rule. Default one ballot per eligible account per poll; allow changing it
until cutoff, verify server time and tier, idempotently settle replacements,
and reject closed/retired options. Ties use a published stable option-order
tie-break. Anonymous offline votes affect their local preview only.

At close write an immutable winning approved config for the next
occurrence/version, retaining historical results, catalog references and
claims. The selected config determines that year's rotating activities,
vendors, rewards and special themes. If no eligible votes, use the
published default theme. No client-supplied assets or unmoderated free-text
poll options. Keep a consistent start date and public safe path. Integrate
with free seasons #270 where appropriate, preserving all historical
ownership; no player should have to reacquire an already earned item
because a theme changed.

## 7. Release slices and acceptance (#2369, #2414)

The parent issue remains the coordination record. The first implementation
plan is [annual festival calendar](../plans/2027-01-02-seasonal-festival-calendar.md). Each of the 44 new issue
numbers and the existing #412 is mapped above or here to its scope, with
calendar window, interface or verification outcome. The phases below
provide deployable boundaries. Enabling content is a separate registry
step taken in the same slice as its acceptance.

| Phase                 | Issues                                                                                                  | Independent delivery gate                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Design             | #2369                                                                                                   | Owner-reviewed spec, settled foundational rules and documented creative choices.                                                                |
| 2. Calendar           | #2370                                                                                                   | Pure schedule and clock integration with preview and existing weekly calendar regression.                                                       |
| 2. Scene              | #2371                                                                                                   | Shared overlay renderer, test placement, cleanup, low-tier route and visual verification.                                                       |
| 2. Activities         | #2372                                                                                                   | One existing minigame available via festival entry with normal-mode regression and cutoff tests.                                                |
| 2. Ledger and economy | #2373, #2374                                                                                            | Passport, durable first completion, tickets, one typed grant and verified online authority before online grants are enabled.                    |
| 2. Discovery          | #2375                                                                                                   | Reachable, accessible annual entries, current/upcoming map and news/phone integration.                                                          |
| 3. Flagship           | #2376, #412, #2378, #2379                                                                               | Fair, Halloween night/Haunt and winter market each fully playable and available in correct windows.                                             |
| 4. Recurring program  | #2380, #2381, #2382, #2383, #2384, #2385, #2386, #2387, #2388, #2389, #2390, #2391                      | Each issue's named activities, distinct windows, tier-safe decor/audio, complete rewards, route and regression tests before enabling its entry. |
| 5. Special program    | #2392, #2393, #2394, #2396, #2397, #2398, #2399, #2400, #2401, #2402, #2403, #2404, #2405, #2406, #2407 | Each feature independent of other special events, with prereqs (e.g. #512, #417) respected and full slice acceptance.                           |
| 6. Long-term          | #2408, #2409, #2410, #2411, #2412, #2413                                                                | Each extends the shared interfaces without blocking public solo content; authoritative online integration and consent before enablement.        |
| 7. Acceptance         | #2414                                                                                                   | Run full-year matrix, review visuals and authored/licensed content, verify merged child issues and close parent on completion.                  |

Parallelize independent base slices after #2370. #2371, #2372 and #2375 can
develop together against the same registry/location contract. #2373 depends
on #2372, #2374 on #2373. Flagships require decor, activity and reward
infrastructure; #2378 also waits for #412. Run the discovery route, even
where its issue is not an explicit dependency, before enabling an event.
Phases 4 and 5 can then produce scoped independent PRs, keeping registry
edits small, coordinating shared placement files and avoiding broad room
rewrites. #2408 uses ledger/discovery, #2409 activity/ledger.
The #2410 slice uses ledger/online competition, #2411 calendar/rewards/relationships,
and #2412 ledger and #2413 rewards/online competition. Follow child issue
dependency links when they add other preconditions. This allows bounded
offline and public-tier releases while shared competitions or adult
verification are still under construction. Keep shared or adult entries
unadvertised as long as prerequisites are outstanding.

If a required 3D asset is unavailable because Sketchfab is down, follow the
owner’s content-slice instruction: preserve and push the branch, record the
exact model/asset needed and blocker on its issue, remove the blocked
worktree and move to another ready issue. Resume the preserved branch when
its asset is available. This keeps content slices independent.

### Test and capture matrix

Write failing pure tests first in each slice and cover all new/changed
branches. The final acceptance issues verify the integrated matrix:

| Area                    | Required cases                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Calendar                | Fixed start−1 ms/start/end−1 ms/end, invalid date, leap-year February, New York midnight with different browser timezone, both DST changes, year rollover, Easter/Carnival and Lunar New Year known dates in multiple years, ordinal Friday, overlaps and multiple occurrences/year, planned vs enabled, live server offset, preview override/reset, weekly and quick-night regressions.                                       |
| Activities and routes   | Normal and festival entry, unreachable/locked route, consent/access, score directions and limits, cutoff and grace deadline, duplicate completion, abort/reload/disconnect, safe return and cleanup, continued normal gameplay; every activity in each issue has an actual playable terminal outcome.                                                                                                                          |
| Save and economy        | Legacy/malformed data, valid historical and unknown retired records, first and repeat claim, insufficient funds, invalid item/tier, duplicate ownership, sold-out/expired catalog, year rollover, grace, timely receipt retry after redemption tail, storage exceptions, concurrent same-profile tabs/devices, auth changes, stale revision/retry, server XP receipt and local XP separation, persisted ownership and archive. |
| Online                  | Two-player authoritative start/result, deterministic ties, score/action tampering, clock spoofing, disconnect/reconnect, forged cross-account request, duplicate receipt, shared goal threshold, vote cutoff/tie, invitation/gift expiry, block and report, separate tier rooms and denied preview actions.                                                                                                                    |
| Safety and inclusion    | Pure tier-filtered schedule/activity/session/catalog and teen label/assets/NPC lines/entry/interactions/claims all gated; dev-restricted and verified adult variants separately tested when available. Solo/platonic routes, no required high scores for base prizes, no involuntary invitations, moderation and UGC limits.                                                                                                   |
| Presentation            | Keyboard, pointer/touch, focus and readable countdowns; reduced motion, scare/flash alternatives and non-audio completion cues; all real interactions have suitable sound and volume/teardown checks.                                                                                                                                                                                                                          |
| Render and asset review | Each new seasonal setting on low in representative day/night, street/doorway/interior or standalone arrival/return; busy overlap, active vs expired, routes, distant LOD, actual draw calls/triangles/lights. Inspect captures and verify two or more concurrent event layers. Record archive/checksum/licenses/credits for imports and all required handwritten banks.                                                        |

Use `?date=` and the existing dev date controls for deterministic visual
coverage, including a winter date after New Year's, movable festivals in
different years, a date with overlapping Pride/retro, and December market
with countdown. For night sessions use the dedicated dev-session clock and
ordinary lighting flags, without unlocking durable rewards. Use injected
clock instants for exact boundary unit tests. For winter, the 2027
occurrence ends March 1, 2028 at New York midnight and includes February
29, while the 2026 occurrence ends March 1, 2027. Assert Lunar New Year
February 6, 2027 and January 26, 2028, Easter March 28, 2027 and April 16,
2028, Mardi Gras February 9, 2027 and February 29, 2028, and last-Saturday
Pride sessions June 26, 2027 and June 24, 2028. Exercise the New York
midnight changing annual selection while the ordinary UTC night clock
does not change, and a UTC week/night boundary changing the weekly
selection without switching the annual civil date. Cover stage ownership
and restoration under both boundaries, preview reset and overlapping
hosted sessions. Browser tests enter through
ordinary HUD and routes (debug jumps can prepare a starting position),
with existing canvas readiness and test-map conventions. Run the relevant
unit tests, reviewed shots/recordings for visual/motion slices and required
CI. The acceptance PR checks the entire year as a representative date
matrix and cross-checks every child issue; no parent completion based on
one successful preview.

## 8. Alternatives and design decisions

- **Calendar architecture.** Use a separate annual registry and adapt
  existing venue/event mechanisms. Combining all festivals into the UTC
  weekly-night registry would entangle annual dates, quick shows and room
  theme precedence; a separate fully disconnected scheduler would duplicate
  the existing city clock and location definitions. The chosen approach
  shares the New York clock and keeps existing event mechanics intact.
- **Date windows.** The tables are the proposed Daydaze dates. They align
  with current seasonal dressings, movable calendar traditions and the
  first repository commit. The owner has delegated the anniversary date and
  broad windows to this design. Specific culturally meaningful designs and actual
  placement, stage times and display names can be finalized with each
  content slice without changing interfaces.
- **Economy.** Occurrence-scoped earned tickets and a disclosed redemption
  tail avoid cross-year balance inflation. An ongoing universal currency
  would require future catalog balancing and migration rules. Default to
  guaranteed cheap keepsakes and conservative first-completion rewards;
  fine-tune thresholds, prices and grant inventory per slice to keep rewards obtainable and activities engaging.
- **Offline/online.** Preserve current guest play with local rewards.
  Online competitive and shared progress needs verified server settlement;
  a client-trusted common wallet would create duplicate grants and false
  scores. A future guest-to-account reward transfer or broader inventory policy
  would need an explicit trusted migration design. The current scope keeps
  earned local and authoritative online progress separate.
- **Content decisions.** Creative styling, eligible reward designs, researched cultural details
  and public creative options can be finalized in each slice. Human authors
  provide original dialogue and clue scripts. Restricted casino presentation
  and any change to broader social/privacy policy require the existing
  owner-only policy decisions. Default to public
  non-wagering, free participation and safe, consent-based choices. Keep
  existing age-check, relationship and online privacy work as prerequisites;
  these sections describe integration without changing those policies.
