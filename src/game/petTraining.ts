// Permanent pet bond, trick mastery and solo show judging. None of the
// records decay while a player is away. All animals share the same rules.
import { isRecord } from "./typed.ts";

export const TRICKS = ["sit", "stay", "come"] as const;
export type Trick = (typeof TRICKS)[number];
export const TRICK_LABEL: Record<Trick, string> = {
  sit: "Sit",
  stay: "Stay",
  come: "Come",
};

export type PetTraining = {
  bond: number;
  skills: Record<Trick, number>;
  lastPractice: number;
  bestShow: number;
  shows: number;
};

export const EMPTY_TRAINING: PetTraining = {
  bond: 0,
  skills: { sit: 0, stay: 0, come: 0 },
  lastPractice: 0,
  bestShow: 0,
  shows: 0,
};

function count(value: unknown, max: number): number {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= max
    ? value
    : 0;
}

export function cleanPetTraining(value: unknown): PetTraining {
  if (!isRecord(value)) return EMPTY_TRAINING;
  const skills = isRecord(value.skills) ? value.skills : {};
  return {
    bond: count(value.bond, 100),
    skills: {
      sit: count(skills.sit, 10),
      stay: count(skills.stay, 10),
      come: count(skills.come, 10),
    },
    lastPractice: count(value.lastPractice, Number.MAX_SAFE_INTEGER),
    bestShow: count(value.bestShow, 100),
    shows: count(value.shows, 10_000),
  };
}

/** A treat or completed practice improves bond up to its permanent cap. */
export function bondWithPet(training: PetTraining): PetTraining {
  return training.bond >= 100
    ? training
    : { ...training, bond: training.bond + 1 };
}

export const PRACTICE_AFTER = 3000;
export function canPractice(training: PetTraining, now: number): boolean {
  return (
    now < training.lastPractice || now - training.lastPractice >= PRACTICE_AFTER
  );
}

export function practiceTrick(
  training: PetTraining,
  trick: Trick,
  now: number,
): PetTraining {
  if (!canPractice(training, now)) return training;
  return {
    ...bondWithPet(training),
    lastPractice: now,
    skills: {
      ...training.skills,
      [trick]: Math.min(10, training.skills[trick] + 1),
    },
  };
}

export type PetShow = {
  cues: readonly Trick[];
  skills: Readonly<Record<Trick, number>>;
  step: number;
  score: number;
};

/** Every show includes each trick once plus two seeded extra cues. */
export function beginPetShow(training: PetTraining, seed: number): PetShow {
  const cues: Trick[] = [...TRICKS];
  let value = seed >>> 0;
  for (let i = 0; i < 2; i++) {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    cues.push(TRICKS[value % TRICKS.length] ?? "sit");
  }
  for (let i = cues.length - 1; i > 0; i--) {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    const j = value % (i + 1);
    const temp = cues[i];
    const other = cues[j];
    if (temp && other) {
      cues[i] = other;
      cues[j] = temp;
    }
  }
  return { cues, skills: { ...training.skills }, step: 0, score: 0 };
}

/** Correct cues earn up to twenty points each; training adds up to eight. */
export function answerShowCue(show: PetShow, command: Trick): PetShow {
  const cue = show.cues[show.step];
  if (!cue) return show;
  const points = command === cue ? 12 + Math.floor(show.skills[cue] * 0.8) : 0;
  return { ...show, step: show.step + 1, score: show.score + points };
}

export function petRibbon(score: number): string {
  if (score >= 95) return "Gold";
  if (score >= 80) return "Silver";
  if (score >= 60) return "Bronze";
  return "Participation";
}

export function recordPetShow(
  training: PetTraining,
  show: PetShow,
): PetTraining {
  if (show.step < show.cues.length) return training;
  return {
    ...bondWithPet(training),
    bestShow: Math.max(training.bestShow, show.score),
    shows: Math.min(10_000, training.shows + 1),
  };
}

export function mergePetTraining(
  base: PetTraining,
  incoming: PetTraining,
): PetTraining {
  const merged = {
    bond: Math.max(base.bond, incoming.bond),
    skills: {
      sit: Math.max(base.skills.sit, incoming.skills.sit),
      stay: Math.max(base.skills.stay, incoming.skills.stay),
      come: Math.max(base.skills.come, incoming.skills.come),
    },
    lastPractice: Math.max(base.lastPractice, incoming.lastPractice),
    bestShow: Math.max(base.bestShow, incoming.bestShow),
    shows: Math.max(base.shows, incoming.shows),
  };
  return merged.bond === base.bond &&
    merged.lastPractice === base.lastPractice &&
    merged.bestShow === base.bestShow &&
    merged.shows === base.shows &&
    TRICKS.every((trick) => merged.skills[trick] === base.skills[trick])
    ? base
    : merged;
}

/** Keep the base pet's name, and preserve progress for the same adoption. */
export function mergePetRecords<
  T extends { kind: string; adoptedAt: number; training: PetTraining },
>(base: T | null, incoming: T | null): T | null {
  if (
    !base ||
    !incoming ||
    base.kind !== incoming.kind ||
    base.adoptedAt !== incoming.adoptedAt
  )
    return base;
  const training = mergePetTraining(base.training, incoming.training);
  return training === base.training ? base : { ...base, training };
}
