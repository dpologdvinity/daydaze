# water/boardwalk

Boardwalk Arcade Skee-Ball, for [`../BoardwalkArcade.tsx`](../BoardwalkArcade.tsx).

- `session.ts`: the game store (aim, power and roll phases, tickets at the prize
  desk, the score and end sounds). The 3D ball in the scene reads it every frame.
- `SkeePanel.tsx`: the aim and power meters and the press button.

Rules: [`src/game/minigames/skeeBall.ts`](../../../../game/minigames/skeeBall.ts).
