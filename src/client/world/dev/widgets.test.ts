// Component test for the dev panel's CopyButton: click copies, flashes
// "Copied", and an empty or failing copy leaves the label alone.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type Widgets = typeof import("./widgets.tsx");

// A suite, not top-level hooks: with test isolation off, root hooks wrap every
// file in the run and would leave the DOM globals set for the other tests.
describe("CopyButton", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let widgets: Widgets;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    widgets = await import("./widgets.tsx");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  /** Replace `navigator.clipboard` with a stub that records its writes. */
  function stubClipboard(fails = false): string[] {
    const writes: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: (t: string) => {
          writes.push(t);
          return fails
            ? Promise.reject(new Error("denied"))
            : Promise.resolve();
        },
      },
      configurable: true,
    });
    return writes;
  }

  test("copies the text and flashes Copied", async () => {
    const writes = stubClipboard();
    const view = rtl.render(
      h(widgets.CopyButton, { label: "Copy", getText: () => "hello" }),
    );
    // Query the render container, not `rtl.screen`: under `--test-isolation=none`,
    // `screen` stays bound to the first test file's jsdom document.body.
    rtl.fireEvent.click(view.getByRole("button", { name: "Copy" }));
    await rtl.waitFor(() => view.getByRole("button", { name: "Copied" }));
    assert.deepEqual(writes, ["hello"]);
  });

  test("ignores empty text", () => {
    const writes = stubClipboard();
    const view = rtl.render(
      h(widgets.CopyButton, { label: "Copy", getText: () => "" }),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Copy" }));
    assert.deepEqual(writes, []);
  });

  test("keeps its label when the clipboard rejects", async () => {
    stubClipboard(true);
    const view = rtl.render(
      h(widgets.CopyButton, { label: "Copy", getText: () => "x" }),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Copy" }));
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(view.getByRole("button", { name: "Copy" }));
  });

  test("SliderRow disables its range input only when asked (#1818)", () => {
    const render = (disabled?: boolean) =>
      rtl.render(
        h(widgets.SliderRow, {
          label: "Exposure",
          min: 0,
          max: 3,
          step: 0.05,
          value: 1,
          // exactOptionalPropertyTypes: omit the key rather than pass undefined
          ...(disabled === undefined ? {} : { disabled }),
          onChange: () => {},
        }),
      );
    const off = render(true);
    assert.equal(off.container.querySelector("input")?.disabled, true);
    off.unmount();
    const on = render();
    assert.equal(on.container.querySelector("input")?.disabled, false);
  });
});
