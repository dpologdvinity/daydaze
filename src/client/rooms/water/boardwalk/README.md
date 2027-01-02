# water/boardwalk

Boardwalk Arcade Skee-Ball, for [`../BoardwalkArcade.tsx`](../BoardwalkArcade.tsx).

- `session.ts`: the game store (aim, power and roll phases, tickets at the prize
  desk, the score and end sounds). The 3D ball in the scene reads it every frame.
- `SkeePanel.tsx`: the aim and power meters and the press button.

Rules: [`src/game/minigames/skeeBall.ts`](../../../../game/minigames/skeeBall.ts).

The summer boardwalk fair registers the permanent Skee-Ball lane as a separate
180-point, two-minute challenge. In a development build, open the Arcade with
`?date=2027-07-15` to play the preview. Its result and timer use the same nine
rolls, controls and sound cues as the regular game. A regular entry still pays
through `prizeDesk`; the festival entry produces a validated completion for the
future passport ledger (#2373), with no prize or progression write in preview.
Leaving the venue, changing the preview, reloading or expiring the timer
abandons an unfinished challenge. The normal game remains available.

The fair remains planned until the complete festival and its rewards ship.
The adapter's pure rules are in
[`src/game/events/festivals/activities.ts`](../../../../game/events/festivals/activities.ts).
