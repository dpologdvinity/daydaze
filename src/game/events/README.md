# src/game/events

Pure rules and schedules for weekly club nights, hosted trivia and game-show
nights, runway/fashion shows, contests, dance-offs, ice/seal shows, Pride night,
stargazing, the haunted house run, and annual festivals. No React or three.js imports; unit tests
sit beside each module as `*.test.ts`. The client scenes that draw these live
in `src/client/rooms/` and `src/client/city/events/`.

## Modules

| File                                 | What it does                                                                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `events.ts`                          | The weekly club-night schedule (`CLUB_NIGHTS`, UTC evenings): which clubs host each, its music, glow and talk; `nightsAt`, `schedule`. |
| `prideNight.ts`                      | Pride night's quick clock cycle and the clubs that go rainbow.                                                                         |
| `danceOff.ts`                        | Pulse's dance-off clock: a 30 second contest every five minutes.                                                                       |
| `catwalk.ts`, `catwalkRig.ts`        | The Catwalk's layout, runway program and blockers; the placement of its lighting rig, mirror bulbs, rails and chandeliers.             |
| `fashionShow.ts`                     | Weekly runway themes, outfit matching and the Runway Walk score.                                                                       |
| `iceShow.ts`, `sealShow.ts`          | The Park Ice Rink's skating program and the Aquarium's seal show, both judged like the gym routine in `../minigames/gymnastics.ts`.    |
| `contests.ts`                        | The Marina Derby's save shape and its validator.                                                                                       |
| `gameShow.ts`, `gameShowClues.ts`    | Buzzer & Wheel's rules (eight rounds, a seeded wheel) and its handwritten clue bank.                                                   |
| `gameShowNight.ts`, `triviaNight.ts` | Where the host and the glowing pad stand in each venue on game-show and trivia nights.                                                 |
| `triviaTeams.ts`                     | Trivia night's four teams, scoreboard and the relay messages that carry scores.                                                        |
| `stargazing.ts`                      | The rooftop sky targets, when each is visible, and the observing journal.                                                              |
| `hauntedRun.ts`, `hauntedSets.ts`    | The haunted escape's door-picking rules, its room sets and scares, and the entry hall's decor placement.                               |

## Annual festivals

The `festivals/` modules define the approved annual program and selectors.
Civil date arithmetic (`civilDate.ts`) resolves New York midnight, DST and
calendar offsets. `dateRules.ts` expands fixed, weekday, Easter and lunar
rules. Its verified 2025–2035 Chinese New Year anchors are shared with the
seasonal dressings (Hong Kong Observatory conversion tables).

`registry.ts` holds the typed festival, location, decor, activity, vendor and
session metadata. Entries start planned until each complete festival ships.
`schedule.ts` expands stable `festivalId:YYYY-MM-DD` occurrences, returns
active/upcoming rows at an explicit tier, filters nested references, and
keeps unverified dates out of live eligibility. Only a development preview
can display planned entries. Preview metadata never authorizes a claim.
`stage.ts` resolves eligible resource reservations against the independently
running UTC weekly nights. Real stage audio and decor are wired by content
slices as their sessions ship.

`festivals/activityRegistry.ts` registers actual game entry points, validated
terminal scores, score targets, round durations and first-completion reward
policy. `festivals/activities.ts` admits an immutable run against its matching
occurrence, physical room and tier. A run has a stable ID and version, with an
exclusive completion deadline bounded by both its own maximum duration and
three minutes of cutoff grace. Reserved sessions use their own cutoff.
The terminal receipt is a candidate for the future passport transaction
(#2373). Preview results stay transient, and a late or abandoned round cannot
produce a new receipt.
