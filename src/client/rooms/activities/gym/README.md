# activities/gym

Flip City Gymnastics, split out of `../Gym.tsx`.

- `build.ts`: fit-out beyond the apparatus (ceiling, walls, mats).
- `audio.ts`: landing, stumble and cheer sound cues for the routine.
- `RoutinePanel.tsx`: judged-routine panel with a closing ring cueing each
  element.
- `session.ts`: floor routine session, re-exporting `../../shared/routineSession.ts` under the gym's names.

Scoring lives in `src/game/minigames/gymnastics.ts`.
