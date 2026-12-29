// Recent hobby completion receipts stay in the save until the account confirms
// them (progression/hobbyMilestones.ts merges them across tabs and devices,
// src/net/client/progressSync.ts uploads them). This file only trims and
// confirms the list. Prefer removing confirmed or locally paid guest receipts
// when trimming. Pure.

/** How many recent receipts (not awaiting the account) a save keeps. */
export const HOBBY_HISTORY_LIMIT = 128;
/** The most account-pending receipts kept, so an offline tab cannot grow a save forever. */
const MAX_PENDING_HISTORY = 512;
/** The longest a merged history can be: all pending plus the recent window. */
export const MAX_MERGED_HISTORY = MAX_PENDING_HISTORY + HOBBY_HISTORY_LIMIT;

/** One completion receipt. `sequence` rises with each new receipt (the order
 * they happened); `confirmed` means the account has recorded it;
 * `accountPending` means it was earned signed in and still awaits that. */
export type HobbyReceipt = {
  id: string;
  sequence: number;
  confirmed?: true;
  accountPending?: true;
};

// Awaiting the account: must not be trimmed away before it is confirmed.
const pending = (entry: HobbyReceipt) =>
  entry.accountPending && !entry.confirmed;

/** Whether a signed-in save already holds the most pending receipts it may; the
 * caller then holds off recording another until some are confirmed. */
export function historyFull(
  history: readonly HobbyReceipt[] | undefined,
  accountBound: boolean,
): boolean {
  return (
    accountBound &&
    (history?.filter(pending).length ?? 0) >= HOBBY_HISTORY_LIMIT
  );
}

/** Keep pending completions even when independent sessions contribute more
 * receipts than the recent-history window. */
export function trimHistory<T extends HobbyReceipt>(history: T[]): T[] {
  if (history.length <= HOBBY_HISTORY_LIMIT) return history;
  const waiting = history.filter(pending).slice(-MAX_PENDING_HISTORY);
  const recent = history
    .filter((entry) => !pending(entry))
    .slice(-HOBBY_HISTORY_LIMIT);
  return [...waiting, ...recent].sort((a, b) => a.sequence - b.sequence);
}

/** The sequence at or below which settled receipts are expired: one less than
 * the oldest settled receipt (or the oldest of all when every one is pending),
 * never negative. `sequence` comes back unchanged for an empty history. */
export function historyCheckpoint(
  sequence: number,
  history: readonly HobbyReceipt[] | undefined,
): number {
  if (!history?.length) return sequence;
  const recent = history.filter((entry) => !pending(entry));
  const window = recent.length ? recent : history;
  return Math.max(0, Math.min(...window.map((entry) => entry.sequence)) - 1);
}

/** Whether a receipt is settled and at or below the checkpoint. */
export function expiredReceipt(
  entry: HobbyReceipt,
  checkpoint: number,
): boolean {
  return !pending(entry) && entry.sequence <= checkpoint;
}

/** Marks as confirmed every receipt whose id the `confirmed` list (default: the
 * history itself) holds as confirmed. Returns the same array when nothing
 * changed. */
export function confirmHistory<T extends HobbyReceipt>(
  history: T[] | undefined,
  confirmed: readonly HobbyReceipt[] | undefined = history,
): T[] | undefined {
  if (!history || !confirmed) return history;
  const ids = new Set(
    confirmed.filter((entry) => entry.confirmed).map((entry) => entry.id),
  );
  let changed = false;
  const next = history.map((entry) => {
    if (entry.confirmed || !ids.has(entry.id)) return entry;
    changed = true;
    return { ...entry, confirmed: true as const };
  });
  return changed ? trimHistory(next) : history;
}

/** Marks every receipt confirmed (the account accepted the whole upload);
 * the same array when all already were. */
export function confirmEveryReceipt<T extends HobbyReceipt>(
  history: T[] | undefined,
): T[] | undefined {
  return history?.some((entry) => !entry.confirmed)
    ? trimHistory(
        history.map((entry) => ({ ...entry, confirmed: true as const })),
      )
    : history;
}
