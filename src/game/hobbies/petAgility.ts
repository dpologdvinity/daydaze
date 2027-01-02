// Selectable pet routines and a gentle three-lane obstacle course. Every
// scored completion remains an ordinary five-cue PetShow, so the same saved
// training and account receipt path awards it once. Practice has no payout.
import {
  answerShowCue,
  beginPetShow,
  type PetShow,
  type PetTraining,
  type Trick,
} from "./petTraining.ts";

/** Classic remains the original seeded show; each other routine has a focus. */
export const ROUTINE_IDS = ["classic", "focus", "recall", "agility"] as const;
export type PetRoutineId = (typeof ROUTINE_IDS)[number];
export const ROUTINE_LABEL: Record<PetRoutineId, string> = {
  classic: "Classic mix",
  focus: "Steady paws",
  recall: "Coming together",
  agility: "Garden agility",
};
const ROUTINES: Record<Exclude<PetRoutineId, "classic">, readonly Trick[]> = {
  focus: ["sit", "stay", "sit", "stay", "come"],
  recall: ["come", "stay", "come", "sit", "come"],
  agility: ["come", "stay", "sit", "come", "stay"],
};

export type Lane = 0 | 1 | 2;
export const LANES = [0, 1, 2] as const;
export const LANE_LABEL: Record<Lane, string> = {
  0: "Left",
  1: "Center",
  2: "Right",
};
const COURSES: readonly (readonly Lane[])[] = [
  [0, 2, 1, 0, 2],
  [2, 0, 1, 2, 0],
];
const OBSTACLE: Record<Trick, string> = {
  come: "Garden arch",
  stay: "Pause mat",
  sit: "Rest station",
};

/** The lane is the player's steering state, separate from the scored cues. */
export type PetRoutine = {
  mode: PetRoutineId;
  show: PetShow;
  lane: Lane;
  route: readonly Lane[];
};

/** Snapshot skills and the course at entry, so practice later cannot change the score. */
export function startPetRoutine(
  training: PetTraining,
  mode: PetRoutineId,
  seed: number,
  id: string,
): PetRoutine {
  const show = beginPetShow(training, seed, id);
  return {
    mode,
    show: mode === "classic" ? show : { ...show, cues: ROUTINES[mode] },
    lane: 1,
    route: mode === "agility" ? COURSES[(seed >>> 0) % COURSES.length] : [],
  };
}

/** The next gentle obstacle, or undefined outside an active course. */
export function gateFor(
  run: PetRoutine,
): { lane: Lane; trick: Trick; label: string } | undefined {
  const lane = run.route[run.show.step];
  const trick = run.show.cues[run.show.step];
  return lane !== undefined && trick !== undefined
    ? { lane, trick, label: OBSTACLE[trick] }
    : undefined;
}

/** One lane per key/button press, clamped to the three safe lanes. */
export function steerPetRoutine(
  run: PetRoutine,
  direction: -1 | 1,
): PetRoutine {
  if (!gateFor(run)) return run;
  const lane = LANES[run.lane + direction];
  return lane === undefined ? run : { ...run, lane };
}

/** Cue at the current gate. Wrong lanes or cues pass safely with zero points. */
export function performPetRoutineCue(
  run: PetRoutine,
  command: Trick,
): PetRoutine {
  const gate = gateFor(run);
  const show = answerShowCue(
    run.show,
    command,
    !gate || gate.lane === run.lane,
  );
  return show === run.show ? run : { ...run, show };
}
