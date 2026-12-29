# shops/patisserie

Sucre's macaron tower game, used by [`../Patisserie.tsx`](../Patisserie.tsx).

- [`session.ts`](session.ts): module-level state over
  `src/game/minigames/macaronTower.ts` (start, drop, leave, slider position).
- [`TowerPanel.tsx`](TowerPanel.tsx): the overlay with the intro, a Drop button,
  Space/Enter and Escape keys and the score.

The room, its fit-out and the tower and slider meshes are in the scene file.
