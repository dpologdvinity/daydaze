// Error isolation test for RoomPanel and LazyPanel: a rejected lazy chunk
// renders the reload card for that panel alone without tripping the parent
// boundary or unmounting sibling content.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type BoundaryMod = typeof import("../hud/ReloadBoundary.tsx");
type ReactMod = typeof import("react");

describe("LazyPanel isolates failed chunk loads", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let boundary: BoundaryMod;
  let react: ReactMod;
  let origConsoleError: typeof console.error;

  before(async () => {
    restoreDom = installDom();
    react = await import("react");
    rtl = await import("@testing-library/react");
    boundary = await import("../hud/ReloadBoundary.tsx");
    origConsoleError = console.error;
    console.error = () => {};
  });

  after(() => {
    console.error = origConsoleError;
    restoreDom();
  });

  afterEach(() => rtl.cleanup());

  test("failed lazy panel shows its own reload card while sibling stays mounted", async () => {
    const h = react.createElement;
    const Broken = react.lazy(() =>
      Promise.reject(new Error("chunk failed to load")),
    );

    const view = rtl.render(
      h(boundary.ReloadBoundary, {
        children: [
          h(
            "div",
            { key: "world", "data-testid": "game-world" },
            "World alive",
          ),
          h(boundary.LazyPanel, { key: "panel", children: h(Broken) }),
        ],
      }),
    );

    await rtl.waitFor(() => {
      assert.ok(view.getByRole("alert"));
    });
    assert.ok(view.getByTestId("game-world"));
    assert.equal(view.getByTestId("game-world").textContent, "World alive");
    assert.equal(view.getAllByRole("alert").length, 1);
    const reload = view.getByRole("button", { name: "Reload" });
    let reloaded = false;
    const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: {
        reload: () => {
          reloaded = true;
        },
      },
    });
    try {
      rtl.fireEvent.click(reload);
      assert.equal(reloaded, true);
    } finally {
      if (previous) Object.defineProperty(globalThis, "location", previous);
      else Reflect.deleteProperty(globalThis, "location");
    }
  });

  test("LazyPanel with onContinue exposes a Continue button on failure", async () => {
    const h = react.createElement;
    let continued = 0;
    const Broken = react.lazy(() =>
      Promise.reject(new Error("chunk failed to load")),
    );

    const view = rtl.render(
      h(boundary.LazyPanel, {
        onContinue: () => {
          continued++;
        },
        children: h(Broken),
      }),
    );

    await rtl.waitFor(() => {
      assert.ok(view.getByRole("button", { name: "Continue" }));
    });
    rtl.fireEvent.click(view.getByRole("button", { name: "Continue" }));
    assert.equal(continued, 1);
  });

  test("a critical heading survives a pending or failed venue chunk without duplication", async () => {
    const h = react.createElement;
    let resolveVenue: (() => void) | undefined;
    const Venue = react.lazy(
      () =>
        new Promise<{ default: () => ReturnType<typeof h> }>((resolve) => {
          resolveVenue = () =>
            resolve({ default: () => h("h1", null, "Water Park") });
        }),
    );
    const title = h("h1", null, "Water Park");
    const loading = rtl.render(
      h(boundary.LazyPanel, { fallback: title, children: h(Venue) }),
    );
    assert.equal(
      loading.getByRole("heading", { level: 1 }).textContent,
      "Water Park",
    );
    assert.ok(resolveVenue);
    await rtl.act(async () => resolveVenue?.());
    assert.equal(loading.getAllByRole("heading", { level: 1 }).length, 1);
    loading.unmount();

    const Broken = react.lazy(() =>
      Promise.reject(new Error("venue chunk failed")),
    );
    const failed = rtl.render(
      h(boundary.LazyPanel, { fallback: title, children: h(Broken) }),
    );
    await rtl.waitFor(() => assert.ok(failed.getByRole("alert")));
    assert.equal(
      failed.getByRole("heading", { level: 1 }).textContent,
      "Water Park",
    );
  });
});
