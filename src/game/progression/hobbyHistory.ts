// Recent completion receipts stay in the save until the account confirms them.
// Prefer removing confirmed or locally paid guest receipts when trimming.
export const HOBBY_HISTORY_LIMIT = 128;
const MAX_PENDING_HISTORY = 512;
export const MAX_MERGED_HISTORY = MAX_PENDING_HISTORY + HOBBY_HISTORY_LIMIT;
export type HobbyReceipt = {
  id: string;
  sequence: number;
  confirmed?: true;
  accountPending?: true;
};

const pending = (entry: HobbyReceipt) =>
  entry.accountPending && !entry.confirmed;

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

export function historyCheckpoint(
  sequence: number,
  history: readonly HobbyReceipt[] | undefined,
): number {
  if (!history?.length) return sequence;
  const recent = history.filter((entry) => !pending(entry));
  const window = recent.length ? recent : history;
  return Math.max(0, Math.min(...window.map((entry) => entry.sequence)) - 1);
}

export function expiredReceipt(
  entry: HobbyReceipt,
  checkpoint: number,
): boolean {
  return !pending(entry) && entry.sequence <= checkpoint;
}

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

export function confirmEveryReceipt<T extends HobbyReceipt>(
  history: T[] | undefined,
): T[] | undefined {
  return history?.some((entry) => !entry.confirmed)
    ? trimHistory(
        history.map((entry) => ({ ...entry, confirmed: true as const })),
      )
    : history;
}
