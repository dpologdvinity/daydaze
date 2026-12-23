// Recent completion receipts stay in the save until the account confirms them.
// A full offline journal pauses new account completions instead of evicting
// a receipt that still needs to be settled. Guests keep the recent history.
export const HOBBY_HISTORY_LIMIT = 128;
export type HobbyReceipt = { id: string; sequence: number; confirmed?: true };

export function historyFull(
  history: readonly HobbyReceipt[] | undefined,
  accountBound: boolean,
): boolean {
  return (
    accountBound &&
    (history?.length ?? 0) >= HOBBY_HISTORY_LIMIT &&
    !history?.[0]?.confirmed
  );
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
  return changed ? next : history;
}

export function confirmEveryReceipt<T extends HobbyReceipt>(
  history: T[] | undefined,
): T[] | undefined {
  return history?.some((entry) => !entry.confirmed)
    ? history.map((entry) => ({ ...entry, confirmed: true as const }))
    : history;
}
