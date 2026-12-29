// Hook tests for useEndOnUnmount: ensures deferred unmount cleanup survives
// StrictMode double-invoke, skips when a fresh instance remounts with the same
// callback before the microtask flushes, and keeps callbacks isolated.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";

type ReactMod = typeof import("react");
type Rtl = typeof import("@testing-library/react");
type UseNowMod = typeof import("./useNow.ts");

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => {
    queueMicrotask(() => queueMicrotask(resolve));
  });
}

describe("useEndOnUnmount", () => {
  let restoreDom: () => void;
  let react: ReactMod;
  let rtl: Rtl;
  let useNow: UseNowMod;

  before(async () => {
    restoreDom = installDom();
    react = await import("react");
    rtl = await import("@testing-library/react");
    useNow = await import("./useNow.ts");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  function Panel({
    end,
    sessionKey,
  }: {
    end: () => void;
    sessionKey?: object;
  }) {
    useNow.useEndOnUnmount(end, sessionKey);
    return null;
  }

  test("skips end() across StrictMode double-invoke and runs once on final unmount", async () => {
    let calls = 0;
    const end = () => {
      calls += 1;
    };
    const { unmount } = rtl.render(
      react.createElement(
        react.StrictMode,
        null,
        react.createElement(Panel, { end }),
      ),
    );
    await flushMicrotasks();
    assert.equal(calls, 0);

    unmount();
    await flushMicrotasks();
    assert.equal(calls, 1);
  });

  test("skips end() when a new instance sharing the callback mounts before the microtask flushes", async () => {
    let calls = 0;
    const end = () => {
      calls += 1;
    };
    const first = rtl.render(react.createElement(Panel, { end }));
    let second: ReturnType<Rtl["render"]> | undefined;
    rtl.act(() => {
      first.unmount();
      second = rtl.render(react.createElement(Panel, { end }));
    });
    await flushMicrotasks();
    assert.equal(calls, 0);

    second?.unmount();
    await flushMicrotasks();
    assert.equal(calls, 1);
  });

  test("calls end() once on a full unmount with no remount", async () => {
    let calls = 0;
    const end = () => {
      calls += 1;
    };
    const view = rtl.render(react.createElement(Panel, { end }));
    view.unmount();
    await flushMicrotasks();
    assert.equal(calls, 1);
  });

  test("calls end() once when unmounted, remounted, and unmounted again before the microtask flushes", async () => {
    let calls = 0;
    const end = () => {
      calls += 1;
    };
    const first = rtl.render(react.createElement(Panel, { end }));
    let second: ReturnType<Rtl["render"]> | undefined;
    rtl.act(() => {
      first.unmount();
      second = rtl.render(react.createElement(Panel, { end }));
    });
    rtl.act(() => {
      second?.unmount();
    });
    await flushMicrotasks();
    assert.equal(calls, 1);
  });

  test("keeps separate end callbacks independent", async () => {
    let firstCalls = 0;
    let secondCalls = 0;
    const endFirst = () => {
      firstCalls += 1;
    };
    const endSecond = () => {
      secondCalls += 1;
    };
    const first = rtl.render(react.createElement(Panel, { end: endFirst }));
    const second = rtl.render(react.createElement(Panel, { end: endSecond }));

    first.unmount();
    await flushMicrotasks();
    assert.equal(firstCalls, 1);
    assert.equal(secondCalls, 0);

    second.unmount();
    await flushMicrotasks();
    assert.equal(firstCalls, 1);
    assert.equal(secondCalls, 1);
  });

  test("skips end() while another mounted instance shares the same callback", async () => {
    let calls = 0;
    const end = () => {
      calls += 1;
    };
    const first = rtl.render(react.createElement(Panel, { end }));
    const second = rtl.render(react.createElement(Panel, { end }));

    second.unmount();
    await flushMicrotasks();
    assert.equal(calls, 0);

    first.unmount();
    await flushMicrotasks();
    assert.equal(calls, 1);
  });

  test("guards replacement instances with newly created callbacks sharing a session key", async () => {
    const sessionKey = {};
    let firstCalls = 0;
    let secondCalls = 0;
    const first = rtl.render(
      react.createElement(Panel, {
        end: () => {
          firstCalls += 1;
        },
        sessionKey,
      }),
    );
    let second: ReturnType<Rtl["render"]> | undefined;
    rtl.act(() => {
      first.unmount();
      second = rtl.render(
        react.createElement(Panel, {
          end: () => {
            secondCalls += 1;
          },
          sessionKey,
        }),
      );
    });
    await flushMicrotasks();
    assert.equal(firstCalls, 0);
    assert.equal(secondCalls, 0);

    second?.unmount();
    await flushMicrotasks();
    assert.equal(firstCalls, 0);
    assert.equal(secondCalls, 1);
  });

  test("does not invoke old or new end() when rerendering with a new callback", async () => {
    let firstCalls = 0;
    let secondCalls = 0;
    const firstEnd = () => {
      firstCalls += 1;
    };
    const secondEnd = () => {
      secondCalls += 1;
    };
    const view = rtl.render(react.createElement(Panel, { end: firstEnd }));
    view.rerender(react.createElement(Panel, { end: secondEnd }));
    await flushMicrotasks();
    assert.equal(firstCalls, 0);
    assert.equal(secondCalls, 0);

    view.unmount();
    await flushMicrotasks();
    assert.equal(firstCalls, 0);
    assert.equal(secondCalls, 1);
  });

  test("does not invoke old end() when rerendering with a new session key", async () => {
    const firstKey = {};
    const secondKey = {};
    let firstCalls = 0;
    let secondCalls = 0;
    const view = rtl.render(
      react.createElement(Panel, {
        end: () => {
          firstCalls += 1;
        },
        sessionKey: firstKey,
      }),
    );
    view.rerender(
      react.createElement(Panel, {
        end: () => {
          secondCalls += 1;
        },
        sessionKey: secondKey,
      }),
    );
    await flushMicrotasks();
    assert.equal(firstCalls, 0);
    assert.equal(secondCalls, 0);

    view.unmount();
    await flushMicrotasks();
    assert.equal(firstCalls, 0);
    assert.equal(secondCalls, 1);
  });
});

/** DOM classes `typing` tests with instanceof; installDom only sets window. */
const DOM_CLASSES = [
  "HTMLInputElement",
  "HTMLTextAreaElement",
  "HTMLSelectElement",
  "HTMLButtonElement",
  "HTMLElement",
] as const;

describe("useNow, typing and usePressKeys", () => {
  let restoreDom: () => void;
  let react: ReactMod;
  let rtl: Rtl;
  let mod: UseNowMod;
  let jump: typeof import("../../world/jump.ts");
  const frames = new Map<number, (t: number) => void>();
  let nextId = 1;

  before(async () => {
    restoreDom = installDom();
    react = await import("react");
    rtl = await import("@testing-library/react");
    mod = await import("./useNow.ts");
    jump = await import("../../world/jump.ts");
    // jsdom has no animation frames here: a manual queue the test steps by hand.
    for (const name of DOM_CLASSES)
      Reflect.set(globalThis, name, Reflect.get(window, name));
    for (const name of DOM_CLASSES)
      Reflect.set(globalThis, name, Reflect.get(window, name));
    Reflect.set(
      globalThis,
      "requestAnimationFrame",
      (cb: (t: number) => void) => {
        frames.set(nextId, cb);
        return nextId++;
      },
    );
    Reflect.set(globalThis, "cancelAnimationFrame", (id: number) => {
      frames.delete(id);
    });
  });
  after(() => {
    for (const name of DOM_CLASSES) Reflect.deleteProperty(globalThis, name);
    Reflect.deleteProperty(globalThis, "requestAnimationFrame");
    Reflect.deleteProperty(globalThis, "cancelAnimationFrame");
    restoreDom();
  });
  afterEach(() => {
    rtl.cleanup();
    frames.clear();
  });

  test("useNow follows animation frames while running and stops when not", () => {
    function Clock({ running }: { running: boolean }) {
      return react.createElement("p", null, String(mod.useNow(running)));
    }
    const view = rtl.render(react.createElement(Clock, { running: true }));
    const [[id, tick]] = [...frames];
    frames.delete(id);
    rtl.act(() => tick(4242));
    assert.equal(view.container.textContent, "4242");
    assert.equal(frames.size, 1, "the next frame is queued");
    view.rerender(react.createElement(Clock, { running: false }));
    assert.equal(frames.size, 0, "stopping cancels the frame");
  });

  test("typing is true only for text-entry controls", () => {
    const doc = window.document;
    assert.equal(mod.typing(doc.createElement("input")), true);
    assert.equal(mod.typing(doc.createElement("textarea")), true);
    assert.equal(mod.typing(doc.createElement("select")), true);
    const editable = doc.createElement("div");
    Object.defineProperty(editable, "isContentEditable", { value: true });
    assert.equal(mod.typing(editable), true);
    // jsdom has no isContentEditable, so a plain div is falsy rather than false.
    assert.ok(!mod.typing(doc.createElement("div")));
    assert.equal(mod.typing(null), false);
  });

  test("usePressKeys presses on Space or Enter, leaves on Escape, claims Space", () => {
    const presses: number[] = [];
    let leaves = 0;
    function Game({ active }: { active: boolean }) {
      mod.usePressKeys(
        active,
        (now) => presses.push(now),
        () => leaves++,
      );
      return react.createElement("button", null, "go");
    }
    const view = rtl.render(react.createElement(Game, { active: true }));
    assert.equal(jump.spaceClaimed(), true);
    const press = (
      init: KeyboardEventInit,
      target: Element = window.document.body,
    ) =>
      target.dispatchEvent(
        new window.KeyboardEvent("keydown", { bubbles: true, ...init }),
      );
    press({ code: "Space" });
    press({ code: "Enter" });
    assert.equal(presses.length, 2);
    // A focused button presses itself; modifiers and typing are ignored.
    press({ code: "Space" }, view.getByRole("button"));
    press({ code: "Space", ctrlKey: true });
    const input = window.document.body.appendChild(
      window.document.createElement("input"),
    );
    press({ code: "Space" }, input);
    press({ code: "KeyA" });
    assert.equal(presses.length, 2);
    press({ code: "Escape" });
    assert.equal(leaves, 1);
    view.rerender(react.createElement(Game, { active: false }));
    assert.equal(jump.spaceClaimed(), false);
    press({ code: "Space" });
    assert.equal(presses.length, 2);
  });
});
