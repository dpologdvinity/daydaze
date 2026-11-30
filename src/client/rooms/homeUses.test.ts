// The apartment's use clip: an older timer never clears a newer clip, and
// leaving the flat voids any timer that is still running.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { homeUse, playClip, resetHome } from "./homeUses.ts";

test("an older timer does not clear a newer clip of the same kind", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    resetHome();
    playClip("interact", 1);
    mock.timers.tick(500);
    playClip("interact", 1);
    // the first clip's timer fires here: the second must keep playing
    mock.timers.tick(500);
    assert.equal(homeUse.get().clip, "interact");
    mock.timers.tick(500);
    assert.equal(homeUse.get().clip, null);
  } finally {
    mock.timers.reset();
  }
});

test("resetting the flat voids a running clip's timer and turns everything on", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    homeUse.set({ off: ["lamp@1,1"] });
    playClip("stir", 2);
    resetHome();
    assert.deepEqual(homeUse.get().off, []);
    assert.equal(homeUse.get().clip, null);
    // a new visit's clip is not cleared by the old timer
    playClip("interact", 2);
    mock.timers.tick(2000 - 1);
    assert.equal(homeUse.get().clip, "interact");
  } finally {
    mock.timers.reset();
  }
});
