# lastCall

Last Call, the bartending game: five guests order, you pour, pick glass and
garnish, time the shake or stir and serve for tips.

- `engine.ts`: pure recipes, scoring and round rules. Menu and labels depend on
  the age tier (`src/game/core/age.ts`); teens get a mocktail menu and adult
  content stays behind `ADULT_OK`. Tested by `engine.test.ts`.
- `LastCall.tsx`: the view (build, mixing, mixed, tipped steps, drawn glass
  and guests); reports the best round on close.
- `LastCall.css`: view styles.

Connects to: `../Dialog.tsx`, `src/game/economy/wallet.ts` and
`../fixture.tsx` (standalone test bench).
