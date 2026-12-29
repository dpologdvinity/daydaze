# activities/catwalk

Pieces of the Catwalk runway show, split out of `../Catwalk.tsx`.

- `Dressing.tsx`: truss rig, LED walls, vanities, sofas and mannequins.
- `RunwayPanel.tsx`: the Runway Walk overlay, the shared routine card with
  runway wording.
- `session.ts`: timed cue routine built on `routineSession` (`../../shared/routineSession.ts`), plus the walk's theme, outfit match and fit-check result.

The show program itself is `src/game/events/catwalk.ts`; the fit-check rules
are in `src/game/events/fashionShow.ts`.
