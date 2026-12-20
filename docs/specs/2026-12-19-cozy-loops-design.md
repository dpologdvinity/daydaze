# Cozy loops: farm to market, the Marina Derby, pottery to Gallery 44 (#215)

Design for [#215](https://github.com/dpologdvinity/daydaze/issues/215). The
owner delegated every design choice; no owner Q&A was possible, so each
decision below is the agent's call and is marked as such. Flag any you
disagree with in review.

## Why

Daydaze is GTA meets IMVU (`docs/VISION.md`): a city to get into trouble in,
and glam rooms to dress up and hang out in. Both need a counterweight: quiet
things to do between a police chase and a club night, the way real city life
has a Saturday market and a pottery class. These are the cozy loops. Each is a
small routine you can run in ten minutes or spread over days, pays a little
into the wallet (`src/game/wallet.ts`) like the short shifts
(`docs/specs/2026-11-20-short-shifts.md`), and leaves something behind to
show for it: a shelf of your own ceramics, a derby trophy, groceries in the
bag. The bar is "perfection and wonder": each loop must feel finished, warm
and alive (animated chores, NPCs who notice you), not a stat screen.

### What already exists (read before building)

Far more of this is built than the issue suggests. The work is closing the
loops, not opening them.

| Piece                   | Where                                                                                                                                                                                    | State                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sunny Acres Farm        | `src/game/farm.ts`, `src/client/rooms/Farm.tsx`, `src/client/rooms/farm/FarmPanel.tsx`                                                                                                   | Six plots, four crops (carrot, tomato, corn, wheat) with seed and sell prices and 90 to 150 s growth timers; plant, water (growth starts only once watered), four model stages, harvest into `FarmSave.groceries`, sell at the farm stand (`sellProduce`), four animals to feed, a fishing pond. Saved in `save.farm`, validated by `cleanFarm`. A gated trip room (`farm` → `city`), not yet a walk-in (#681). |
| Farmers market          | `src/game/city/farmersMarket.ts`, `src/client/city/ParkPanel.tsx`                                                                                                                        | Eight Uptown stalls open weekends 8:00 to 16:00 on the player's clock; four sell a crop into the farm groceries at `marketPrice` = `ceil(1.5 × sellPrice)`. Vendor lines: `dialogue/produce-vendor.ts`. Nothing sells produce here yet.                                                                                                                                                                         |
| Skyline Supply          | `src/game/market.ts`, room `market`                                                                                                                                                      | The downtown grocery: aisles, produce bins (`PRODUCE`), checkouts, cashier and guard. Sells snack and water only.                                                                                                                                                                                                                                                                                               |
| Fishing                 | `src/game/fishing.ts`, `src/client/rooms/shared/Fishing.tsx`, `src/client/rooms/marina/session.ts`                                                                                       | Five spots (marina, boardwalk, farm pond, forest lake, open water), five casts a trip, seeded bites and species, `strike` with a 0.8 s hook window, `tripKg`. A finished trip calls `award("fishing", kg)` (grades 30 / 15 / 6 kg → 40 / 25 / 12 / 5 coins, hustle XP). Playwright covers every spot.                                                                                                           |
| Starboard Marina        | `src/game/marina.ts`, room `marina`, `src/client/rooms/Marina.tsx`                                                                                                                       | Landing with the yacht-club bar and benches, T of docks, `FISH_SPOT` at the end of the long dock, yachts, the Starlight gangway, a jet-ski race. No fishing NPCs.                                                                                                                                                                                                                                               |
| Clay Day (pottery)      | `src/game/pottery.ts`, room `pottery`, `src/client/rooms/pottery/`                                                                                                                       | Eight-band wheel, three targets (bowl, vase, mug), five glazes, `scorePot` (0 to 100) and `award("pottery", score)` (grades 95 / 80 / 60). Exactly one `FiredPot` is kept (`save.pottery`, `cleanPot`); it shows on the apartment's `PotteryShelf`. Dialogue roles `potter` and `pottery-regular` exist.                                                                                                        |
| Gallery 44              | `src/game/gallery.ts`, room `gallery`, `src/client/rooms/Gallery.tsx`, `src/game/painting.ts`                                                                                            | White cube, curated art (`artworks.ts`), two plinths, a bench, a `DESK`, an easel where the player paints and hangs one piece on the open wall. Nothing is sold.                                                                                                                                                                                                                                                |
| Economy and progression | `wallet.ts` (`earn`, `spend`, `MAX_COINS` 999,999), `progression/activities.ts` (`rewardXp`, `GAME_LADDERS`: fishing and pottery → hustle), `prizes.ts`, `challenges.ts`, `contracts.ts` | Coins are client-owned until trading or online boards exist (VISION; `docs/security.md` "Known gaps"). XP is server-owned for accounts; the client pays itself first. Shifts cap grinding with `FULL_PAY_SHIFTS` (3 a day, then half pay).                                                                                                                                                                      |
| Scheduling              | `src/game/events.ts` (`CLUB_NIGHTS`, `schedule`, `nightOn`), `src/game/clock.ts` (`wallSeconds`, `toNextStart`)                                                                          | Weekly windows on real time, `?night=<id>` to force one, `event-*` dialogue situations.                                                                                                                                                                                                                                                                                                                         |
| Animations              | `docs/asset-inventory.md` "Use next" item 2                                                                                                                                              | Quaternius Universal Animation Library 2 (CC0) has `Farm_PlantSeed`, `Farm_Watering`, `Farm_Harvest`, `Walk_Carry`, `PickUp_Table`; none is on the doll yet. The farm plays idle stand-ins.                                                                                                                                                                                                                     |

Two existing problems this design fixes on the way: crops ripen in two
minutes, so the farm is an arcade grind (six corn plots pay about 360 coins
every 2.5 minutes, ten times a shift), and the only buyer is the farm stand,
so "farm to market" is a sign with no road.

## Goals

- Three loops a player can learn in a minute and run on autopilot: plant and
  come back; fish the derby; throw a pot and consign it.
- Each loop ends in the wallet through `earn` and in the hustle ladder through
  `rewardXp`, at rates in line with the short shifts, and leaves a keepsake.
- Every loop reuses what exists: the farm, the five fishing spots, the wheel,
  the gallery, the dialogue picker, the prize desk, the schedule helpers.
- Calm pacing: things grow while you are away, nothing rots, nothing nags.
- Alive: NPCs with handwritten lines at every step, and the farm chores
  animated.

## Non-goals and anti-goals

- **No grind wall and no punishment.** Crops never wither, pots never break on
  the shelf, a missed derby is only a missed derby. Caps are soft: past them
  the pay halves (as shifts do), nothing locks.
- **No timers you have to babysit.** Growth and gallery sales happen on the
  wall clock, offline included; there is no energy, no watering streak.
- **No pay-to-win, no real money, no loot boxes**
  (`docs/specs/2026-11-19-progression-design.md`).
- **No AI-generated dialogue.** Every line is handwritten, ten or more per
  situation (`src/game/dialogue/content.test.ts`).
- **No real brands.** Seeds, glazes and fish are made up or generic.
- **All ages.** Nothing here touches alcohol, drugs or 18+ venues; no
  `ADULT_OK` branch anywhere in these loops.
- **Not in scope:** online leaderboards or trading of produce and pots (both
  need a server-owned economy, see Online), new rooms or walk-in placements
  (#681 and #671 own those), selling paintings, pets on the farm, new crops
  beyond the four, pottery as wearable jewelry.

## Loop 1: farm to market

**Agent's calls.**

### Growth

- Growth stays real time on timestamps (`plantedAt`, `wateredAt`), so a plot
  planted at night is ripe in the morning and `plotGrowth(plot, now)` already
  covers offline time with no catch-up code. The four stages and the watering
  rule are unchanged.
- The timers become cozy: carrot 8 min, wheat 12 min, tomato 15 min, corn 25
  min (`CROPS[*].growthDurationMs`). A session plants, goes to town and comes
  back; a day off loses nothing. `fastForwardFarm` keeps tests and the dev
  panel quick.
- Prices stay: seeds 4 / 5 / 6 / 10, farm-stand sale 12 / 15 / 18 / 30, yields
  as today. Six plots of carrots now net about 190 coins per 8 minutes if you
  stand there, about 24 a minute, which matches a full-pay shift and falls
  under it once the market cap (below) bites.

### Selling

- `sellProduce(farm, crop, count)` grows a `where` argument:
  `"stand" | "market"`. The stand pays `sellPrice`; a market pays
  `marketSell(crop) = floor(1.25 × sellPrice)` (15 / 18 / 22 / 37). Buying at a
  stall stays `marketPrice = ceil(1.5 × sellPrice)`, so there is never a buy
  low, sell high loop. A unit test asserts `marketPrice > marketSell >
sellPrice` for every crop.
- Two market buyers: the produce counter at Skyline Supply (a grocer NPC at
  `market.ts` `PRODUCE`, open always) and any crop stall at the weekend
  farmers market (the existing vendors gain a Sell button next to Buy). Same
  rule, same ledger.
- **Market day cap:** `MARKET_FULL_PAY_BUNCHES` (24) bunches a UTC day
  (`challenges.dayOf`) sell at market price; later ones at stand price. Saved
  as `farm.market = { day, sold }`, validated like `shifts`. The panel shows
  "Market price for 9 more today".
- XP: `PRODUCE_XP` 2 hustle XP per bunch sold at a market, through
  `rewardXp`, atomic with the coins. The farm stand pays coins only (it is the
  fallback, not the loop).
- Groceries also feed you: a bunch eaten from the pouch on the farm relieves
  hunger via `satisfyNeed(needs, "food")`
  (`docs/specs/2026-11-21-hunger-thirst.md`). One button, no new state.

### NPCs and lines

- New role `grocer` (Skyline Supply produce counter): `greeting-first`,
  `greeting-regular`, `tapped`, `idle`, plus two new situations
  `action-selling` (you just sold) and `action-nothing-to-sell` (your bag is
  empty), ten lines each, `when: { venue: "market" }`.
- `produce-vendor` gains `action-selling` lines (ten) for the stalls.
- Farm: the existing panel copy is enough; a farmhand NPC is a follow-up.

### Animation (asset-inventory "Use next" item 2)

- Retarget `Farm_PlantSeed`, `Farm_Watering` and `Farm_Harvest` from the
  Quaternius Universal Animation Library 2 (CC0, 65-bone rig; the
  `Universal Base Characters` share it) onto the doll through
  `art/doll/blender/mocap.py` (a new source branch for the UAL rig next to
  Mixamo), into an on-demand `farm` clip pack like `dance3`. Record it in
  `docs/assets.md` and `src/game/credits.ts`.
- `src/game/farm.ts` gains `choreClip(action)` → clip id; `Farm.tsx` plays it
  on plant, water and harvest and holds the player for the clip's length
  (as reactions do in `src/game/reactions.ts`). Other players see it through
  the action string (`farm:plant`, validated in `peerAction.ts`).
- `Walk_Carry` while holding a harvest basket is a nice-to-have, not required.

## Loop 2: the Marina Derby (fishing contests)

**Agent's calls.**

### Schedule

- One contest, the Marina Derby, in `src/game/contests.ts` (pure): a weekly
  window table like `CLUB_NIGHTS`, on the same real-time week helpers. Three
  windows a week so it stays an occasion (VISION: "variety beats
  frequency"). Like club nights the windows are on the UTC week
  (`intoWeek`), spread so every time zone gets one at a decent hour:
  Saturday 16:00 to 17:00 UTC (a late morning in the Americas), Sunday 22:00
  to 23:00 UTC (an afternoon there), and Wednesday 02:00 to 03:00 UTC (a
  Tuesday evening there). The board shows them in the player's local time.
  `contestOn(id, ms)`, `contestSchedule(ms)` (rows like `ScheduleRow`),
  `contestWindowId(id, ms)` (a stable key per occurrence, for example
  `marina-derby:2026-12-19T16Z`).
- `?contest=marina-derby` forces the window open (like `?night=`), for
  Playwright and screenshots. The dev panel gets a "Derby now" toggle.
- The phone's events list (`schedule()` consumers) shows the next derby
  alongside club nights; the harbormaster says it too.

### Entry and play

- A harbormaster NPC stands on the landing by the long dock
  (`marina.ts` gains `HARBORMASTER: Vec2`). Tapping her outside a window
  gives the next time; inside one, an Enter button. Entry costs
  `DERBY_FEE` (10 coins) through `spend`; it is the only sink in these loops
  and keeps "enter" a decision.
- Entering records `save.contests[windowId] = { entered: true, kg: null }`.
  The player then fishes the marina spot as usual (`Fishing.tsx`, unchanged):
  the first trip finished inside the window becomes the score (`tripKg`).
  A trip abandoned or interrupted by a reload does not count; you cast again
  while the window is open. The normal trip prize still pays, since it is the
  same fishing; the derby adds a podium on top.
- **The field:** five named NPC anglers (handwritten names, no real people)
  stand along the cross dock during the window (`marina.ts` `ANGLER_SPOTS`),
  rods out, with their own idle lines. Their scores come from
  `fieldFor(windowId)`: seeded by the window id (so a reload or a second tab
  sees the same board) and drawn from the marina species table at five
  casts, scaled so the field spans roughly 4 to 28 kg with the leader usually
  12 to 24 kg. A test pins the seed to the window, the range, and that a
  40 kg marlin trip always wins.
- **Placing and prizes:** rank the player's kg against the field
  (`placing(kg, field)`, ties go to the player). Podium coins
  `DERBY_PRIZES = [120, 60, 30]`, then `DERBY_SHOWED_UP` (5) for finishing
  anywhere; hustle XP `DERBY_XP = [100, 70, 45]` and 25 for finishing. Paid
  once through `earn` and `rewardXp` when the trip ends, atomic with
  `save.contests[windowId].kg`; a reload can't pay twice because the kg is
  already set. A first place puts a derby trophy on the apartment shelf next
  to the pots: `hasDerbyTrophy(contests)` derives it from any window with
  place 1, so no new save field (`records` is Vinyl Vault's, not for this).
- The board: a panel listing the field and you, live during the window, then
  a result card ("3rd of 6, 9.4 kg, +30 coins") in the house card style
  (`docs/specs/2026-12-14-ui-redesign-design.md`).

### Lines

- New role `harbormaster`, venue `marina`: `greeting-first`,
  `greeting-regular`, `tapped`, `idle`, `event-marina-derby` (window open),
  and three new situations `contest-won`, `contest-placed`, `contest-lost`,
  ten lines each. `{item}` carries the next derby time in off-hours lines
  ("Next derby's {item}. Bring a big cooler.").
- New role `angler` (the field): `idle` and `tapped`, ten each, dock talk
  only. Both roles join `ROLE_IDS` and `index.ts`.

### Online

- Coins stay client-owned and the derby board is local: you against the NPC
  field. Other players in the marina see the anglers and your fishing as they
  do now. A shared board (friends in the same window) needs the
  server-owned progress record (`docs/security.md` "Fair progress and
  boards"); it is listed as a child issue and not built here.

## Loop 3: pottery to Gallery 44

**Agent's calls.**

### The shelf

- `save.pottery: FiredPot | null` becomes `save.pots: FiredPot[]`, at most
  `SHELF_CAP` (8), newest last. `loadSave` migrates: an old single pot becomes
  `[pot]`; the `pottery` key is dropped. `cleanPots` validates each pot with
  `cleanPot` and truncates. The apartment `PotteryShelf` shows every pot
  (instanced `PotMesh` profiles; eight pots are well under budget).
- Firing a pot when the shelf is full asks which one to replace, or to take it
  to the gallery. Nothing is ever destroyed without a tap.

### Consignment

- `src/game/consign.ts` (pure): `Consignment = { pot, listedAt, price,
sellsAt }`, at most `CONSIGN_SLOTS` (3) at once in `save.consigned`.
- Price: `askingPrice(pot) = base[target] + round(score × scale[target])`,
  base 10 / 15 / 20 and scale 0.3 / 0.45 / 0.6 for mug / bowl / vase, so a
  perfect vase lists at 80 coins and a wobbly mug at 12. A glaze is a look, not
  a price (no "best glaze" grind).
- Selling is on the wall clock: `sellsAt = listedAt + 20 min + rand(seed) ×
40 min`, seed from `listedAt`, so a piece sells between 20 and 60 minutes
  after listing, online or offline. `settle(consigned, now)` returns the
  pieces sold by `now` and the coins due; the client pays them with `earn`
  (and `POT_SOLD_XP` 40 hustle XP each) the next time the gallery panel opens
  or the apartment loads, with a toast ("Your Sea glass vase sold for 64
  coins"). A reload mid-settle is safe: a piece is removed from `consigned`
  in the same save write as the coins.
- Rate: three pieces an hour at most, so about 150 coins an hour of
  excellent vases if you keep the shelf stocked, below a shift. No daily cap.
- A gallerist NPC sits at the `DESK`; the consigned pieces stand on a new
  three-slot plinth row along the gallery's east wall (`gallery.ts`
  `CONSIGN_PLINTHS`), each with a price card until it sells and a "SOLD"
  card until the player collects. The two existing plinths keep their
  sculptures.
- Online: other players in Gallery 44 see your pieces only if the room's
  shared state carries them, which it does not today; a child issue covers
  sending the consigned profiles like the apartment layout.

### Lines

- New role `gallerist`, venue `gallery`: `greeting-first`,
  `greeting-regular`, `tapped`, `idle`, `action-selling` (listing a piece),
  `action-sold` (collecting) and `action-nothing-to-sell` (no pots), ten
  each. The potter (`potter.ts`) gains ten `action-nothing-to-sell` lines
  nudging you to the gallery when the shelf is full.

## Economy at a glance

| Source                  | Coins                          | XP (hustle)        | Soft cap                                           |
| ----------------------- | ------------------------------ | ------------------ | -------------------------------------------------- |
| Farm stand sale         | 12 / 15 / 18 / 30 a bunch      | 0                  | none (the slow path)                               |
| Market sale             | 15 / 18 / 22 / 37 a bunch      | 2 a bunch          | 24 bunches a day at market price, then stand price |
| Fishing trip (exists)   | 40 / 25 / 12 / 5 by grade      | 100 / 70 / 45 / 25 | one prize per finished trip                        |
| Marina Derby podium     | 120 / 60 / 30, 5 for finishing | 100 / 70 / 45, 25  | three windows a week, one entry each; 10-coin fee  |
| Pottery firing (exists) | 40 / 25 / 12 / 5 by grade      | 100 / 70 / 45 / 25 | one prize per pot                                  |
| Consigned pot sold      | 12 to 80 by target and score   | 40                 | 3 listed at once, 20 to 60 min each                |

For comparison a full-pay shift is about 60 to 80 coins for three minutes,
three times a day, then half. The cozy loops are meant to pay a little less
per minute of attention and a little more per day of patience.

## Persistence and online

- Everything lives in `SaveV1` (`src/game/save.ts`), versioned and validated
  on load: `farm.market`, `contests`, `pots`, `consigned`. Each validator
  takes `unknown`, drops bad rows, clamps timestamps to `now` (a future
  `listedAt` or `plantedAt` would otherwise stall or skip a sale) and returns
  defaults for a missing field, so older saves open unchanged.
- Payments are atomic with the state that proves them: the contest kg, the
  removed consignment, the day's sold count are written in the same
  `setSave` as the `earn`/`rewardXp`. A reload replays nothing.
- Interruptions: a derby trip abandoned mid-cast simply didn't finish; a pot
  mid-throw is lost as today (the wheel is not saved); a market sale is one
  click, no intermediate state.
- Failed writes and concurrent tabs follow the save layer's existing
  behavior (last writer wins, no `storage` event handling). These loops add no
  new keys and no new failure mode; a save-layer multi-tab issue is listed
  under child issues.
- Server: coins stay client-owned (VISION "Platform"; `docs/security.md`
  "Client-owned coins and purchases"). XP goes through the existing progress
  routes with the client paying itself first; the server bounds it by the
  daily cap. No new server routes, D1 tables or protocol messages are
  needed. When the server-authoritative economy (security.md A5) lands,
  `contests`, `consigned` and `farm.market` become validated records like
  `shifts`.

## Where it lives: rooms, venues and the checklist

No new `RoomId`. Every loop happens in an existing room: `farm`, `city` (the
farmers market), `market`, `marina`, `pottery`, `gallery`, `apartment`. So no
new `ROOMS`, `rooms.test.ts` key, `ROOM_HINTS` or `ROOM_SHOTS` entries are
required; `ROOM_HINTS` for `marina`, `market` and `gallery` get one more
clause each ("talk to the harbormaster", "sell your produce", "consign a
pot"). The farm's walk-in placement is #681's, the gallery's #671's; this
design touches neither and works through today's doors.

New props, all instanced or merged into the existing room groups: a produce
counter and grocer at Skyline Supply, a harbormaster and five anglers with
rods on the marina docks, three consignment plinths and a gallerist chair at
Gallery 44, up to eight pots on the apartment shelf. Budget: the marina adds
six NPC dolls during a window only (the yacht's crowd shows the marina can
carry dolls; measure it), the gallery three plinths and three pot meshes, the
market one counter; none adds a real light. `src/game/city/budget.test.ts` style low-tier checks run inside
each room after the change.

## UI and HUD

- Panels use the shared Panel, Sheet and Card kit
  (`docs/specs/2026-12-14-ui-redesign-design.md`): a sell sheet at the
  market (crop rows with count steppers, market price and the day's
  remaining premium), a derby board card, a result card, a consignment sheet
  with price cards. Every button is a `<button>` with a role-locator-friendly
  label.
- Toasts for sales and payouts use the existing prize desk card for grades
  and a plain toast for coins ("+37 coins").
- The phone's events list shows the next derby.

## Audio

Procedural first (`src/audio/`): the existing `coin` one-shot on every sale,
`splash` on casts; a short two-note derby horn at window open and a crowd
murmur swell on the result card (new synth in `instrumentSynths.ts`, tested
like `streakSound.ts`); a soft kiln ding when a pot sells (reuse the shop
bell if one exists). No sound files needed.

## Assets

| Need                                     | Source                                                                                       | License | Notes                                              |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------- |
| Farm chore clips (plant, water, harvest) | Quaternius Universal Animation Library 2, already downloaded (see `docs/asset-inventory.md`) | CC0     | Retarget to the doll; record in assets and credits |
| Fishing rods for the NPC field           | The rod the player already holds in `Fishing.tsx`                                            | n/a     | Reuse                                              |
| Produce crates and bunches               | Farmers market `PRODUCE_SIZE` models and the Meshy `mango-crate` at Skyline Supply           | n/a     | Reuse                                              |
| Plinths, price cards, trophy             | Built in code like the gallery's plinths and the `chalkboard` helper in `pottery/shop.ts`    | n/a     | No download                                        |

Nothing new to download except what the inventory already holds; no Meshy or
Tripo credits.

## Dev tools and test hooks

- URL flags: `?contest=marina-derby` (window open), `?market=1` (exists,
  farmers market open). Dev panel: "Derby now", "Ripen crops"
  (`fastForwardFarm`), "Sell consignments now" (`settle` with a far `now`).
  All behind `import.meta.env.DEV`.
- `data-*` attributes on the canvas or panels for Playwright: the farm's
  `data-plot-*` set exists; add `data-derby="open|closed|entered|done"`,
  `data-derby-place`, `data-consigned` (count), `data-market-sold` (today's
  count).
- Document every flag in `docs/dev-tools.md`.

## Test strategy

- Pure logic, test-first (`node --test`): `farm.test.ts` (new timers, market
  pricing, no-arbitrage invariant, daily cap rollover at the UTC day,
  validator with bad and future timestamps), `contests.test.ts` (window
  math across a week and DST, stable field per window id, placing and ties,
  prizes paid once, validator), `consign.test.ts` (price by target and
  score, sale time range and determinism, `settle` idempotence, slot cap,
  migration of `pottery` to `pots`), `dialogue/content.test.ts` picks up the
  new roles and situations automatically (ten-line rule), `save.test.ts`
  migrations.
- Playwright (`tests/client.spec.ts`, `recordTestMap(test)`): sell at Skyline
  Supply and at a weekend stall (`?market=1`); enter the derby, fish, see a
  place (`?contest=marina-derby`); fire a pot, consign it, collect after a
  dev fast-forward. Wait on `data-*`, never `waitForTimeout`.
- Screenshots (`scripts/screenshots.ts`): add `marina-derby`
  (`room=marina&contest=marina-derby`), `market-produce`
  (`room=market&cam=` at the produce counter), `gallery-consigned`
  (`room=gallery&consigned=demo`, a dev-only fixture flag that lists three
  demo pots), and reshoot `farm`, `clay-day`, `apartment`. Look at every one
  by day and by night.

## Risks and resolved questions

- **Rebalancing the farm slows an existing loop.** Resolved: the timers are
  constants; the Playwright farm test uses `fastForwardFarm` and does not
  depend on wall time. Players lose nothing (plots in the ground keep their
  `plantedAt`; a half-grown carrot just takes longer).
- **Derby windows on local time versus a weekly real-time table.** Club nights
  use `intoWeek` on epoch ms, which is UTC. Resolved: derbies use the same
  helper for consistency with the phone's schedule, with the three UTC hours
  above chosen for American evenings and weekends; the label shows the
  player's local time. Local-time windows would need a `Date` dependency in
  pure code and would let a clock change open a window twice.
- **Reload during a derby trip.** Resolved: only a finished trip scores; an
  entry is a right to fish during the window, not a single attempt. Fee paid
  once.
- **Consignment sale while offline for a week.** Resolved: `settle` pays every
  due piece on the next visit; no decay, no expiry.
- **A second tab.** Not resolved here; the save layer owns it (child issue).
- **Old `pottery` field.** Resolved: migrated to `pots` on load, test covers a
  save with and without it.
- **Dialogue volume:** about 170 new handwritten lines across four roles.
  Budget a slice for writing; they must read like people, not placeholders.
- **Online visibility of pots and the field:** NPC anglers are local props
  (each client renders its own, like pedestrians); nobody sees your
  consigned pieces yet. Both are listed as follow-ups rather than blocking the
  loop.

## Sequencing and slices

Each slice is one PR, small enough to review in one sitting, with its tests.
Model and effort follow the repo's routing rules (Sonnet default; Opus only
where the work is tricky).

1. **`feat(farm): cozy crop timers and market pricing`** — `farm.ts`
   timers, `sellProduce(where)`, `marketSell`, no-arbitrage test, `farm.market`
   ledger and validator, farm stand copy. Pure logic and the farm panel only.
   Sonnet, medium. Tests: `farm.test.ts`, existing farm Playwright test still
   green.
2. **`feat(market): sell produce at Skyline Supply and the farmers market`** —
   grocer NPC and counter in `market.ts`/`Market.tsx`, sell sheet, Sell button
   on crop stalls (`ParkPanel.tsx`), eat-a-bunch button on the farm, `grocer`
   dialogue role plus `produce-vendor` selling lines, `ROOM_HINTS` clause,
   `market-produce` shot. Sonnet, medium. Tests: dialogue content test,
   Playwright sell at both buyers, screenshots looked at.
3. **`feat(fishing): the Marina Derby rules`** — `contests.ts` (windows,
   field, placing, prizes), `save.contests` with validator, `?contest=` flag
   parsing, phone schedule row. Pure logic and save only. Sonnet, medium
   (Opus, medium if the DST and week math fights back). Tests:
   `contests.test.ts`, `save.test.ts`.
4. **`feat(marina): harbormaster, anglers and the derby board`** —
   `marina.ts` spots, NPC dolls with rods, `harbormaster` and `angler` roles,
   board and result cards, payout wiring in `marina/session.ts`, trophy
   record, dev toggle, `marina-derby` shot, `ROOM_HINTS` clause. Sonnet,
   medium. Tests: dialogue content test, Playwright derby run, low-tier
   budget check in the marina, screenshots looked at.
5. **`feat(pottery): a shelf of pots`** — `save.pots`, migration, `cleanPots`,
   replace-or-keep prompt at the wheel, apartment shelf for eight pots,
   potter's full-shelf lines. Sonnet, medium. Tests: `save.test.ts`
   migration, `pottery.test.ts`, Playwright fire two pots and see both at
   home, `apartment` shot.
6. **`feat(gallery): consign pots at Gallery 44`** — `consign.ts`, gallerist
   NPC and role, consignment plinths and cards, settle-on-visit payout and
   toast, `consigned=demo` fixture, `gallery-consigned` shot, dev
   fast-forward. Sonnet, medium. Tests: `consign.test.ts`, dialogue content
   test, Playwright consign and collect, screenshots looked at.
7. **`feat(farm): farm chore animations from the Universal Animation
Library`** — Blender retarget of the three UAL2 clips to the doll, `farm`
   clip pack, `choreClip`, play on plant/water/harvest, peer action string,
   `docs/assets.md` and `credits.ts`. Sonnet, high, with the
   `blender-animation` skill. Tests: `credits.test.ts`, `peerAction.test.ts`,
   `farm` and `walkStrip`-style shots looked at.
8. **`feat(audio): derby horn and sale chime`** — small synths and their
   tests; can ride along with 4 and 6 if the agent has room. Haiku or Sonnet,
   low.

Dependencies: 2 needs 1; 4 needs 3; 6 needs 5; 7 and 8 are independent of
the rest. Slices 1, 3, 5 and 7 can start in parallel in separate worktrees
(disjoint files: `farm.ts`, `contests.ts`, `pottery.ts`/`save.ts` pots, the
clip pipeline). Slice 5 and slice 3 both touch `save.ts`; merge one before
the other's final push.

## Recommended child issues (not filed; for the main session)

Labels per `AGENTS.md`: one `area:`, `model:`, `effort:`, `priority:`,
`size:`; `enhancement`; `defer: after launch` carried from #215; assign the
owner. "Blocked by" means a dependency link (`.../dependencies/blocked_by`),
not a label. All are 13+.

1. `feat(farm): cozy crop timers and market pricing` — `area: minigames`,
   `model: sonnet-5.5`, `effort: medium`, `priority: ★★`, `size: S`,
   `skill: tdd`.
2. `feat(market): sell produce at Skyline Supply and the farmers market` —
   `area: rooms`, `model: sonnet-5.5`, `effort: medium`, `priority: ★★`,
   `size: M`, `mcp: playwright`, `skill: r3f-best-practices`. Blocked by 1.
3. `feat(fishing): the Marina Derby rules` — `area: minigames`,
   `model: sonnet-5.5`, `effort: medium`, `priority: ★★`, `size: S`,
   `skill: tdd`.
4. `feat(marina): harbormaster, anglers and the derby board` —
   `area: rooms`, `model: sonnet-5.5`, `effort: medium`, `priority: ★★`,
   `size: M`, `mcp: playwright`, `skill: r3f-best-practices`. Blocked by 3.
5. `feat(pottery): a shelf of pots` — `area: minigames`, `model: sonnet-5.5`,
   `effort: medium`, `priority: ★★`, `size: S`, `skill: tdd`.
6. `feat(gallery): consign pots at Gallery 44` — `area: rooms`,
   `model: sonnet-5.5`, `effort: medium`, `priority: ★★`, `size: M`,
   `mcp: playwright`, `skill: tdd`. Blocked by 5.
7. `feat(farm): farm chore animations from the Universal Animation Library`
   — `area: art`, `model: sonnet-5.5`, `effort: high`, `priority: ★★`,
   `size: M`, `skill: blender-animation`, `skill: threejs-asset-pipeline`.
8. `feat(audio): derby horn and sale chime` — `area: audio`,
   `model: haiku`, `effort: low`, `priority: ★`, `size: XS`.
9. `feat(net): shared Marina Derby board for players in the same window` —
   `area: net`, `security`, `model: sonnet-5.5`, `effort: high`,
   `priority: ★`, `size: L`, a "Blocked by" link to the server-owned economy
   (security.md A5).
10. `feat(net): show a player's consigned pots to others in Gallery 44` —
    `area: net`, `model: sonnet-5.5`, `effort: medium`, `priority: ★`,
    `size: M`.
11. `fix(save): a second tab overwrites the first's save` — `bug`,
    `area: progression`, `model: sonnet-5.5`, `effort: medium`,
    `priority: ★★`, `size: M`. Only if no such issue exists
    (`gh issue list --search "second tab OR storage event"` first).
12. `feat(farm): a farmhand NPC with lines at Sunny Acres` — `area: rooms`,
    `model: sonnet-5.5`, `effort: low`, `priority: ★`, `size: S`.

## Related

- `docs/specs/2026-11-19-progression-design.md` (ladders, no dark patterns)
- `docs/specs/2026-11-20-short-shifts.md` and `2026-11-21-careers.md` (pay
  rates and the full-pay cap pattern)
- `docs/specs/2026-11-30-apartment-furniture.md` (the shelf and client-owned
  purchases)
- `docs/specs/2026-11-21-hunger-thirst.md` (eating produce)
- `docs/specs/2026-12-04-walk-in-interiors-design.md`, #681, #671 (the farm
  and gallery as walk-ins; out of scope here)
- `docs/security.md` (client-owned coins, server-owned XP and boards)
