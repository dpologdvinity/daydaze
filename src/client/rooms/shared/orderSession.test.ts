// Service hours apply to new shifts, with an exception for an admitted match.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setDevHour } from "../../city/daylight.ts";
import { answerCook, cookOff } from "../../net/cookOff.ts";
import { cookOffSession as session } from "../food/cookOffSession.ts";

test("a cook-off accepted before closing can start after closing", (t) => {
  t.after(() => {
    setDevHour(null);
    session.leave();
    cookOff.set({ invite: null, match: null, note: "" });
  });
  setDevHour(22.9);
  // The relay recorded an accepted match during the service window.
  cookOff.set({
    match: { id: "rival", name: "Rival", seed: 42, theirs: null },
  });
  setDevHour(23);
  session.start(100, 10);
  assert.equal(session.store.get().on, false);
  session.start(100, 42);
  assert.equal(session.store.get().on, true);
  assert.equal(session.store.get().shift.seed, 42);
  session.leave();
  cookOff.set({ match: null });
  session.start(100, 42);
  assert.equal(session.store.get().on, false);
  cookOff.set({ invite: { id: "rival", name: "Rival", seed: 43 } });
  answerCook(true);
  assert.equal(cookOff.get().match, null);
  assert.equal(cookOff.get().invite, null);
});
