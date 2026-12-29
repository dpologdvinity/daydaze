# gemGlam

Gem Glam, the arcade's match-three: swap neighbors, cascades score more,
four in a line leaves a sparkle gem, five a disco gem.

- `engine.ts`: pure, seeded board rules; mutates the `Game` in place.
  Tested by `engine.test.ts`.
- `GemGlam.tsx`: the view (difficulty pick, swaps, redraw counter); reports
  the best grade on close.
- `GemGlam.css`: view styles.

Connects to: `../Dialog.tsx`, `src/game/economy/wallet.ts` (`PayGrade`)
and `src/game/economy/prizes.ts` (score to grade, personal-best bonus).
