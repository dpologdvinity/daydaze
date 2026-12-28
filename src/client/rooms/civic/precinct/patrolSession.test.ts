// Patrol sessions settle once and leave enough time between consecutive shifts
// for the server's shift cooldown, even if every call is answered immediately.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SHIFT_GAP_MS } from "../../../../../server/src/progressCore.ts";
import { shiftDesk } from "../../../ui/state/shiftDesk.ts";
import { patrolSession } from "./patrolSession.ts";

test("back-to-back patrols wait for the server shift gap before restarting", () => {
  patrolSession.leave();
  patrolSession.start(7, 0);
  for (const call of patrolSession.store.get().calls)
    patrolSession.act(call.right, 100);
  assert.equal(shiftDesk.get().pending?.job, "patrol");
  const first = shiftDesk.get().pending;
  patrolSession.act("warn", 101);
  assert.equal(shiftDesk.get().pending, first, "completion settles once");
  patrolSession.leave();
  patrolSession.start(8, 100 + SHIFT_GAP_MS - 1);
  assert.equal(patrolSession.store.get().on, false);
  patrolSession.start(8, 100 + SHIFT_GAP_MS);
  assert.equal(patrolSession.store.get().on, true);
  for (const call of patrolSession.store.get().calls)
    patrolSession.act(call.right, 100 + SHIFT_GAP_MS);
  assert.notEqual(shiftDesk.get().pending, first);
  patrolSession.leave();
  shiftDesk.set({ pending: null, slip: null });
});
