// Unit and hook tests for createStore: initial read, partial state merges,
// listener notification, unsubscription, and React rendering via `use`.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { createStore } from "./store.ts";

type Rtl = typeof import("@testing-library/react");

describe("createStore", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  test("get returns initial state and set merges partial updates", () => {
    const store = createStore({ count: 0, label: "idle" });
    assert.deepEqual(store.get(), { count: 0, label: "idle" });

    store.set({ count: 2 });
    assert.deepEqual(store.get(), { count: 2, label: "idle" });
  });

  test("use subscribes React components, re-renders on set, and unsubscribes", () => {
    const store = createStore({ count: 1, tag: "a" });
    function View() {
      const { count, tag } = store.use();
      return h("span", null, `${tag}:${count}`);
    }

    const view = rtl.render(h(View));
    assert.equal(view.container.textContent, "a:1");

    rtl.act(() => {
      store.set({ count: 4 });
    });
    assert.equal(view.container.textContent, "a:4");

    view.unmount();
    // Updating after unmount must stay safe with no remaining listener.
    store.set({ count: 5 });
    assert.equal(store.get().count, 5);
  });
});
