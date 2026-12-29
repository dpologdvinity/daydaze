# gameShow

Buzzer & Wheel, game-show night's minigame on the Hotel Rooftop.

- `host.ts`: handwritten host patter (10+ lines per moment, no AI dialogue);
  `hostLine` walks a bank by index so rounds never repeat a line. Tested by
  `host.test.ts`.
- `GameShow.tsx` / `GameShow.css`: the view; owns the clue timer, buzzer,
  answer reveal and wheel sweep, and reports the best total on close.

Rules and scoring live in `src/game/events/gameShow.ts` (also the source of
`WEDGES`), not here.
