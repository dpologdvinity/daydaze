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
