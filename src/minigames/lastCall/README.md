# lastCall

Last Call, the bartending game: five guests order, you pour, pick glass and
garnish, time the shake or stir and serve for tips. Rounds are graded S/A/B/C
on tips against the best possible.

- `engine.ts`: pure recipes, scoring and round rules. Menu and labels depend on
  the age tier ([`src/game/core/age.ts`](../../game/core/age.ts)): below the
  adult tier the bar serves only zero-proof drinks under mocktail names, with
  no spirits on the shelf, and all alcohol stays behind `ADULT_OK`
  ([`src/client/adult.ts`](../../client/adult.ts)). Tested by `engine.test.ts`.
- `LastCall.tsx`: the view (build, mixing, mixed, tipped steps, drawn glass
  and guests); reports the best round on close.
- `LastCall.css`: view styles.

Connects to: [`../Dialog.tsx`](../Dialog.tsx),
[`src/audio/barSynths.ts`](../../audio/barSynths.ts) (bar sounds),
[`src/game/economy/wallet.ts`](../../game/economy/wallet.ts) and
[`../fixture.tsx`](../fixture.tsx) (standalone test bench).
