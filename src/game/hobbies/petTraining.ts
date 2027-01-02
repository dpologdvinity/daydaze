// Permanent pet bond, trick mastery and solo show judging. None of the
// records decay while a player is away. All animals share the same rules.
// Everything saved is capped (bond 100, skills 10, show scores 100) and cleaned
// by cleanPetTraining; merging two saves of the same pet never loses progress
// or counts the same practice or show twice (practice and show ids). Pure.
import {
  MAX_MERGED_HISTORY,
  trimHistory,
  historyCheckpoint,
  expiredReceipt,
  confirmHistory,
  type HobbyReceipt,
} from "../progression/hobbyHistory.ts";
import type { PetAccessory } from "./petAccessories.ts";
import { isRecord } from "../core/typed.ts";

/** The three tricks every pet can learn. */
export const TRICKS = ["sit", "stay", "come"] as const;
export type Trick = (typeof TRICKS)[number];
/** Display names of the tricks. */
export const TRICK_LABEL: Record<Trick, string> = {
  sit: "Sit",
  stay: "Stay",
  come: "Come",
};

/** A pet's permanent training record. */
export type PetTraining = {
  /** 0..100; rises with treats, practice and shows. */
  bond: number;
  /** Each trick's level, 0..10. */
  skills: Record<Trick, number>;
  /** Epoch ms of the last practice (the cooldown starts here). */
  lastPractice: number;
  /** Highest show score, 0..100. */
  bestShow: number;
  /** Shows completed (capped at 10,000). */
  shows: number;
  /** The practice timestamps (last 10 per trick) used to merge without double counting. */
  practiceIds?: Partial<Record<Trick, number[]>>;
  /** Recent shows with their score (receipts for the merge). */
  showHistory?: (HobbyReceipt & { score: number })[];
  lastShow?: { id: string; score: number };
};

/** A pet with no training. Shared; never mutate it. */
export const EMPTY_TRAINING: PetTraining = {
  bond: 0,
  skills: { sit: 0, stay: 0, come: 0 },
  lastPractice: 0,
  bestShow: 0,
  shows: 0,
};

/** A whole number within 0..max, else 0. */
function count(value: unknown, max: number): number {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= max
    ? value
    : 0;
}

/** A show id: 1-64 letters, digits or dashes. */
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(value);
/** Practice ids per trick: whole numbers, unique, the last 10; undefined when none. */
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

/**
 * A training record from untrusted data: every number bounded, show history
 * limited to MAX_MERGED_HISTORY valid entries (unique ids, sequence within the
 * show count, score 0..100), and `lastShow` only if it names a kept entry.
 */
export function cleanPetTraining(value: unknown): PetTraining {
  if (!isRecord(value)) return EMPTY_TRAINING;
  const skills = isRecord(value.skills) ? value.skills : {};
  const practiceIds = cleanPracticeIds(value.practiceIds);
  const shows = count(value.shows, 10_000);
  const showHistory: NonNullable<PetTraining["showHistory"]> = [];
  if (Array.isArray(value.showHistory))
    for (const entry of value.showHistory.slice(-MAX_MERGED_HISTORY)) {
      if (
        !isRecord(entry) ||
        !validId(entry.id) ||
        typeof entry.score !== "number" ||
        !Number.isSafeInteger(entry.score) ||
        entry.score < 0 ||
        entry.score > 100 ||
        typeof entry.sequence !== "number" ||
        !Number.isSafeInteger(entry.sequence) ||
        entry.sequence < 1 ||
        entry.sequence > shows ||
        showHistory.some((prior) => prior.id === entry.id)
      )
        continue;
      showHistory.push({
        id: entry.id,
        score: entry.score,
        sequence: entry.sequence,
        ...(entry.confirmed === true ? { confirmed: true } : {}),
        ...(entry.accountPending === true ? { accountPending: true } : {}),
      });
    }
  const last = value.lastShow;
  const lastShow = isRecord(last)
    ? showHistory.find((entry) => entry.id === last.id)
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
    shows,
    ...(practiceIds ? { practiceIds } : {}),
    ...(showHistory.length ? { showHistory } : {}),
    ...(lastShow
      ? { lastShow: { id: lastShow.id, score: lastShow.score } }
      : {}),
  };
}

/** A treat or completed practice improves bond up to its permanent cap. */
export function bondWithPet(training: PetTraining): PetTraining {
  return training.bond >= 100
    ? training
    : { ...training, bond: training.bond + 1 };
}

/** Cooldown between practices, ms. */
export const PRACTICE_AFTER = 3000;
/** Whether the cooldown has passed (also true if the clock moved backwards). */
export function canPractice(training: PetTraining, now: number): boolean {
  return (
    now < training.lastPractice || now - training.lastPractice >= PRACTICE_AFTER
  );
}

/**
 * One practice of `trick` at `now` (epoch ms): +1 skill (max 10) and +1 bond,
 * remembering the timestamp while the skill is still growing. Unchanged during
 * the cooldown.
 */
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

/** A solo show in progress: the cue order, the pet's skills at the start, and the score so far. */
export type PetShow = {
  id: string;
  /** Set when the show was run before the account confirmed it. */
  accountPending?: true;
  cues: readonly Trick[];
  skills: Readonly<Record<Trick, number>>;
  /** Index of the next cue to answer. */
  step: number;
  /** Points so far, 0..100 for the five cues. */
  score: number;
};

/**
 * Every show includes each trick once plus two seeded extra cues (five in
 * all), shuffled by the seed, so a show can be replayed from `seed` alone.
 */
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

/**
 * Correct cues earn up to twenty points each (12 plus 0.8 per skill level,
 * rounded down, so skill 10 adds 8); a wrong answer earns none. Does nothing
 * once every cue is answered.
 */
