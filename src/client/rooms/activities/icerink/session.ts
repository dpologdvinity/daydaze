// The ice show session, part of `activities/icerink`: a timed cue routine
// built on the shared `routineSession` (the same judged-routine machinery as
// the gym's floor routine, `src/game/minigames/gymnastics.ts`). Read by
// `ShowPanel.tsx` and driven by `../IceRink.tsx`.
import { PROGRAM, PROGRAM_SECONDS } from "../../../../game/events/iceShow.ts";
import { createRoutineSession } from "../../shared/routineSession.ts";

/**
 * The ice show: press as each element's ring closes (`PROGRAM`, over
 * `PROGRAM_SECONDS`); the judges' score goes to the prize desk as "ice-show".
 */
export const show = createRoutineSession(PROGRAM, PROGRAM_SECONDS, "ice-show");
