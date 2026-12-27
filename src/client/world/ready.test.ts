// The after-room-ready queue and scene-ready state: work runs once when the
// room shows, at once if it already shows, and after a fallback wait on pages
// with no room; useSceneReady follows transitions and cleans up on unmount.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, mock, test } from "node:test";
import { installDom } from "../test-dom.ts";
import { afterSceneReady, isSceneReady, setSceneReady } from "./ready.ts";

type Rtl = typeof import("@testing-library/react");
type ReadyMod = typeof import("./ready.ts");

test("work queued for after the room shows runs once, when it shows", () => {
  setSceneReady(false);
  assert.equal(isSceneReady(), false);
  let runs = 0;
  afterSceneReady(() => runs++, 60_000);
  assert.equal(runs, 0);
  // redundant false leaves queued work waiting
  setSceneReady(false);
  assert.equal(runs, 0);
  setSceneReady(true);
  assert.equal(isSceneReady(), true);
  assert.equal(runs, 1);
  setSceneReady(false);
  setSceneReady(true);
  assert.equal(runs, 1);
});

test("readying the room cancels the fallback timer and runs every queued task once", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    setSceneReady(false);
    let first = 0;
    let second = 0;
    afterSceneReady(() => first++, 50);
    afterSceneReady(() => second++, 50);
    setSceneReady(true);
    mock.timers.tick(100);
    assert.equal(first, 1);
    assert.equal(second, 1);
  } finally {
    mock.timers.reset();
  }
});

test("a room already showing runs it at once", () => {
  setSceneReady(true);
  let runs = 0;
  afterSceneReady(() => runs++, 60_000);
  assert.equal(runs, 1);
});

test("a page with no room (a lab) still runs it, after the fallback wait", async () => {
  setSceneReady(false);
  let runs = 0;
  afterSceneReady(() => runs++, 10);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(runs, 1);
  // and the room showing later doesn't run it again
  setSceneReady(true);
  assert.equal(runs, 1);
});

describe("useSceneReady", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let readyMod: ReadyMod;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    readyMod = await import("./ready.ts");
  });
  after(() => {
    setSceneReady(false);
    restoreDom();
  });
  afterEach(() => rtl.cleanup());

  test("tracks scene readiness changes and unsubscribes on unmount", () => {
    setSceneReady(false);
    let renders = 0;
    function Status() {
      renders++;
      return h("span", null, readyMod.useSceneReady() ? "ready" : "loading");
    }

    const view = rtl.render(h(Status));
    assert.equal(view.container.textContent, "loading");
    const afterMount = renders;

    // redundant update does not notify subscribers
    rtl.act(() => setSceneReady(false));
    assert.equal(renders, afterMount);

    rtl.act(() => setSceneReady(true));
    assert.equal(view.container.textContent, "ready");

    rtl.act(() => setSceneReady(false));
    assert.equal(view.container.textContent, "loading");

    const beforeUnmount = renders;
    view.unmount();
    rtl.act(() => setSceneReady(true));
    assert.equal(renders, beforeUnmount);
  });
});
