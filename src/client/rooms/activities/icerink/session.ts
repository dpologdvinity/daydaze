// The ice show session: a timed cue routine built on `routineSession`.
import { PROGRAM, PROGRAM_SECONDS } from "../../../../game/events/iceShow.ts";
import { createRoutineSession } from "../../shared/routineSession.ts";

/** The ice show: press as each element's ring closes. */
export const show = createRoutineSession(PROGRAM, PROGRAM_SECONDS, "ice-show");
