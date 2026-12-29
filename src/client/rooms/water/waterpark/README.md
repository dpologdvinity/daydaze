# water/waterpark

Water Park parts, composed by [`../WaterPark.tsx`](../WaterPark.tsx). The pool
rectangle, slides and tower are in
[`src/game/venues/water/waterPark.ts`](../../../../game/venues/water/waterPark.ts).

- Scene: `Pool.tsx` (wave shader and floats), `Deck.tsx` (tiles, loungers, cabanas,
  snack shack, lifeguard chair, signs), `Tower.tsx` (the slide tower and its
  slides), `SplashZone.tsx` (the tipping bucket), `Palms.tsx`, `Sky.tsx`,
  `Locals.tsx` (tap-to-talk regulars).
- Games: dive (`DiveScene.tsx`, `DivePanel.tsx`, `divingSession.ts`), speed slide
  (`SlideRace.tsx`, `SlidePanel.tsx`, `slideSession.ts`), water guns
  (`WaterGuns.tsx`, `WaterGunPanel.tsx`, `waterGunSession.ts`, `jetTargets.ts`),
  pool volleyball (`PoolCourt.tsx`, `PoolVolleyPanel.tsx`).
- Helpers: `build.ts` (merged tinted geometry and instanced meshes), `materials.ts`
  (shared toon materials and the pool textures).

Game rules: [`src/game/minigames/`](../../../../game/minigames/) (`cliffDive.ts`,
`speedSlide.ts`, `waterGuns.ts`).
