# shops/food/wave3

Third-wave shared pieces for the big-lot food rooms. Here the espresso lab and
the skate diner use them; Kamayan Hall (`../../../activities/KamayanHall.tsx`)
and Lune (`../../../nightlife/Lune.tsx`) do too.

- [`Hall.tsx`](Hall.tsx): the room shell, the big-lot cousin of
  [`../real/RealFoodRoom.tsx`](../real/RealFoodRoom.tsx) (floor bounds and
  ceiling height come from the venue's own spec).
- [`ModelSet.tsx`](ModelSet.tsx): instanced Poly Haven models with the model
  folder as a prop.
- [`boards.ts`](boards.ts): canvas price boards, notice cards and the
  Philippine flag.
