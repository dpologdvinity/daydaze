# water/minigolf

Lagoon Links course parts, composed by [`../MiniGolf.tsx`](../MiniGolf.tsx).

- `build.ts`: the course fit-out (par signs, ball-return bins, windmill, scorecard
  post, lamp poles, the hut board, front boardwalk) as one merged group.
- `session.ts`: the round store (aim, power swing, putt playback, scoring).
- `GolfPanel.tsx`: controls and the score card.
- `audio.ts`: putt sounds driven from the playback frame, with no per-frame allocation.
- `Npcs.tsx`: the starter and the waiting golfers.

Shot rules and hole data: [`src/game/minigames/minigolf.ts`](../../../../game/minigames/minigolf.ts);
placement in the room: [`src/game/venues/water/lagoonLinks.ts`](../../../../game/venues/water/lagoonLinks.ts).
