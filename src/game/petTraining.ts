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
  practiceIds?: Partial<Record<Trick, number[]>>;
  showIds?: string[];
  lastShow?: { id: string; score: number };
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

const SHOW_HISTORY = 128;
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(value);
function cleanPracticeIds(value: unknown): PetTraining["practiceIds"] {
  if (!isRecord(value)) return undefined;
  const records: NonNullable<PetTraining["practiceIds"]> = {};
  for (const trick of TRICKS) {
    const entries = value[trick];
    if (Array.isArray(entries))
      records[trick] = [
        ...new Set(
          entries.filter(
            (entry): entry is number =>
              typeof entry === "number" &&
              Number.isSafeInteger(entry) &&
              entry >= 0,
          ),
        ),
      ].slice(-10);
  }
  return Object.keys(records).length ? records : undefined;
}

export function cleanPetTraining(value: unknown): PetTraining {
  if (!isRecord(value)) return EMPTY_TRAINING;
  const skills = isRecord(value.skills) ? value.skills : {};
  const practiceIds = cleanPracticeIds(value.practiceIds);
  const showIds = Array.isArray(value.showIds)
    ? [...new Set(value.showIds.filter(validId))].slice(-SHOW_HISTORY)
    : [];
  const last = value.lastShow;
  const lastShow =
    isRecord(last) &&
    validId(last.id) &&
    showIds.includes(last.id) &&
    typeof last.score === "number" &&
    Number.isSafeInteger(last.score) &&
    last.score >= 0 &&
    last.score <= 100
      ? { id: last.id, score: last.score }
      : undefined;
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
    ...(practiceIds ? { practiceIds } : {}),
    ...(showIds.length ? { showIds } : {}),
    ...(lastShow ? { lastShow } : {}),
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
  const ids = training.practiceIds?.[trick] ?? [];
  return {
    ...bondWithPet(training),
    lastPractice: now,
    ...(training.skills[trick] < 10
      ? {
          practiceIds: {
            ...training.practiceIds,
            [trick]: [...ids, now].slice(-10),
          },
        }
      : {}),
    skills: {
      ...training.skills,
      [trick]: Math.min(10, training.skills[trick] + 1),
    },
  };
}

export type PetShow = {
  id: string;
  cues: readonly Trick[];
  skills: Readonly<Record<Trick, number>>;
  step: number;
  score: number;
};

/** Every show includes each trick once plus two seeded extra cues. */
export function beginPetShow(
  training: PetTraining,
  seed: number,
  id = String(seed),
): PetShow {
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
  return { id, cues, skills: { ...training.skills }, step: 0, score: 0 };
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
  if (
    show.step < show.cues.length ||
    training.showIds?.includes(show.id) ||
    training.shows >= 10_000
  )
    return training;
  return {
    ...bondWithPet(training),
    bestShow: Math.max(training.bestShow, show.score),
    shows: training.shows + 1,
    showIds: [...(training.showIds ?? []), show.id].slice(-SHOW_HISTORY),
    lastShow: { id: show.id, score: show.score },
  };
}

export function mergePetTraining(
  base: PetTraining,
  incoming: PetTraining,
): PetTraining {
  const skills = { ...base.skills };
  const practiceIds = { ...base.practiceIds };
  let changed = false;
  for (const trick of TRICKS) {
    const a = base.practiceIds?.[trick] ?? [];
    const b = incoming.practiceIds?.[trick] ?? [];
    const union = [...new Set([...a, ...b])].sort((x, y) => x - y);
    skills[trick] = Math.min(
      10,
      union.length +
        Math.max(
          0,
          base.skills[trick] - a.length,
          incoming.skills[trick] - b.length,
        ),
    );
    if (union.length > a.length && base.skills[trick] < 10) {
      practiceIds[trick] = union.slice(-10);
      changed = true;
    }
  }
  const aShows = base.showIds ?? [];
  const bShows = incoming.showIds ?? [];
  const recent = incoming.shows > base.shows - aShows.length ? bShows : [];
  const ids = [...new Set([...aShows, ...recent])];
  const shows = Math.min(
    10_000,
    ids.length +
      Math.max(0, base.shows - aShows.length, incoming.shows - bShows.length),
  );
  const merged: PetTraining = {
    ...base,
    bond: Math.min(
      100,
      Math.max(
        base.bond,
        incoming.bond,
        changed
          ? Object.values(skills).reduce((sum, skill) => sum + skill, 0)
          : 0,
      ),
    ),
    skills,
    lastPractice: Math.max(base.lastPractice, incoming.lastPractice),
    bestShow: Math.max(base.bestShow, incoming.bestShow),
    shows,
    ...(Object.keys(practiceIds).length ? { practiceIds } : {}),
    ...(ids.length ? { showIds: ids.slice(-SHOW_HISTORY) } : {}),
  };
  return !changed &&
    ids.length === aShows.length &&
    merged.bond === base.bond &&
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
  if (!base) return incoming;
  if (
    !incoming ||
    base.kind !== incoming.kind ||
    base.adoptedAt !== incoming.adoptedAt
  )
    return base;
  const training = mergePetTraining(base.training, incoming.training);
  return training === base.training ? base : { ...base, training };
}
