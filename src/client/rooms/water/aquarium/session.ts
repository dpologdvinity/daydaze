// The seal show's session: a timed cue routine built on `routineSession`
// (`../../shared/routineSession.ts`) over the cues in
// `src/game/events/sealShow.ts`. Read by `./SealPanel.tsx` and `./SealShow.tsx`.
import { SHOW, SHOW_SECONDS } from "../../../../game/events/sealShow.ts";
import { createRoutineSession } from "../../shared/routineSession.ts";

/** The seal show: cue each of Pepper's tricks as its ring closes. */
export const sealShow = createRoutineSession(SHOW, SHOW_SECONDS, "seal-show");