export function answerShowCue(
  show: PetShow,
  command: Trick,
  routeClear = true,
): PetShow {
  const cue = show.cues[show.step];
  if (!cue) return show;
  const points =
    command === cue && routeClear ? 12 + Math.floor(show.skills[cue] * 0.8) : 0;
  return { ...show, step: show.step + 1, score: show.score + points };
}

/** The ribbon a score earns: Gold 95+, Silver 80+, Bronze 60+, else Participation. */
export function petRibbon(score: number): string {
  if (score >= 95) return "Gold";
  if (score >= 80) return "Silver";
  if (score >= 60) return "Bronze";
  return "Participation";
}

/**
 * Books a finished show: +1 bond, best score, show count and a history receipt
 * (so an id counts once). Unchanged if the show is unfinished, was already
 * recorded, or the show cap is reached.
 */
export function recordPetShow(
  training: PetTraining,
  show: PetShow,
): PetTraining {
  if (
    show.step < show.cues.length ||
    training.showHistory?.some((entry) => entry.id === show.id) ||
    training.shows >= 10_000
  )
    return training;
  return {
    ...bondWithPet(training),
    bestShow: Math.max(training.bestShow, show.score),
    shows: training.shows + 1,
    showHistory: trimHistory([
      ...(training.showHistory ?? []),
      {
        id: show.id,
        score: show.score,
        sequence: training.shows + 1,
        ...(show.accountPending ? { accountPending: true as const } : {}),
      },
    ]),
    lastShow: { id: show.id, score: show.score },
  };
}

/**
 * Combines two records of one pet without losing or double counting progress:
 * skills from the union of practice ids (plus any unattributed levels), shows
 * from new receipts (`known` can reject ids the account already saw, otherwise
 * receipts older than the base's history checkpoint are skipped), bond raised
 * by the extra progress the merge discovered, and the best of the rest.
 * Returns `base` itself when nothing changed.
 */
export function mergePetTraining(
  base: PetTraining,
  incoming: PetTraining,
  known?: (id: string) => boolean,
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
  const history = [...(base.showHistory ?? [])];
  const checkpoint = historyCheckpoint(base.shows, history);
  let addedShows = 0;
  for (const entry of incoming.showHistory ?? []) {
    if (
      (known ? known(entry.id) : expiredReceipt(entry, checkpoint)) ||
      history.some((prior) => prior.id === entry.id)
    )
      continue;
    addedShows++;
    history.push({ ...entry, sequence: base.shows + addedShows });
  }
  const shows = Math.min(
    10_000,
    Math.max(base.shows + addedShows, incoming.shows),
  );
  const retained = trimHistory(
    confirmHistory(history, incoming.showHistory) ?? [],
  );
  const confirmationChanged = retained.some(
    (entry) =>
      entry.confirmed &&
      !base.showHistory?.find((prior) => prior.id === entry.id)?.confirmed,
  );
  const lastShow =
    base.lastShow && retained.some((entry) => entry.id === base.lastShow?.id)
      ? base.lastShow
      : retained.at(-1);
  const skillIncrease = TRICKS.reduce(
    (sum, trick) =>
      sum +
      Math.max(
        0,
        skills[trick] - Math.max(base.skills[trick], incoming.skills[trick]),
      ),
    0,
  );
  const merged: PetTraining = {
    ...base,
    bond: Math.min(
      100,
      Math.max(base.bond, incoming.bond) +
        skillIncrease +
        Math.max(0, shows - Math.max(base.shows, incoming.shows)),
    ),
    skills,
    lastPractice: Math.max(base.lastPractice, incoming.lastPractice),
    bestShow: Math.max(base.bestShow, incoming.bestShow),
    shows,
    ...(Object.keys(practiceIds).length ? { practiceIds } : {}),
    ...(retained.length ? { showHistory: retained } : {}),
    ...(lastShow
      ? { lastShow: { id: lastShow.id, score: lastShow.score } }
      : {}),
  };
  return !changed &&
    addedShows === 0 &&
    !confirmationChanged &&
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
  T extends {
    kind: string;
    adoptedAt: number;
    training: PetTraining;
    accessory?: PetAccessory | null;
  },
>(
  base: T | null,
  incoming: T | null,
  known?: (id: string) => boolean,
): T | null {
  if (!base) return incoming;
  if (
    !incoming ||
    base.kind !== incoming.kind ||
    base.adoptedAt !== incoming.adoptedAt
  )
    return base;
  const training = mergePetTraining(base.training, incoming.training, known);
  const accessory =
    base.accessory === undefined ? incoming.accessory : base.accessory;
  return training === base.training && accessory === base.accessory
    ? base
    : { ...base, training, ...(accessory !== undefined ? { accessory } : {}) };
}

/** Keep the cloud adoption and its receipts, and the current player's ordinary
 * pet edits when the adoption matches. Then replay even an old unaccepted ID. */
export function mergeUploadedPet<
  T extends {
    kind: string;
    adoptedAt: number;
    training: PetTraining;
    accessory?: PetAccessory | null;
  },
>(
  stored: T | null,
  incoming: T | null,
  known: (id: string) => boolean,
): T | null {
  if (!stored) return incoming;
  if (
    !incoming ||
    incoming.kind !== stored.kind ||
    incoming.adoptedAt !== stored.adoptedAt
  )
    return stored;
  const training = mergePetTraining(stored.training, incoming.training, known);
  const accessory =
    incoming.accessory === undefined ? stored.accessory : incoming.accessory;
  return {
    ...incoming,
    training,
    ...(accessory !== undefined ? { accessory } : {}),
  };
}
