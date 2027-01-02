# Cozy loops: farm to market, the Marina Derby, pottery to Gallery 44 (#215)

Status: partly implemented (slices 1, 2 and 9 are merged: save fields #938,
dialogue #939, audio #900; the pure `src/game/events/contests.ts` and
`src/game/economy/consign.ts` exist, but slices 3 to 8 (issues #878, #880,
and #883, #887, #889, #892) are open, the farm has no `marketSell`, and the marina and gallery
have no harbormaster, anglers or consignment plinths yet; #215 is open). File
paths below are as written on 2026-12-19; game files have since moved into
domain folders (see the notes in the table).

Design for [#215](https://github.com/dpologdvinity/daydaze/issues/215). The
owner delegated every design choice; no owner Q&A was possible, so each
decision below is the agent's call and is marked as such. Flag any you
disagree with in review. Revised once after code review (PR #872): the farm
animations had already shipped, the new XP awards had no server route, and
the pay rates were too high; see "Economy", "Persistence and online" and the
slices.

## Why

Daydaze is GTA meets IMVU (`docs/VISION.md`): a city to get into trouble in,
and glam rooms to dress up and hang out in. Both need a counterweight: quiet
things to do between a police chase and a club night, the way real city life
has a Saturday market and a pottery class. These are the cozy loops. Each is a
small routine you can run in ten minutes or spread over days, pays a little
into the wallet (`src/game/wallet.ts`, now `src/game/economy/wallet.ts`) like the short shifts
(`docs/specs/2026-11-20-short-shifts.md`), and leaves something behind to
show for it: a shelf of your own ceramics, a derby trophy, groceries in the
bag. The bar is "perfection and wonder": each loop must feel finished, warm
and alive (animated chores, NPCs who notice you), not a stat screen.

### What already exists (read before building)

Far more of this is built than the issue suggests. The work is closing the
loops, not opening them.

| Piece                   | Where                                                                                                                                                                                                                                                                           | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sunny Acres Farm        | `src/game/farm.ts` (now `src/game/venues/outdoors/farm.ts`), `src/client/rooms/Farm.tsx` (now `src/client/rooms/activities/Farm.tsx`), `src/client/rooms/farm/FarmPanel.tsx`, `farmSession.ts`                                                                                  | Six plots, four crops (carrot, tomato, corn, wheat) with seed and sell prices and 90 to 150 s growth timers; plant, water (growth starts only once watered), four model stages, harvest into `FarmSave.groceries`, sell at the farm stand (`sellProduce`), four animals to feed, a fishing pond. Saved in `save.farm`, validated by `cleanFarm`. A gated trip room (`farm` → `city`), not yet a walk-in (#681).                                                            |
| Farm chore animations   | `art/doll/blender/mocap_clips.py` (`farm-harvest`, `farm-plant`, `farm-water` from `ual2:`), `src/game/dance/mocap.ts` pack `ual`, `public/models/doll/anims-ual.glb`, `src/client/rooms/shared/game3d/workClip.ts`                                                             | Shipped. `farmSession.ts` calls `doWork` on plant, water and harvest; the doll plays the Quaternius CC0 clip for `WORK_SECONDS` (2.6 s). Recorded in `docs/assets.md`. Nothing left for this design.                                                                                                                                                                                                                                                                       |
| Farmers market          | `src/game/city/events/farmersMarket.ts`, `src/client/city/park/ParkPanel.tsx`                                                                                                                                                                                                   | Eight Uptown stalls open weekends 8:00 to 16:00 on the player's clock; four sell a crop into the farm groceries at `marketPrice` = `ceil(1.5 × sellPrice)`. Vendor lines: `dialogue/produce-vendor.ts`. Nothing sells produce here yet.                                                                                                                                                                                                                                    |
| Skyline Supply          | `src/game/market.ts` (now `src/game/venues/dining/market.ts`), room `market`                                                                                                                                                                                                    | The downtown grocery: aisles, produce bins (`PRODUCE`), checkouts, cashier and guard. Sells snack and water only.                                                                                                                                                                                                                                                                                                                                                          |
| Fishing                 | `src/game/fishing.ts` (now `src/game/minigames/fishing.ts`), `src/client/rooms/shared/Fishing.tsx`, `src/client/rooms/marina/session.ts`                                                                                                                                        | Five spots (marina, boardwalk, farm pond, forest lake, open water), five casts a trip, seeded bites and species, `strike` with a 0.8 s hook window, `tripKg`. A finished trip calls `award("fishing", kg)` (grades 30 / 15 / 6 kg → 40 / 25 / 12 / 5 coins, hustle XP through `POST /api/progress/score`). Playwright covers every spot.                                                                                                                                   |
| Starboard Marina        | `src/game/marina.ts` (now `src/game/venues/water/marina.ts`), room `marina`, `src/client/rooms/Marina.tsx` (now `src/client/rooms/water/Marina.tsx`)                                                                                                                            | Landing with the yacht-club bar and benches, T of docks, `FISH_SPOT` at the end of the long dock, yachts, the Starlight gangway, a jet-ski race. No fishing NPCs.                                                                                                                                                                                                                                                                                                          |
| Clay Day (pottery)      | `src/game/pottery.ts` (now `src/game/minigames/pottery.ts`), room `pottery`, `src/client/rooms/pottery/`                                                                                                                                                                        | Eight-band wheel, three targets (bowl, vase, mug), five glazes, `scorePot` (0 to 100) and `award("pottery", score)` (grades 95 / 80 / 60). Exactly one `FiredPot` is kept (`save.pottery`, `cleanPot`); it shows on the apartment's `PotteryShelf`. Dialogue roles `potter` and `pottery-regular` exist.                                                                                                                                                                   |
| Gallery 44              | `src/game/gallery.ts` (now `src/game/venues/outdoors/gallery.ts`), room `gallery`, `src/client/rooms/Gallery.tsx`, `src/game/painting.ts`                                                                                                                                       | White cube, curated art (`artworks.ts`), three plinths (two sculptures and the bust by the easel), a bench, the gallerist's `DESK` by the door, an easel where the player paints and hangs one piece on the open wall. Nothing is sold.                                                                                                                                                                                                                                    |
| Economy and progression | `wallet.ts` (now `economy/wallet.ts`; `earn`, `spend`, `MAX_COINS` 999,999), `progression/activities.ts` (`rewardXp`, `GAME_LADDERS`), `prizes.ts`, `shifts.ts`, `orders.ts`                                                                                                    | Coins are client-owned until trading or online boards exist (VISION; `docs/guides/security.md` "Known gaps"). XP is server-owned for accounts and only reaches them through the progress routes (`/progress/score`, `/visit`, `/city-event`, `/event-night`, `/shift`, `/lift`, `/title`); the next `PUT /api/save` replaces any XP the client made up. A shift is 8 tickets at `WAGE_PER_ORDER` 4 plus `CLEAN_BONUS` 10 and tips; three a UTC day at full pay, then half. |
| Scheduling              | `src/game/events.ts` (now `src/game/events/events.ts`; `CLUB_NIGHTS`, `schedule`, `nightOn`, `eventSituation`; the week helpers `intoWeek`, `DAY`, `WEEK` are module-private), `src/client/ui/EventCalendar.tsx` (now `src/client/ui/panels/EventCalendar.tsx`; `nightClock()`) | Weekly windows on the UTC week, `?night=<id>` to force one; `event-*` dialogue situations are chosen from `CLUB_NIGHTS` by `eventSituation`.                                                                                                                                                                                                                                                                                                                               |
| Cloud save              | `server/src/validation.ts` (`parseSave`, `MAX_SAVE_BYTES` 64 KiB), `server/src/validation.test.ts`                                                                                                                                                                              | `parseSave` rejects any upload `loadSave` would repair, and the test hard-lists every save key. Every new or renamed save key touches both.                                                                                                                                                                                                                                                                                                                                |

Two existing problems this design fixes on the way: crops ripen in two
minutes, so the farm is an arcade grind (six wheat plots pay about 27 coins a
minute, more than a shift), and the only buyer is the farm stand, so "farm to
market" is a sign with no road.

## Goals

- Three loops a player can learn in a minute and run on autopilot: plant and
  come back; fish the derby; throw a pot and consign it.
- Each loop ends in the wallet through `earn`, at rates under a job's, and
  leaves a keepsake.
- Every loop reuses what exists: the farm, the five fishing spots, the wheel,
  the gallery, the dialogue picker, the prize desk, the schedule helpers.
- Calm pacing: things grow while you are away, nothing rots, nothing nags.
- Alive: NPCs with handwritten lines at every step; the farm chores are
  already animated.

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
- **No new XP awards** (agent's call after review). The only XP routes are
  the server's (`docs/guides/security.md`), and an account's next save upload would
  erase any XP the client granted itself. These loops pay coins; the existing
  `award("fishing")` and `award("pottery")` prizes keep paying their graded XP
  through `/progress/score` as today. Graded server routes for produce, derby
  placings and gallery sales are a follow-up once the server-owned economy
  exists.
- **Not in scope:** online leaderboards or trading of produce and pots (both
  need a server-owned economy, see Online), new rooms or walk-in placements
  (#681 and #671 own those), selling paintings, pets on the farm, new crops
  beyond the four, pottery as wearable jewelry, more farm animations (the
  three chores are in; a carry walk is not needed).

## Loop 1: farm to market

**Agent's calls.**

### Growth

- Growth stays real time on timestamps (`plantedAt`, `wateredAt`), so a plot
  planted at night is ripe in the morning and `plotGrowth(plot, now)` already
  covers offline time with no catch-up code. The four stages, the watering
  rule and the `doWork` chore clips are unchanged.
- The timers become cozy: carrot 20 min, wheat 30 min, tomato 40 min, corn 60
  min (`CROPS[*].growthDurationMs`). A session plants, goes to town and comes
  back; a day off loses nothing. `fastForwardFarm` keeps tests and the dev
  panel quick.
- Prices and yields stay: seeds 4 / 5 / 6 / 10, stand sale 12 / 15 / 18 / 30,
  yields 2 to 4 / 3 to 5 / 2 to 3 / 1 to 3.

### Selling

- `sellProduce(farm, crop, count, where, now)` grows `where`:
  `"stand" | "market"`. The stand pays `sellPrice`; a market pays
  `marketSell(crop) = floor(1.25 × sellPrice)` (15 / 18 / 22 / 37). Buying at a
  stall stays `marketPrice = ceil(1.5 × sellPrice)`, so there is never a buy
  low, sell high loop. A unit test asserts `marketPrice > marketSell >
sellPrice` for every crop.
- Two market buyers: the produce counter at Skyline Supply (a grocer NPC at
  `market.ts` `PRODUCE`, open always) and any crop stall at the weekend
  farmers market (the existing vendors gain a Sell button next to Buy). Same
  rule, same ledger.
- **Shared daily produce allowance** (covers the stand and the markets): the
  first `PRODUCE_FULL_PAY_BUNCHES` (12) bunches sold in a UTC day
  (`challenges.dayOf`) pay full price (stand base, or the market premium);
  every bunch after that pays half the stand price, rounded down, wherever it
  is sold. Saved as `farm.produce = { day, sold }`, validated like `shifts`.
  The panel shows "Full price for 7 more today".
- Groceries also feed you: a bunch eaten from the pouch on the farm relieves
  hunger via `satisfyNeed(needs, "food")`
  (`docs/specs/2026-11-21-hunger-thirst.md`). One button, no new state.
- Coins only; no XP (see Non-goals).

### NPCs and lines

- New role `grocer` (Skyline Supply produce counter): `greeting-first`,
  `greeting-regular`, `tapped`, `idle`, plus two new situations
  `action-selling` (you just sold) and `action-nothing-to-sell` (your bag is
  empty), ten lines each, `when: { venue: "market" }`.
- `produce-vendor` gains `action-selling` lines (ten) for the stalls.
- Farm: the existing panel copy is enough; a farmhand NPC is #913.

## Loop 2: the Marina Derby (fishing contests)

**Agent's calls.**

### Schedule

- One contest, the Marina Derby, in `src/game/contests.ts` (pure; now `src/game/events/contests.ts`): a weekly
  window table like `CLUB_NIGHTS`, on the same real-time week helpers. Three
  windows a week so it stays an occasion (VISION: "variety beats
  frequency"). Like club nights the windows are on the UTC week, spread so
  every time zone gets one at a decent hour: Saturday 16:00 to 17:00 UTC (a
  late morning in the Americas), Sunday 22:00 to 23:00 UTC (an afternoon
  there), and Wednesday 02:00 to 03:00 UTC (a Tuesday evening there). The
  board shows them in the player's local time.
- `events.ts` exports its week helpers (`intoWeek`, `DAY`, `WEEK`) so
  `contests.ts` shares them instead of copying them. The clock is the
  calendar's `nightClock()` (which already honors `?night=` and the dev
  panel's hour), so the derby and the club nights agree; `?contest=marina-derby`
  forces the window open the same way, for Playwright and screenshots, and
  the dev panel gets a "Derby now" toggle.
- `contestOn(id, ms)`, `contestSchedule(ms)` (rows like `ScheduleRow`),
  `contestWindowId(id, ms)` (a stable key per occurrence, for example
  `marina-derby:2026-12-19T16Z`). UTC has no daylight saving; the tests cover
  the week wrap (Sunday into Monday), a year end, and a window that straddles
  midnight UTC.
- The phone's events list shows the next derby alongside club nights:
  `EventCalendar.tsx` today builds its rows only from `schedule()`, so the
  derby slice maps each `contestSchedule(nightClock())` row into the
  calendar's display-row shape (`{ key, label, where: "at Starboard Marina",
on, quick: false, wait }`, with `wait` the time left while a window is on
  and the time until it opens otherwise, as `nights` does from `r.leftMs` and
  `r.inMs`) and merges those with `quick` and `nights` before the
  soonest-first sort. A test renders the calendar and finds a derby row with
  its place and countdown. The harbormaster says the time too.

### Entry and play

- A harbormaster NPC stands on the landing by the long dock
  (`marina.ts` gains `HARBORMASTER: Vec2`). Tapping her outside a window
  gives the next time; inside one, an Enter button. Entry costs
  `DERBY_FEE` (10 coins) through `spend`; it is the only new coin sink in
  these loops (the farm's seed prices, 4 to 10 a plot, are the existing one)
  and keeps "enter" a decision. The fee is not refunded if the window passes
  unfished (she says so on the button: "10 coins, fish before 11:00"), and
  Enter is disabled in the last `DERBY_LAST_CALL` (3) minutes of a window so
  nobody buys a ticket they cannot use.
- Entering records `save.contests.windows[windowId] = { entered: true, kg: null }`.
  Entry is idempotent per window: `enter(save, windowId)` returns the save
  unchanged (and charges nothing) when a record for that window already
  exists, whatever its `kg`, and the panel hides Enter once you are in, so a
  second tap can never reset a score or buy a second attempt. The player
  then fishes the marina spot as usual (`Fishing.tsx`, unchanged):
  the first trip finished inside the window becomes the score (`tripKg`). A
  trip that starts inside the window and ends after it still counts if it
  ends within `DERBY_GRACE` (3) minutes of the close (a five-cast trip takes
  one to two minutes); after that it is an ordinary trip. A trip abandoned or
  interrupted by a reload does not count; you cast again while the window is
  open. The normal trip prize still pays, since it is the same fishing; the
  derby adds a podium on top.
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
  anywhere, so a win pays 125 and a finish 5. Paid once through `earn` when
  the trip ends, in the same save write as `save.contests.windows[windowId].kg`; a
  reload can't pay twice because the kg is already set. Like every minigame
  prize, the payout goes through `earn` and stops at `MAX_COINS`; a wallet
  within 125 coins of 999,999 is the designed ceiling, not a bug. No derby XP
  (the trip's own `award("fishing")` still pays its graded XP).
- `save.contests = { windows: Record<windowId, { entered, kg }>, trophy }`.
  `windows` keeps only the last `CONTEST_HISTORY` (8) windows (pruned on
  write, newest kept) so the save stays small. `trophy: boolean` is latched
  to `true` in the same write that records a place-1 `kg`, before the prune
  runs, so a win can never be pruned away; `hasDerbyTrophy(contests)` is
  simply `contests.trophy`. A first place puts the derby trophy on the
  apartment shelf next to the pots (`records` is Vinyl Vault's, not for
  this).
- The board: a panel listing the field and you, live during the window, then
  a result card ("3rd of 6, 9.4 kg, +30 coins") in the house card style
  (`docs/specs/2026-12-14-ui-redesign-design.md`).

### Lines

- New role `harbormaster`, venue `marina`: `greeting-first`,
  `greeting-regular`, `tapped`, `idle`, `event-marina-derby` (window open),
  and three new situations `contest-won`, `contest-placed`, `contest-lost`,
  ten lines each. `{item}` carries the next derby time in off-hours lines
  ("Next derby's {item}. Bring a big cooler.").
- `event-marina-derby` is not a club night, so `eventSituation` (which reads
  `CLUB_NIGHTS`) does not pick it; the marina panel asks `pickLine` for
  `contestOn(...) ? "event-marina-derby" : "tapped"` directly.
- New role `angler` (the field): `idle` and `tapped`, ten each, dock talk
  only. Both roles join `ROLE_IDS` and `index.ts` (see the dialogue slice).

### Online

- Coins stay client-owned and the derby board is local: you against the NPC
  field. Other players in the marina see the anglers and your fishing as they
  do now. A shared board (friends in the same window) needs the
  server-owned progress record (`docs/guides/security.md` "Fair progress and
  boards"); that is #904 and not built here.

## Loop 3: pottery to Gallery 44

**Agent's calls.**

### The shelf

- `save.pottery: FiredPot | null` becomes `save.pots: FiredPot[]`, at most
  `SHELF_CAP` (8), newest last. `loadSave` reads `pots` when present and
  otherwise wraps the old `pottery` as `[pot]`. `cleanPots` validates each pot
  with `cleanPot` and truncates. The apartment `PotteryShelf` shows every pot
  (instanced `PotMesh` profiles; eight pots are well under budget).
- Firing a pot when the shelf is full asks which one to replace, or to take it
  to the gallery. Nothing is ever destroyed without a tap.

### Consignment

- `src/game/consign.ts` (pure; now `src/game/economy/consign.ts`): `save.consigned = { pieces: Consignment[],
day, collected }`, a plain object (an array with extra properties would lose
  them in `JSON.stringify`), where `Consignment = { pot, listedAt, price }`
  and `pieces` holds at most `CONSIGN_SLOTS` (3). Nothing derived is stored:
  the sale time and whether a piece has sold are computed from `listedAt`
  (below), so the save never carries a future timestamp. Consigning moves the pot out of `pots` into `consigned`, so a player holds
  at most 8 + 3 pots; the shelf frees a slot the moment a piece goes to the
  gallery.
- Price: `askingPrice(pot) = base[target] + round(score × scale[target])`,
  base 10 / 15 / 20 and scale 0.3 / 0.45 / 0.6 for mug / bowl / vase, so a
  perfect vase lists at 80 coins and a wobbly mug at 12. A glaze is a look, not
  a price (no "best glaze" grind).
- Selling is on the wall clock: `sellsAt(piece) = listedAt + 30 min +
rand(listedAt) × 60 min`, a pure function of `listedAt`, so a piece sells
  between 30 and 90 minutes after listing, online or offline, and a reload
  cannot change when. `isSold(piece, now)` is `now >= sellsAt(piece)`. A
  `listedAt` in the future (a clock set back) is kept in the save exactly as
  written, never rewritten: for sale purposes `sellsAt` and `isSold` read it
  as `min(listedAt, now)`, so the pot is not sold early (see "Timestamps").
- **One payout model: collect at the desk.** Coins are paid only when the
  player taps the gallerist (`collect(save, now)`): each sold piece leaves
  `pieces` and its coins go through `earn` in the same save write, with a
  toast ("Your Sea glass vase sold for 64 coins") and the gallerist's
  `action-sold` line. Until then the plinth shows the piece with a SOLD card,
  and the apartment shelf's card says "2 pieces sold at Gallery 44", so the
  gallery stays a place you go back to. Nothing is paid on room or apartment
  load, and a reload before collecting changes nothing, since sold is derived.
  `collect` walks the sold pieces oldest first and, for each, works out the
  actual payout first: the listed price while `consigned.collected` is under
  `CONSIGN_FULL_PAY_SALES`, half of it (rounded down) after, counting the
  pieces already paid in this same call, so the sixth piece pays in full and
  the seventh at half. It pays that piece only if `coins + payout <=
MAX_COINS`; a piece whose payout does not fit stays sold and uncollected on
  its plinth, counts nothing against the allowance, and the walk goes on to
  the next piece (a smaller half-price payout may still fit). So no earned
  coins are dropped at the cap and a half-price piece is never held back by
  the full price. Test: a wallet 40 coins under the cap with an 80-coin piece
  (full-price slot) and a second 80-coin piece (half-price slot) pays the
  second and leaves the first.
- **Daily allowance:** the first `CONSIGN_FULL_PAY_SALES` (6) pieces collected
  in a UTC day pay their listed price; later ones pay half, rounded down
  (`consigned.day` and `consigned.collected`, validated like `shifts`). The
  slots and the 30-minute floor already bound the hour; the allowance bounds
  the day.
- A gallerist NPC sits at the `DESK`; the consigned pieces stand on a new
  three-slot plinth row along the west wall (`gallery.ts` `CONSIGN_PLINTHS`
  at about x −7.6, z −3.5 / −1 / 1.5, clear of the sculpture plinth at
  [−5, −1.5] and of the easel; a test checks them against `BLOCKERS` and the
  floor), each with a price card until it sells and a SOLD card until the
  player collects. The three existing plinths keep their sculptures and bust.
- Online: other players in Gallery 44 see your pieces only if the room's
  shared state carries them, which it does not today; that is #906.

### Lines

- New role `gallerist`, venue `gallery`: `greeting-first`,
  `greeting-regular`, `tapped`, `idle`, `action-selling` (listing a piece),
  `action-sold` (collecting) and `action-nothing-to-sell` (no pots), ten
  each. The potter (`potter.ts`) gains ten `action-nothing-to-sell` lines
  nudging you to the gallery when the shelf is full.

## Economy at a glance

Reference: a shift is 8 tickets about 10 s apart, so roughly two minutes, and
pays 8 × 4 + 10 = 42 coins plus tips at full pay: about 1,200 coins an hour
for the first three shifts of a day, then about 600 an hour at half pay, with
no cap after that. The cozy loops are meant to pay less than a half-pay shift
per hour of attention and a little more per day of patience. Figures below
assume the worst case: a player who stands there and sells every bunch at a
market the moment it ripens, seeds deducted, averages for yields.

| Source                    | Coins                                           | Soft cap                                                      | Worst-case coins an hour                                             |
| ------------------------- | ----------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------- |
| Produce (stand or market) | 12 / 15 / 18 / 30 a bunch, +25% at a market     | 12 bunches a day at full price, then half the stand price     | carrot ~360, wheat ~410, tomato ~300, corn ~380 (one visit: ~300)    |
| Fishing trip (exists)     | 40 / 25 / 12 / 5 by grade                       | one prize per finished trip                                   | unchanged                                                            |
| Marina Derby podium       | 120 / 60 / 30 plus 5 for finishing; 10-coin fee | three windows a week, one entry each                          | at most 375 gross a week (345 after fees)                            |
| Pottery firing (exists)   | 40 / 25 / 12 / 5 by grade                       | one prize per pot                                             | unchanged                                                            |
| Consigned pot collected   | 12 to 80 by target and score                    | 3 listed at once, 30 to 90 min each; 6 full-price sales a day | ~480 if every piece is a perfect vase sold in 30 min; typically ~150 |

Worked example for wheat: six plots × 4 bunches every 30 minutes is 48
bunches an hour; 12 × 18 at the market plus 36 × 7 after the allowance, less
60 coins of seed, is about 410 coins an hour, under a half-pay shift. One
realistic visit (one harvest, 24 bunches) is about 300 coins.

Clock tampering (setting the device clock forward) ripens crops, sells pots
and opens derby windows early. That only moves client-owned coins, which
`docs/guides/security.md` accepts ("Client-owned coins and purchases"); because
these loops grant no XP, nothing server-owned is exposed.

## Persistence and online

- Everything lives in `SaveV1` (`src/game/save.ts`), versioned and validated
  on load: `farm.produce`, `contests`, `pots`, `consigned`. Each validator
  takes `unknown`, drops bad rows and returns defaults for a missing field,
  so older saves open unchanged.
- **Timestamps are stored as written and interpreted at read time.** The
  validators check that `plantedAt`, `wateredAt` and `listedAt` are finite
  non-negative integers and nothing else; they never clamp to `now`, because
  `parseSave` (below) compares the upload with its own `loadSave` and a
  clamp would make a save with a few seconds of clock skew fail validation.
  The rules do the clamping instead, on every read and never written back:
  `plotGrowth`, `sellsAt` and `isSold` read a timestamp later than `now` as
  `now`, so a clock set back never makes a crop or a sale due early. No
  deadline is ever stored: `sellsAt` is derived.
  **Rollback handling.** Reading a future timestamp as `now` means a crop or
  a listing made while the clock was ahead starts its timer from the moment
  the clock is corrected, not from when the player did it: a rollback of N
  minutes costs the player at most N minutes of waiting once. That is the
  designed behavior (nothing is lost, nothing is early, and there is no
  persisted rollback state to corrupt). To bound it, a timestamp more than
  `MAX_FUTURE_SKEW` (24 hours) ahead of the load time is not valid and the
  validator drops that row like any other bad row, so a clock set a year
  ahead cannot park a crop for a year. Tests: a just-listed pot reloaded
  with the clock 10 minutes behind is not sold and sells on its normal
  schedule once the clock catches up; a 6-hour rollback delays a crop by
  about 6 hours and no more; a row stamped 25 hours ahead is dropped;
  `parseSave` accepts a save whose `listedAt` is one minute ahead of the
  server.
- **Save budget:** eight pots at about 330 bytes each, three consignments at
  about 380, eight contest windows at about 80 and the two ledgers add under
  4 KiB to a save, against `MAX_SAVE_BYTES` of 64 KiB. A test serializes a
  full cozy save and asserts the new fields stay under 6 KiB.
- **Cloud save and deploy.** `server/src/validation.ts` `parseSave` rejects
  any upload whose canonical form differs from `loadSave`'s, and
  `validation.test.ts` hard-lists the save keys, so every key change here is
  a server change too. Decision (agent's call, revised after review):
  - **Rejecting an old client's upload loses its progress.** An earlier draft
    kept `parseSave` strict and let the old client's upload fail. But
    `useCloudSave` (`src/client/net/cloudSave.ts`) replaces the local save
    with the fetched cloud save on the next load, so everything the old
    client earned after its first rejected upload would vanish on reload (a
    brand-new account whose first upload is rejected would reload to the
    defaults). That is silent data loss, so the server fills the gap
    instead.
  - **Fill absent keys from the stored row, before the canonical check.** In
    the save PUT handler, when the upload lacks `pots`, `consigned`,
    `contests` or `farm.market`, the server copies those keys from the
    stored row (or leaves them to default when no row exists), then runs
    `parseSave`. There is no conflict to resolve: any key the upload has is
    the client's own and wins exactly as today; only keys the old client
    cannot know about come from the stored save. The one overlap is
    `pottery`: when the stored row has `pots`, the upload's `pottery` is
    ignored (a pot fired on an old client in that window is not carried over;
    the stored pots stay), and the response's save comes back down on the
    next load so the old client's other progress is kept. A first upload with
    no stored row simply wraps `pottery` as usual. Tests in
    `validation.test.ts`: an old-shape upload over a stored row with pots,
    consignments and contests keeps those and takes the upload's own keys
    (coins, farm, pottery rules above); an old-shape upload with no stored row is accepted with
    defaults; an upload that has the new keys is unchanged by the fill.
  - For one release `loadSave` reads `pots` when present, else wraps
    `pottery`, and emits both (`pottery` mirrors the newest pot), so the
    canonical form is stable and a previous-release client still sees its one
    pot. Round-trip tests: a previous-release save loads with its pot in
    `pots`; a new save read by the previous release's known keys keeps the
    newest pot (the other pots live only in `pots`, the same exposure every
    new save field has had); `validation.test.ts` lists the new keys.
    `pottery` is dropped in a later release once the deploy has settled (a
    follow-up issue when that time comes).
  - The save-keys slice below does all of this in one PR, so the logic slices
    never touch `save.ts` or the server.
- Payments are atomic with the state that proves them: the contest kg, the
  collected consignment, the day's sold count are written in the same
  `setSave` as the `earn`. A reload replays nothing.
- Interruptions: a derby trip abandoned mid-cast simply didn't finish; a pot
  mid-throw is lost as today (the wheel is not saved); a market sale is one
  click, no intermediate state.
- Failed writes and concurrent tabs follow the save layer's existing
  behavior (last writer wins, no `storage` event handling). These loops add no
  new keys outside the save and no new failure mode; the second-tab overwrite
  is #909.
- Server: coins stay client-owned (VISION "Platform"; `docs/guides/security.md`
  "Client-owned coins and purchases"). No new progress routes, D1 tables or
  protocol messages; the only server change is the save validator above. When
  the server-authoritative economy (`docs/guides/security.md` A5) lands, `contests`,
  `consigned` and `farm.produce` become validated records like `shifts`, and
  graded routes can pay XP for them.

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
rods on the marina docks, three consignment plinths at Gallery 44, up to
eight pots on the apartment shelf. Budget: the marina adds six NPC dolls
during a window only (the yacht's crowd shows the marina can carry dolls;
measure it), the gallery three plinths and three pot meshes, the market one
counter; none adds a real light. `src/game/city/budget.test.ts` style
low-tier checks run inside each room after the change.

## UI and HUD

- Panels use the shared Panel, Sheet and Card kit
  (`docs/specs/2026-12-14-ui-redesign-design.md`): a sell sheet at the
  market (crop rows with count steppers, price and the day's remaining
  full-price bunches), a derby board card, a result card, a consignment
  sheet with price and SOLD cards and a Collect button. Every button is a
  `<button>` with a role-locator-friendly label.
- Toasts for sales and payouts use the existing prize desk card for grades
  and a plain toast for coins ("+37 coins").
- The phone's events list shows the next derby.

## Audio

Procedural first (`src/audio/`): the existing `coin` one-shot on every sale,
`splash` on casts; a short two-note derby horn at window open and a crowd
murmur swell on the result card (new synth in `instrumentSynths.ts`, tested
like `streakSound.ts`); a soft bell when the gallerist pays out. No sound
files needed (#900).

## Assets

| Need                           | Source                                                                                    | License | Notes       |
| ------------------------------ | ----------------------------------------------------------------------------------------- | ------- | ----------- |
| Farm chore clips               | Shipped: the `ual` pack (Quaternius UAL 1 and 2), recorded in `docs/assets.md`            | CC0     | Nothing new |
| Fishing rods for the NPC field | The rod the player already holds in `Fishing.tsx`                                         | n/a     | Reuse       |
| Produce crates and bunches     | Farmers market `PRODUCE_SIZE` models and the Meshy `mango-crate` at Skyline Supply        | n/a     | Reuse       |
| Plinths, price cards, trophy   | Built in code like the gallery's plinths and the `chalkboard` helper in `pottery/shop.ts` | n/a     | No download |

Nothing to download; no Meshy or Tripo credits.

## Dev tools and test hooks

- URL flags: `?contest=marina-derby` (window open), `?market=1` (exists,
  farmers market open). Dev panel: "Derby now", "Ripen crops"
  (`fastForwardFarm`), "Sell consignments now" (a dev-only clock offset so `isSold` reads true).
  All behind `import.meta.env.DEV`.
- `data-*` attributes on the canvas or panels for Playwright: the farm's
  `data-plot-*` set exists; add `data-derby="open|closed|entered|done"`,
  `data-derby-place`, `data-consigned` (count), `data-consigned-sold`
  (count), `data-produce-sold` (today's count).
- Document every flag in `docs/guides/dev-tools.md`.

## Test strategy

- Pure logic, test-first (`node --test`): `farm.test.ts` (new timers,
  market pricing, no-arbitrage invariant, shared allowance and its UTC-day
  rollover, validator with bad and future timestamps), `contests.test.ts`
  (window math across the week wrap and a year end, stable field per window
  id, placing and ties, grace at the close, entry idempotent, prizes paid
  once, pruning to eight windows with the trophy latched first, validator),
  `consign.test.ts` (price by target and score, sale time range and
  determinism from `listedAt`, a future `listedAt` reads as now, `collect`
  pays once, oldest first, respects the daily allowance and stops at
  `MAX_COINS`, slot cap, plinths clear of `BLOCKERS`), `save.test.ts`
  (round trip of `pottery` and `pots` both ways, ledger survives
  serialization, size budget), `server/src/validation.test.ts` (new keys;
  an upload missing them is filled from the stored row; a slightly future
  `listedAt` passes; a row 25 hours ahead is dropped), `dialogue/content.test.ts` picks up the
  new roles and situations automatically (ten-line rule).
- Playwright (`tests/client.spec.ts`, now the `e2e/*.spec.ts` files, each calling `recordTestMap(test)`): sell at Skyline
  Supply and at a weekend stall (`?market=1`); enter the derby, fish, see a
  place (`?contest=marina-derby`); fire a pot, consign it, fast-forward,
  collect at the desk. Wait on `data-*`, never `waitForTimeout`.
- Screenshots (`scripts/shots/screenshots.ts`): add `marina-derby`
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
  helper (exported) for consistency with the phone's schedule, with the three
  UTC hours above chosen for American evenings and weekends; the label shows
  the player's local time. Local-time windows would need a `Date` dependency
  in pure code and would let a clock change open a window twice.
- **Reload during a derby trip.** Resolved: only a finished trip scores; an
  entry is a right to fish during the window, not a single attempt. Fee paid
  once, not refunded, and not sold in the last three minutes.
- **Consignment sale while offline for a week.** Resolved: every due piece
  reads as sold; `collect` pays on the next visit; no decay, no expiry.
- **A second tab.** #909 (save layer).
- **Old `pottery` field and old clients.** Resolved: both keys emitted for a
  release; the server fills the keys an old client's upload lacks from the
  stored row, so neither side loses progress; round-trip tests both ways.
- **Dialogue volume:** about 250 new handwritten lines (grocer 60,
  produce-vendor 10, harbormaster 80, angler 20, gallerist 70, potter 10).
  One slice writes them all, before the scenes; they must read like people,
  not placeholders. No owner read-through is required (owner call,
  2026-12-19); the normal review applies.
- **Shared files.** `src/game/dialogue/types.ts` and `index.ts` are touched
  by every role, and `save.ts` plus the server validator by every new field.
  Resolved: two prerequisite slices own those files; the loop slices then
  touch disjoint files.
- **Online visibility of pots and the field:** NPC anglers are local props
  (each client renders its own, like pedestrians); nobody sees your
  consigned pieces yet (#906). Neither blocks the loop.

## Sequencing and slices

Each slice is one PR, small enough to review in one sitting, with its tests.
Model and effort follow the repo's routing rules (Sonnet default). The two
prerequisite slices land first so the rest never collide.

1. **`feat(save): cozy-loop save fields, migration and server validation`**
   — `save.pots` (reads `pottery` or `pots`, emits both), `save.consigned`
   as `{ pieces, day, collected }`, `save.contests` as `{ windows, trophy }`
   with pruning, `farm.produce`; `cleanPots`, `cleanConsigned`,
   `cleanContests`, the `cleanFarm` extension (finite non-negative
   timestamps, no clamping, `MAX_FUTURE_SKEW` drop); the save PUT handler's
   fill of absent keys from the stored row; `validation.test.ts` listing the
   new keys, with the old-client upload kept and filled; the
   round-trip and size-budget tests. Types only beyond the validators: no
   rules yet. Sonnet, medium. Tests: `save.test.ts`,
   `server/src/validation.test.ts`, `farm.test.ts` validator cases.
2. **`feat(dialogue): cozy-loop roles, situations and line banks`** —
   `ROLE_IDS` gains `grocer`, `harbormaster`, `angler`, `gallerist`;
   `SITUATION_IDS` gains `action-selling`, `action-sold`,
   `action-nothing-to-sell`, `contest-won`, `contest-placed`, `contest-lost`,
   `event-marina-derby`; four new banks plus the `produce-vendor` and
   `potter` additions (about 250 lines), registered in `index.ts`. Pure data.
   The lines are written one at a time in the role's voice, as in every other
   dialogue PR; no model call, template or bulk generation produces them at
   build time or run time, and the tooling only registers, counts and picks
   them. Sonnet,
   medium. Tests: `dialogue/content.test.ts` (ten-line rule, every situation
   reachable), `pick.test.ts` if a placeholder is new.
3. **`feat(farm): cozy crop timers and produce pricing`** (#878) — timers,
   `sellProduce(where)`, `marketSell`, the no-arbitrage test, the shared
   allowance rules on `farm.produce`, farm stand copy, eat-a-bunch button.
   Pure logic and the farm panel. Needs 1. Sonnet, medium. Tests:
   `farm.test.ts`, existing farm Playwright test still green.
4. **`feat(market): sell produce at Skyline Supply and the farmers market`**
   (#880) — grocer NPC and counter in `market.ts`/`Market.tsx`, sell sheet,
   Sell button on crop stalls (`ParkPanel.tsx`), `ROOM_HINTS` clause,
   `market-produce` shot. Needs 2 and 3. Sonnet, medium. Tests: Playwright
   sell at both buyers, screenshots looked at.
5. **`feat(fishing): the Marina Derby rules`** (#883) — export the week
   helpers from `events.ts`; `contests.ts` (windows, field, placing, grace,
   prizes, trophy), `?contest=` parsing beside `?night=`, idempotent `enter`, the derby rows merged into `EventCalendar.tsx`.
   Pure logic plus the flag. Needs 1. Sonnet, medium. Tests:
   `contests.test.ts`, `events.test.ts` unchanged.
6. **`feat(marina): harbormaster, anglers and the derby board`** (#887) —
   `marina.ts` spots, NPC dolls with rods, board and result cards, entry and
   payout wiring in `marina/session.ts`, trophy on the apartment shelf, dev
   toggle, `marina-derby` shot, `ROOM_HINTS` clause. Needs 2 and 5. Sonnet,
   medium. Tests: Playwright derby run, low-tier budget check in the marina,
   screenshots looked at.
7. **`feat(pottery): a shelf of pots`** (#889) — replace-or-keep prompt at
   the wheel, apartment shelf for eight pots, full-shelf nudge. Needs 1 and 2. Sonnet, medium. Tests: `pottery.test.ts`, Playwright fire two pots and
   see both at home, `apartment` shot.
8. **`feat(gallery): consign pots at Gallery 44`** (#892) — `consign.ts`
   (price, `sellsAt`, `isSold`, `collect`, allowance), gallerist NPC, `CONSIGN_PLINTHS`
   and cards, Collect at the desk, `consigned=demo` fixture,
   `gallery-consigned` shot, dev fast-forward. Needs 2 and 7. Sonnet, medium.
   Tests: `consign.test.ts`, Playwright consign, fast-forward and collect,
   screenshots looked at.
9. **`feat(audio): derby horn and sale chime`** (#900) — small synths and
   their tests; can ride along with 6 and 8 if the agent has room. Haiku,
   low.

Dependencies: 1 and 2 first (independent of each other); then 3, 5 and 7 in
parallel (disjoint: `farm.ts`, `contests.ts` and `events.ts`, `pottery/`);
then 4, 6 and 8 in parallel (disjoint rooms). 9 is independent. Nothing
left for the farm animations: they shipped before this spec (#896 closed).

## Child issues

Filed from the first draft and updated after review; "Blocked by" is a
dependency link (`.../dependencies/blocked_by`), not a label. All are 13+ and
carry `defer: after launch` from #215.

| Issue | Slice | Title                                                                    | Notes                                                        |
| ----- | ----- | ------------------------------------------------------------------------ | ------------------------------------------------------------ |
| #938  | 1     | `feat(save): cozy-loop save fields, migration and server validation`     | New after review; blocks #878, #883, #889                    |
| #939  | 2     | `feat(dialogue): cozy-loop roles, situations and line banks`             | New after review; blocks #880, #887, #889, #892              |
| #878  | 3     | `feat(farm): cozy crop timers and produce pricing`                       | Timers 20 / 30 / 40 / 60 min, shared allowance, no XP        |
| #880  | 4     | `feat(market): sell produce at Skyline Supply and the farmers market`    | Lines come from slice 2                                      |
| #883  | 5     | `feat(fishing): the Marina Derby rules`                                  | Export week helpers, `nightClock()`, grace, last call, no XP |
| #887  | 6     | `feat(marina): harbormaster, anglers and the derby board`                | Lines come from slice 2                                      |
| #889  | 7     | `feat(pottery): a shelf of pots`                                         | Save fields come from slice 1                                |
| #892  | 8     | `feat(gallery): consign pots at Gallery 44`                              | Collect at the desk, 30 to 90 min, 6 full-price sales a day  |
| #896  | —     | `feat(farm): farm chore animations from the Universal Animation Library` | Closed as not planned: already shipped                       |
| #900  | 9     | `feat(audio): derby horn and sale chime`                                 |                                                              |
| #904  | —     | `feat(net): shared Marina Derby board for players in the same window`    | Blocked by the server-owned economy                          |
| #906  | —     | `feat(net): show a player's consigned pots to others in Gallery 44`      |                                                              |
| #909  | —     | `fix(save): a second tab overwrites the first's save`                    | Save layer                                                   |
| #913  | —     | `feat(farm): a farmhand NPC with lines at Sunny Acres`                   | Optional                                                     |

## Related

- `docs/specs/2026-11-19-progression-design.md` (ladders, no dark patterns)
- `docs/specs/2026-11-20-short-shifts.md` and `2026-11-21-careers.md` (pay
  rates and the full-pay cap pattern)
- `docs/specs/2026-11-30-apartment-furniture.md` (the shelf and client-owned
  purchases)
- `docs/specs/2026-11-21-hunger-thirst.md` (eating produce)
- `docs/specs/2026-12-04-walk-in-interiors-design.md`, #681, #671 (the farm
  and gallery as walk-ins; out of scope here)
- `docs/guides/security.md` (client-owned coins, server-owned XP and boards, the
  save validator)
