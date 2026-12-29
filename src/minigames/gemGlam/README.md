# gemGlam

Gem Glam, the arcade's match-three on an 8x8 board: swap neighbors, cascades
score more, four in a line leaves a sparkle gem (clears its row and column),
five a disco gem (clears a color). Three difficulties set the moves and the
target score.

- `engine.ts`: pure, seeded board rules; mutates the `Game` in place.
  Tested by `engine.test.ts`.
- `GemGlam.tsx`: the view (difficulty pick, keyboard-playable board, redraw
  counter); reports the best round on close.
- `GemGlam.css`: view styles.

Connects to: [`../Dialog.tsx`](../Dialog.tsx),
[`src/game/economy/wallet.ts`](../../game/economy/wallet.ts) (`PayGrade`) and
[`src/game/economy/prizes.ts`](../../game/economy/prizes.ts), which the panel
([`src/client/ui/panels/Minigames.tsx`](../../client/ui/panels/Minigames.tsx))
calls with the score for the real grade and personal-best bonus.
