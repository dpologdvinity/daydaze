// Patrol shifts: a seed picks eight different calls, judging is exact, and any
// outcome the player can reach settles as a valid paid shift.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_TIP, ORDER_POINTS, TICKETS } from "../economy/orders.ts";
import { NO_SHIFTS, PASSING_ORDERS, settleShift } from "../economy/shifts.ts";
import {
  ACTIONS,
  SITUATIONS,
  judge,
  patrolCalls,
  prizeScore,
  shiftResult,
  type Action,
} from "./patrol.ts";

test("a shift is eight different calls, the same for the same seed", () => {
  const calls = patrolCalls(7);
  assert.equal(calls.length, TICKETS);
  assert.equal(new Set(calls.map((c) => c.id)).size, TICKETS);
  assert.deepEqual(patrolCalls(7), calls);
  assert.notDeepEqual(
    patrolCalls(7).map((c) => c.id),
    patrolCalls(8).map((c) => c.id),
  );
});

test("every situation is well formed and never violent", () => {
  assert.ok(SITUATIONS.length >= TICKETS);
  assert.equal(new Set(SITUATIONS.map((s) => s.id)).size, SITUATIONS.length);
  for (const s of SITUATIONS) {
    assert.ok(ACTIONS.includes(s.right), s.id);
    assert.ok(Number.isInteger(s.thanks) && s.thanks >= 0, s.id);
    assert.ok(s.thanks <= MAX_TIP, s.id);
    assert.doesNotMatch(
      s.text,
      /\b(gun|shoot|taser|weapon|fight|punch|knife|bleed)/i,
      s.id,
    );
  }
  // every action is the right one somewhere, so no button is a safe guess
  for (const a of ACTIONS)
    assert.ok(
      SITUATIONS.some((s) => s.right === a),
      a,
    );
});

test("no single button passes a shift, whatever the seed", () => {
  for (let seed = 0; seed < 500; seed++)
    for (const a of ACTIONS)
      assert.ok(
        patrolCalls(seed).filter((c) => c.right === a).length < PASSING_ORDERS,
        `${a} on seed ${seed}`,
      );
});

test("only the right action is right, and only it earns thanks", () => {
  const call = SITUATIONS.find((s) => s.thanks > 0);
  assert.ok(call);
  assert.deepEqual(judge(call, call.right), {
    right: true,
    thanks: call.thanks,
  });
  for (const a of ACTIONS.filter((x: Action) => x !== call.right))
    assert.deepEqual(judge(call, a), { right: false, thanks: 0 });
});

test("a whole shift settles for the best and the worst patrol", () => {
  const calls = patrolCalls(3);
  const best = shiftResult(calls.map((c) => judge(c, c.right)));
  const worst = shiftResult(
    calls.map((c) => judge(c, ACTIONS.find((a) => a !== c.right) ?? "warn")),
  );
  assert.equal(best.right, TICKETS);
  assert.deepEqual(worst, { right: 0, tips: 0 });
  assert.equal(prizeScore(worst), 0);
  assert.equal(prizeScore(best), TICKETS * ORDER_POINTS + best.tips);
  const paid = settleShift(NO_SHIFTS, "barista", best, 1);
  assert.ok(paid.coins > 0);
  assert.equal(paid.shifts.worked.barista, 1);
  const failed = settleShift(NO_SHIFTS, "barista", worst, 1);
  assert.equal(failed.shifts.worked.barista, undefined);
  assert.ok(PASSING_ORDERS > 0);
});

test("an unfinished patrol cannot be reported as a shift", () => {
  const calls = patrolCalls(3);
  const four = calls.slice(0, PASSING_ORDERS).map((c) => judge(c, c.right));
  assert.throws(() => shiftResult(four), RangeError);
  assert.throws(() => shiftResult([]), RangeError);
});
