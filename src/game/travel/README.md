# src/game/travel

Pure transport, fleet, and contextual dock rules: offshore ship placement and
motion, car passenger seat relay messages, and city dock actions. No React or
three.js imports; unit tests sit beside each module as `*.test.ts`.

## Modules

- `dockActions.ts`: ranks the contextual action buttons (El stations, taxi,
  your car, a seat), splits them into the visible bar and the "More actions"
  menu.
- `passenger.ts`: the ride offer, accept and stop messages over the `game`
  relay, and the passenger seat and exit positions beside a car.
- `ships.ts`: the offshore fleet (cruise liner, sail ship, Viking boat,
  lifeboat) at the city shore and Starboard Marina, and how each rides the
  swell.
