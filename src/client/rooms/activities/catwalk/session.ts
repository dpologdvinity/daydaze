// The Runway Walk session: a timed cue routine built on `routineSession`.
import { PROGRAM, PROGRAM_SECONDS } from "../../../../game/events/catwalk.ts";
import { createRoutineSession } from "../../shared/routineSession.ts";

/** Runway Walk: press as each cue's ring closes. */
export const runway = createRoutineSession(PROGRAM, PROGRAM_SECONDS, "runway");
