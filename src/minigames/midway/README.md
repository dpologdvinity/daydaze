# midway

The Midway: four carnival booths at the Amusement Park (whack-a-mole,
shooting gallery with corks, ring toss, water-gun race), three difficulties.

- `engine.ts`: pure booth rules (schedules, hit tests, meters, grade bars); the
  view only reads state and reports taps. Tested by `engine.test.ts`. Its
  gallery and water-gun-race helpers are also used by
  [`src/game/minigames/targetRange.ts`](../../game/minigames/targetRange.ts) and
  [`waterGuns.ts`](../../game/minigames/waterGuns.ts).
- `Midway.tsx` / `Midway.css`: one dialog hosting all booths; each booth runs
  its own clock and calls `onFinish` once; the best-paying result is
  reported on close.

Connects to: [`../Dialog.tsx`](../Dialog.tsx),
[`src/game/economy/wallet.ts`](../../game/economy/wallet.ts) and
[`src/game/economy/prizes.ts`](../../game/economy/prizes.ts) (the
`midway-<booth>` prize games, fed by
[`src/client/ui/panels/Minigames.tsx`](../../client/ui/panels/Minigames.tsx)).
