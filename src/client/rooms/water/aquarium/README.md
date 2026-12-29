# water/aquarium

Uptown Aquarium parts, composed by [`../Aquarium.tsx`](../Aquarium.tsx).

- `Glow.tsx`: caustics, light shafts and spilled hall light (all additive, no real lights).
- `ReefPanel.tsx`: the Reef Spotter counting game panel (its store is private to the file).
- Seal show: `session.ts` (the timed cue routine, built on
  [`../../shared/routineSession.ts`](../../shared/routineSession.ts)), `SealShow.tsx`
  (Pepper, the pool, the camera hold) and `SealPanel.tsx` (the shared routine card).

Rules and cue data: [`src/game/events/sealShow.ts`](../../../../game/events/sealShow.ts)
and [`src/game/minigames/reefSpotter.ts`](../../../../game/minigames/reefSpotter.ts).
