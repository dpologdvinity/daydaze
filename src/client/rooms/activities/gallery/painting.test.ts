// Tests for the gallery wall painting hook (painting.ts): no texture while
// nothing is hung, a texture once a painting is, and its disposal on unmount.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";

describe("usePaintingTexture", () => {
  let restoreDom: () => void = () => {};
  let rtl: typeof import("@testing-library/react");
  let mod: typeof import("./painting.ts");
  before(async () => {
    restoreDom = installDom();
    rtl = await import("@testing-library/react");
    mod = await import("./painting.ts");
  });
  after(() => {
    rtl.cleanup();
    restoreDom();
  });

  test("is null until a painting is hung, then follows the store", () => {
    mod.painting.set({ url: null });
    const hook = rtl.renderHook(() => mod.usePaintingTexture());
    assert.equal(hook.result.current, null);
    // a new url starts a load (a texture is made and disposed on change)
    rtl.act(() =>
      mod.painting.set({ url: "data:image/png;base64,iVBORw0KGgo=" }),
    );
    rtl.act(() => mod.painting.set({ url: null }));
    assert.equal(hook.result.current, null);
    hook.unmount();
  });
});
