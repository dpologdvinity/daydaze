# activities/bowling

Glow Bowl, the blacklit bowling alley, split out of `../Bowling.tsx`.

- `build.ts`: static dressing (walls, signs, shoe counter) as one merged Kit.
- `BowlingPanel.tsx`: lane HUD with the ten-frame scoreboard, place and aim.
- `Npcs.tsx`: Dana at the shoe counter and bowlers waiting on lanes.
- `session.ts`: session store for the player's game (state, rolls, scoring
  results from `src/game/`).

Used only by `../Bowling.tsx`; lane positions come from
`src/game/venues/outdoors/bowlingAlley.ts`.
