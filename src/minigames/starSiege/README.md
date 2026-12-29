# starSiege

Star Siege, the arcade bar's alien invasion shooter (aliens, never zombies),
drawn on a canvas inside the shared minigame `Dialog`.

- `engine.ts`: pure, seeded rules (fleet march, one shot at a time, three
  ships, faster waves). Tested by `engine.test.ts`.
- `StarSiege.tsx`: the view; owns the animation-frame loop, held-key state
  and the best grade of the visit, reported once on close.
- `StarSiege.css`: view styles on top of the shared dialog theme.

Connects to: `../Dialog.tsx` (frame), `src/game/economy/wallet.ts`
(grade to payout) and `src/client/ui/panels/Minigames.tsx` (lazy loader).
