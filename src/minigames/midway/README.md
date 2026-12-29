# midway

The Midway: four carnival booths at the Amusement Park (whack-a-mole,
shooting gallery with corks, ring toss, water-gun race), three difficulties.

- `engine.ts`: pure booth rules; the view only reads state and reports taps.
  Tested by `engine.test.ts`.
- `Midway.tsx` / `Midway.css`: one dialog hosting all booths; each booth runs
  its own clock and calls `onFinish` once; the best-paying result is
  reported on close.

Connects to: `../Dialog.tsx` and `src/game/economy/wallet.ts`.
