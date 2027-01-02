// Bounded local guest challenge receipts, separate from attendance. Account
// rewards require server settlement and never call this local claim helper.
import { earn } from "../../economy/wallet.ts";
import {
  CHALLENGE_KINDS,
  CHALLENGES,
  type ChallengeKind,
} from "./challengeKinds.ts";
import type { CompletedChallenge } from "./challenges.ts";

const HISTORY = 8;
export type ChallengeReceipt = Readonly<{
  slot: number;
  score: number;
  faults: number;
}>;
export type ChallengeJournal = Partial<
  Record<ChallengeKind, readonly ChallengeReceipt[]>
>;

function cleanReceipt(
  kind: ChallengeKind,
  value: unknown,
): ChallengeReceipt | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("slot" in value) ||
    !("score" in value) ||
    !("faults" in value)
  )
    return null;
  const { slot, score, faults } = value;
  if (
    typeof slot !== "number" ||
    !Number.isSafeInteger(slot) ||
    slot < 0 ||
    typeof score !== "number" ||
    !Number.isInteger(score) ||
    score > CHALLENGES[kind].maximumScore ||
    score < (kind === "flashmob" ? 4 : CHALLENGES[kind].maximumScore) ||
    typeof faults !== "number" ||
    !Number.isInteger(faults) ||
    faults < 0 ||
    faults > 2
  )
    return null;
  return { slot, score, faults };
}

/** Salvage valid recent claims, deduplicate and cap history per activity. */
export function cleanChallengeJournal(
  value: unknown,
): ChallengeJournal | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const journal: ChallengeJournal = {};
  for (const kind of CHALLENGE_KINDS) {
    const raw: unknown = Reflect.get(value, kind);
    if (!Array.isArray(raw)) continue;
    const entries: readonly unknown[] = raw;
    const unique = new Map<number, ChallengeReceipt>();
    for (const entry of entries) {
      const receipt = cleanReceipt(kind, entry);
      if (receipt && !unique.has(receipt.slot))
        unique.set(receipt.slot, receipt);
    }
    if (unique.size)
      journal[kind] = [...unique.values()]
        .sort((a, b) => b.slot - a.slot)
        .slice(0, HISTORY);
  }
  return Object.keys(journal).length ? journal : undefined;
}

/** Keep legacy saves' optional field absent when there are no valid receipts. */
export function challengeJournalFields(value: unknown): {
  cityChallenges?: ChallengeJournal;
} {
  const journal = cleanChallengeJournal(value);
  return journal ? { cityChallenges: journal } : {};
}

/** A current or older occurrence cannot earn a second completion reward. */
export function challengeClaimed(
  journal: ChallengeJournal | undefined,
  kind: ChallengeKind,
  slot: number,
): boolean {
  return (journal?.[kind]?.[0]?.slot ?? -1) >= slot;
}

/** Guest earning and its receipt land in the same functional save update. */
export function recordGuestChallenge<
  T extends { coins: number; cityChallenges?: ChallengeJournal },
>(save: T, run: CompletedChallenge): T {
  if (
    run.preview ||
    !run.qualified ||
    run.step !== CHALLENGES[run.kind].steps ||
    !(run.completedAt >= run.started && run.completedAt < run.deadline) ||
    challengeClaimed(save.cityChallenges, run.kind, run.slot)
  )
    return save;
  const receipt = cleanReceipt(run.kind, run);
  if (!receipt) return save;
  return {
    ...save,
    coins: earn(save.coins, CHALLENGES[run.kind].reward),
    cityChallenges: {
      ...save.cityChallenges,
      [run.kind]: [receipt, ...(save.cityChallenges?.[run.kind] ?? [])].slice(
        0,
        HISTORY,
      ),
    },
  };
}

/** Merge a same-profile local journal. Add only receipts absent from the
 * latest stored snapshot. An older pruned receipt cannot earn again. */
export function mergeChallengeJournal(
  stored?: ChallengeJournal,
  incoming?: ChallengeJournal,
): { journal: ChallengeJournal | undefined; coins: number } {
  let journal = stored,
    coins = 0;
  for (const kind of CHALLENGE_KINDS) {
    const existing = journal?.[kind] ?? [];
    const floor =
      existing.length >= HISTORY ? (existing.at(-1)?.slot ?? -1) : -1;
    const missing = (incoming?.[kind] ?? []).filter(
      (r) => r.slot > floor && !existing.some((e) => e.slot === r.slot),
    );
    if (!missing.length) continue;
    coins += missing.length * CHALLENGES[kind].reward;
    journal = {
      ...journal,
      [kind]: [...existing, ...missing]
        .sort((a, b) => b.slot - a.slot)
        .slice(0, HISTORY),
    };
  }
  return { journal, coins };
}
