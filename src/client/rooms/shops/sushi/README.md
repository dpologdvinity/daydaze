# shops/sushi

Belt Sushi Yard's room and its Sushi Catch game. The room shell comes from
[`../food/real/RealFoodRoom.tsx`](../food/real/RealFoodRoom.tsx).

- [`SushiBar.tsx`](SushiBar.tsx): the room scene (counter, belt housing, chefs'
  counter, tables).
- [`SushiBelt.tsx`](SushiBelt.tsx): the instanced conveyor; it also ticks the
  round's clock each frame.
- [`plates.ts`](plates.ts): belt placement and plate price tiers.
- [`session.ts`](session.ts): round state and the actions (start, press, tick).
- [`SushiPanel.tsx`](SushiPanel.tsx): the overlay.

Rules are in `src/game/minigames/sushiCatch.ts`.
