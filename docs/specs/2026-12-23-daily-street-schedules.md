# Daily street schedules

Status: implemented (PR #1385 / lives in `src/game/city/crowd/schedules.ts`)

This design covers [issue #224](https://github.com/dpologdvinity/daydaze/issues/224).
The city should tell a different story on a morning commute, an evening out,
and a walk at 4 a.m. Players can explore venues at any hour, with daytime
shop services following advertised opening hours.

## Audit

Paths below are as of the audit; the files now live under `src/game/city/` (`crowd/pedestrians.ts`, `crowd/chatGroups.ts`, `traffic/transit.ts`, `street/vendors.ts`, `events/farmersMarket.ts`).

- `pedestrians.ts` already has stable, deterministic walkers and a nighttime
  taper sharpened at 4 a.m. by `weather.ts` (#217). Walkers currently pace their
  sidewalk strips regardless of the kind of person or time of day.
- `chatGroups.ts` also thins its groups after dark, but lacks the 4 a.m. trough.
- `transit.ts` already stages one boarding and one alighting bus rider at each
  stop. The bus and elevated line provide working player transportation.
- `vendors.ts` and `StreetFood.tsx` run carts and the ice-cream truck at all
  hours. The purchase path rechecks position, so it has an existing place to
  recheck opening hours before spending coins.
- `farmersMarket.ts` already schedules the weekend market. The night market
  has permanent stalls, shoppers, vendors and cooking steam.
- Several retail and cafe interiors have printed hours. Shop panels and room
  service interactions currently ignore those hours.

## Approaches

The owner chose scheduled street life and counter services with venues open
for exploration. This preserves access for players whose real-life schedules
limit their playtime while introducing believable variation in street activity.
Physical shop closures would also need door and portal access controls and a
safe exit for everyone inside. A street-only schedule would leave daytime
shop services active overnight.

Implement the schedule as pure clock-driven game rules, using existing
pedestrian identities, transit loops, models and interaction panels. A full
persistent simulation of individual NPC homes, jobs and trips would require
new routing, synchronization and state. The scheduled approach gives the city
recognizable daily activity and fits its existing rendering and networking model.

## Clock and street crowd

Use the city's existing New York clock and `?time=HH:MM`/dev hour overrides.
Define deterministic pedestrian cohorts from stable seeds and existing routes.
Commuters are most visible around 7–10 a.m. and 4–7 p.m. Daytime strollers,
dog walkers, joggers and cyclists dominate the promenade and park during the
day. Social and nightlife walkers stay out later around nightlife streets.
Around 4 a.m. only a small subset of late walkers and round-the-clock people
remain. Stagger starts and ends across cohorts, using the existing night
seed for the taper. Maintain the full daytime promenade roster at noon. Some commuters carry an
existing rigged briefcase (1001 far triangles, two primitives), only when the
walker fits the existing doll budget. Preserve the
existing maximum population. Use the same eligibility check for near dolls,
far figures and street-hit simulation. Apply the quiet trough to chat groups.

Make rush hours visible at bus stops by scheduling riders on the existing
boarding and alighting paths. Favor work-bound stops in the morning and
homebound stops in the evening. Use the existing boarding and alighting slot at each stop, with deterministic
per-cycle departures. Between peaks retain occasional passengers, and at
4 a.m. only infrequent ones. A scheduled rider completes its short boarding
or alighting motion when the hour changes. The bus and El continue carrying players around the clock. Preserve
boarding, seating, ETA and exit behavior, including at hour changes. A nearby
arrival plays the existing bus door sound. Add small Sketchfab ticket and fare
terminals behind the stops, with full-detail files and far twins. Their
original downloads are preserved on the original-assets branch.

## Outdoor vendors and market schedules

Use daily hours with explicit end-exclusive boundaries and support for windows
that wrap midnight. Suggested opening hours are 10 a.m.–8 p.m. for the ice-cream
truck, 10 a.m.–9 p.m. for park snack carts, 11 a.m.–midnight for the downtown
hot dog and halal carts, and 5 p.m.–1 a.m. for the night market. The existing
farmers market keeps its weekend hours and preview override.

Keep stationary cart and market structures in place because their footprints
are solid. When closed, remove staff, shoppers and cooking effects, silence
the ice-cream jingle, and show closed hours where counter labels appear. Hide
the truck when off duty. Recheck the live hour at purchase time and dismiss a
street-food prompt that has become stale. A closed counter cannot spend coins.
Reuse existing sign and label surfaces, instance counts, and clock refreshes.

## Shop services

Keep every venue explorable, subject to its existing age and access rules.
Shop and staff hours honor posted hours when they exist, including weekday
windows. Use the previous day’s opening window when it spans midnight.
Use 10 a.m.–8 p.m.
for ordinary retail without a posted schedule, 10 a.m.–10 p.m. for the mall,
extended hours for evening food venues, and round-the-clock availability
for essential services, unattended vending, and existing late-night activities. Show
staffed counters as closed at the proper hour and make the reopening hour
available to players, including the next open day for a weekly closure. Schedule clerk and service availability through the
existing interaction paths, including direct taps and HUD buttons. A normal
sale cannot complete after closing. Cover physical wardrobe shops (in the mall, thrift store and salon), the thrift furniture shelf,
piercing and jewelry, vinyl records, car dealership sales, and dispensary
purchases, with their existing age gates. Leave the dressing-room catalog
available as a player menu. Identify its shop requests separately from
physical counter requests. Car repairs, gas and basic city services stay
available around the clock. For daytime staffed order and shift games,
guard new starts while allowing an active session to finish or exit normally.
Shoplifting attempts already in progress can also finish or exit. Owned
item use, private outfits, autonomous vending and phone delivery retain
their existing behavior. No saved schedules or new network records are needed.

### Posted hours

| Venue        | Hours on the city clock                         |
| ------------ | ----------------------------------------------- |
| Patisserie   | Tue–Sun 8 a.m.–6 p.m.                           |
| Boba Matcha  | Mon–Thu 11 a.m.–9 p.m., Fri–Sun 11 a.m.–11 p.m. |
| Espresso Lab | Mon–Fri 7 a.m.–6 p.m., Sat–Sun 8 a.m.–5 p.m.    |
| Market       | Daily 6 a.m.–midnight                           |
| Florist      | Mon–Sat 8 a.m.–6 p.m., Sun 9 a.m.–3 p.m.        |
| Salon        | Tue–Sun 10 a.m.–8 p.m.                          |
| Bookshop     | Daily 10 a.m.–8 p.m.                            |
| Skate Diner  | Sun–Thu 11 a.m.–11 p.m., Fri–Sat 11 a.m.–2 a.m. |
| Kamayan Hall | Daily 11 a.m.–11 p.m.                           |

## Test and visual review

- Test cohort membership, population and activity at representative hours,
  including the quietest overnight hour and a midnight wrap.
- Test bus rider peaks, positions and timetable continuity, with the same
  simultaneous visible rider limit. Test that transit remains boardable at
  4 a.m. and crossing a schedule boundary does not interrupt player rides.
- Test each vendor's open/closed boundary, a stale counter purchase and a
  night market closure. Exercise shop hours and the live purchase guard from
  both HUD and NPC counter entry points. Exercise an in-progress activity
  across closing time and a later reopening.
- Capture low-tier morning/afternoon bus stops, daytime and overnight food
  counters, the night market open and closed, and a promenade/nightlife view
  at midday and 4 a.m. Review each image and check the same viewpoints against
  the current render budget (250 draw calls, 600,000 triangles and four real
  lights, per AGENTS.md). Reuse models and roster caps, and keep new per-frame
  reads allocation-free.
