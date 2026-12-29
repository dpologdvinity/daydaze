# trivia

Throwback Trivia at Player 2 and on trivia night: ten 2000s pop-culture
questions on a clock.

- `engine.ts`: pure, seeded dealing and scoring. Tested by `engine.test.ts`.
- `questions.ts`: the handwritten question bank (first answer is correct;
  the game shuffles). `themes.ts`: weekly themes (UTC weeks starting
  Thursday). Test: `themes.test.ts`.
- `host.ts`: handwritten host lines. Test: `host.test.ts`.
- `Trivia.tsx` / `Trivia.css`: the view; `hosted` mode uses the week's theme,
  doubles question ten and posts to the team board.
- `TeamBoard.tsx`: the four-team scoreboard from
  `src/client/net/triviaNight.ts`, minus muted players.

Connects to: `src/game/events/triviaTeams.ts` and `../Dialog.tsx`.
