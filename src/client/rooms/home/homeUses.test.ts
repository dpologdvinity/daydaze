// The apartment's use state: switches, per-kind counters, carried piece,
// clip timers, and the useHomeClip hook handoff.
import { after, afterEach, before, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { installDom } from "../../test-dom.ts";
import { gameClip } from "../shared/game3d/gameClip.ts";
import {
  carrying,
  flip,
  homeUse,
  nextCount,
  playClip,
  resetHome,
} from "./homeUses.ts";

type Rtl = typeof import("@testing-library/react");
type HomeUsesMod = typeof import("./homeUses.ts");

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

test("resetting the flat voids a running clip's timer, clears carrying, and turns everything on", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    homeUse.set({ off: ["lamp@1,1"] });
    carrying.set({ key: "mug@2,2" });
    playClip("stir", 2);
    resetHome();
    assert.deepEqual(homeUse.get().off, []);
    assert.equal(homeUse.get().clip, null);
    assert.equal(carrying.get().key, null);
    // a new visit's clip is not cleared by the old timer
    playClip("interact", 2);
    mock.timers.tick(2000 - 1);
    assert.equal(homeUse.get().clip, "interact");
  } finally {
    mock.timers.reset();
  }
});

test("flip toggles individual pieces on and off without disturbing others", () => {
  resetHome();
  flip("lamp@1,1");
  flip("tv@2,3");
  assert.deepEqual(homeUse.get().off, ["lamp@1,1", "tv@2,3"]);
  flip("lamp@1,1");
  assert.deepEqual(homeUse.get().off, ["tv@2,3"]);
  resetHome();
});

test("nextCount increments each kind independently starting from zero", () => {
  homeUse.set({ counts: { snack: 0, meal: 0, wash: 0 } });
  assert.equal(nextCount("snack"), 0);
  assert.equal(nextCount("snack"), 1);
  assert.equal(nextCount("meal"), 0);
  assert.equal(nextCount("wash"), 0);
  assert.equal(nextCount("wash"), 1);
  assert.deepEqual(homeUse.get().counts, { snack: 2, meal: 1, wash: 2 });
});

describe("useHomeClip", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let homeUsesMod: HomeUsesMod;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    homeUsesMod = await import("./homeUses.ts");
  });
  after(() => {
    resetHome();
    gameClip.set({ move: null, by: null });
    restoreDom();
  });
  afterEach(() => {
    rtl.cleanup();
    resetHome();
    gameClip.set({ move: null, by: null });
  });

  test("forwards the active home clip to gameClip and releases it on reset or unmount", () => {
    function ClipBridge({ by }: { by: string }) {
      homeUsesMod.useHomeClip(by);
      return null;
    }

    const view = rtl.render(h(ClipBridge, { by: "apartment" }));
    assert.deepEqual(gameClip.get(), { move: null, by: null });

    rtl.act(() => homeUse.set({ clip: "stir" }));
    assert.deepEqual(gameClip.get(), { move: "stir", by: "apartment" });

    rtl.act(() => resetHome());
    assert.deepEqual(gameClip.get(), { move: null, by: null });

    rtl.act(() => homeUse.set({ clip: "interact" }));
    assert.deepEqual(gameClip.get(), { move: "interact", by: "apartment" });

    view.unmount();
    assert.deepEqual(gameClip.get(), { move: null, by: null });
  });
});
