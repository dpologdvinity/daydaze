// Receipt-window helpers: pending receipts are never dropped by trimming.
import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmHistory,
  type HobbyReceipt,
  historyFull,
  HOBBY_HISTORY_LIMIT,
  trimHistory,
} from "./hobbyHistory.ts";

test("an empty or unbound history is never full", () => {
  assert.equal(historyFull(undefined, true), false);
  assert.equal(historyFull([], true), false);
  const pending = Array.from({ length: HOBBY_HISTORY_LIMIT }, (_, i) => ({
    id: `p${i}`,
    sequence: i + 1,
    accountPending: true as const,
  }));
  assert.equal(historyFull(pending, false), false);
  assert.equal(historyFull(pending, true), true);
});

test("trimming keeps pending receipts and the newest settled ones in order", () => {
  const settled = Array.from({ length: HOBBY_HISTORY_LIMIT + 5 }, (_, i) => ({
    id: `s${i}`,
    sequence: i + 2,
  }));
  const waiting = { id: "w", sequence: 1, accountPending: true as const };
  const trimmed = trimHistory([waiting, ...settled]);
  assert.equal(trimmed.length, HOBBY_HISTORY_LIMIT + 1);
  assert.equal(trimmed[0], waiting);
  assert.equal(trimHistory([waiting]).length, 1);
});

test("confirming history needs both sides and changes only matching receipts", () => {
  const history: HobbyReceipt[] = [
    { id: "a", sequence: 1, accountPending: true },
  ];
  assert.equal(confirmHistory(undefined, history), undefined);
  assert.equal(confirmHistory(history), history);
  assert.equal(
    confirmHistory(history, [{ id: "b", sequence: 1, confirmed: true }]),
    history,
  );
  const done = confirmHistory(history, [
    { id: "a", sequence: 1, confirmed: true },
  ]);
  assert.equal(done?.[0]?.confirmed, true);
});
