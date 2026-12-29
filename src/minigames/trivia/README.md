# trivia

Throwback Trivia at Player 2 and on trivia night: ten 2000s pop-culture
questions on a 15-second clock each, graded S/A/B/C on how many are right.

- `engine.ts`: pure, seeded dealing and scoring. Tested by `engine.test.ts`.
- `questions.ts`: the handwritten question bank (the first answer is correct;
  the engine shuffles). Each question is tagged with a theme.
- `themes.ts`: weekly themes (UTC weeks starting Thursday). Test:
  `themes.test.ts`.
- `host.ts`: handwritten host lines for trivia night. Test: `host.test.ts`.
- `Trivia.tsx` / `Trivia.css`: the view; `hosted` mode uses the week's theme,
  counts question ten double toward the team scoreboard and posts to it.
- `TeamBoard.tsx`: the four-team scoreboard from
  [`src/client/net/triviaNight.ts`](../../client/net/triviaNight.ts), minus
  muted players.

Connects to: the team rules in
[`src/game/events/triviaTeams.ts`](../../game/events/triviaTeams.ts), the
payout grades in [`src/game/economy/wallet.ts`](../../game/economy/wallet.ts)
and the modal frame [`../Dialog.tsx`](../Dialog.tsx).
