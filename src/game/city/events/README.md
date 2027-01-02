# src/game/city/events

Scheduled and interactive city events as pure data and rules: what is happening, where, and for how long, on the shared clock (or the player's own clock for the park band and farmers market), so every player sees and is offered the same one. `src/client/city/events/` draws them; nothing here imports React or three.js. World coordinates are meters, x east and z south.

## Files

- `cityEvents.ts`: the joinable events (heist, chase, flash mob, celebrity, storm, blackout), the live one, its location, and who is in range to join.
- `cityEventKinds.ts`: the event kinds, their XP and the ladder each pays into, kept light so saves can import it.
- `heist.ts`: the City Trust heist script (alarm, robbers, getaway car, squad cars, escape or bust) and its schedule.
- `crowdArm.ts`: which side of a crowd figure each of its two arm instances hangs on (arm 0 is the left, at +x for a figure facing +z).
- `flashMob.ts`, `celebrity.ts`, `blackout.ts`: slot schedules and locations for the plaza flash mob, the celebrity sighting and the citywide blackout.
- `parade.ts`, `fireworks.ts`: the Beachside boardwalk parade and the hourly fireworks show.
- `bandShell.ts`, `bandTunes.ts`: the park band's daily schedule, who stands where, loudness by distance, and the tunes arranged for brass band.
- `farmersMarket.ts`, `nightMarket.ts`, `littleManilaPlaza.ts`: the weekend farmers market, the Chinatown night market and the Little Manila plaza layouts.
- `courier.ts`: timed courier contracts (escrow, cargo health, payout, wanted heat).
- `finds.ts`, `findLocations.ts`: the permanent sidewalk collectibles and where they lie.
- `dealer.ts`, `news.ts`: the 18+ street dealer's spot and leaderboard headlines.

Tests sit beside each file as `*.test.ts`.

The public city challenge pilots use `challenges.ts` and lightweight
`challengeKinds.ts`: synchronized four-step flash mob cues, three timed
substation relay connections, and a proximity-checked celebrity discovery
and photograph. The existing `cityEventAt` occurrence and location remain
canonical. Challenges use tighter engagement radii, bounded deadlines and
explicit terminal results. Preview clocks are practice-only. Guest completion
receipts are kept separately from the ordinary attendance claims in
`challengeJournal.ts` (eight recent receipts per kind, monotonic slot claim
and same-profile merge). The room-server group and account settlement slice
is tracked in #2629.
