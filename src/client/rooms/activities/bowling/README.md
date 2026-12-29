# activities/bowling

Glow Bowl, the blacklit bowling alley, split out of `../Bowling.tsx`.

- `build.ts`: the blacklight dressing (ceiling and tubes, lane numbers, shoe counter sign and till, league board, floor wear) added to a Kit, plus the concourse carpet.
- `BowlingPanel.tsx`: lane HUD with the ten-frame scoreboard, place and aim.
- `Npcs.tsx`: Dana at the shoe counter and bowlers waiting on lanes.
- `session.ts`: session store for the player's game (state, rolls, scoring
  results from `src/game/`).

Used only by `../Bowling.tsx`; lane positions come from
`src/game/venues/outdoors/bowlingAlley.ts`; the pure game is
`src/game/minigames/bowling.ts`.
