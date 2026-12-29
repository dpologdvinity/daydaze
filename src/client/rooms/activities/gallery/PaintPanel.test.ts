// Tests for hanging paintings in the gallery: rejected images and storage
// failures report distinct notes instead of blaming full storage every time.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type PaintPanelMod = typeof import("./PaintPanel.tsx");
type PaintingMod = typeof import("./painting.ts");

const VALID_PNG = "data:image/png;base64,iVBORw0KGgo=";

describe("PaintPanel hang messages", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let paintPanel: PaintPanelMod;
  let paintingMod: PaintingMod;
  let h: typeof import("react").createElement;
  let origLocalStorage: PropertyDescriptor | undefined;
  let origToDataURL: PropertyDescriptor | undefined;
  let origGetContext: PropertyDescriptor | undefined;

  function stubStorage(throws: boolean) {
    const data = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => {
          if (throws) throw new Error("QuotaExceededError");
          data.set(k, v);
        },
        removeItem: (k: string) => {
          data.delete(k);
        },
      },
      configurable: true,
    });
  }

  function stubCanvasData(value: string) {
    Object.defineProperty(window.HTMLCanvasElement.prototype, "toDataURL", {
      value: () => value,
      configurable: true,
    });
  }

  before(async () => {
    restoreDom = installDom();
    origLocalStorage = Object.getOwnPropertyDescriptor(
      globalThis,
      "localStorage",
    );
    origToDataURL = Object.getOwnPropertyDescriptor(
      window.HTMLCanvasElement.prototype,
      "toDataURL",
    );
    origGetContext = Object.getOwnPropertyDescriptor(
      window.HTMLCanvasElement.prototype,
      "getContext",
    );
    Object.defineProperty(window.HTMLCanvasElement.prototype, "getContext", {
      value: () => null,
      configurable: true,
    });
    stubStorage(false);
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    paintingMod = await import("./painting.ts");
    paintPanel = await import("./PaintPanel.tsx");
  });

  after(() => {
    if (origToDataURL) {
      Object.defineProperty(
        window.HTMLCanvasElement.prototype,
        "toDataURL",
        origToDataURL,
      );
    }
    if (origGetContext) {
      Object.defineProperty(
        window.HTMLCanvasElement.prototype,
        "getContext",
        origGetContext,
      );
    }
    if (origLocalStorage) {
      Object.defineProperty(globalThis, "localStorage", origLocalStorage);
    } else {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
    restoreDom();
  });

  afterEach(() => {
    rtl.cleanup();
    stubStorage(false);
    paintingMod.painting.set({ url: null, easel: false });
  });

  test("hangResult distinguishes invalid images, storage errors, and success", () => {
    assert.equal(paintingMod.hangResult("not-a-png"), "invalid");
    assert.equal(paintingMod.hang("not-a-png"), false);

    stubStorage(true);
    assert.equal(paintingMod.hangResult(VALID_PNG), "storage");
    assert.equal(paintingMod.hang(VALID_PNG), false);

    stubStorage(false);
    assert.equal(paintingMod.hangResult(VALID_PNG), "ok");
    assert.equal(paintingMod.hang(VALID_PNG), true);
  });

  test("rejected image note does not mention storage", () => {
    stubCanvasData("not-a-png");
    paintingMod.painting.set({ easel: true });
    const view = rtl.render(h(paintPanel.PaintPanel));
    rtl.fireEvent.click(view.getByRole("button", { name: "Hang it" }));
    const note = view.getByRole("status").textContent ?? "";
    assert.match(note, /could not be read/i);
    assert.doesNotMatch(note, /storage/i);
  });

  test("empty toDataURL note does not mention storage", () => {
    stubCanvasData("");
    paintingMod.painting.set({ easel: true });
    const view = rtl.render(h(paintPanel.PaintPanel));
    rtl.fireEvent.click(view.getByRole("button", { name: "Hang it" }));
    const note = view.getByRole("status").textContent ?? "";
    assert.match(note, /could not be read/i);
    assert.doesNotMatch(note, /storage/i);
  });

  test("storage error blames full storage and success confirms hanging", () => {
    stubCanvasData(VALID_PNG);
    stubStorage(true);
    paintingMod.painting.set({ easel: true });
    const view = rtl.render(h(paintPanel.PaintPanel));
    rtl.fireEvent.click(view.getByRole("button", { name: "Hang it" }));
    assert.match(
      view.getByRole("status").textContent ?? "",
      /storage is full/i,
    );

    stubStorage(false);
    rtl.fireEvent.click(view.getByRole("button", { name: "Hang it" }));
    assert.equal(
      view.getByRole("status").textContent,
      "Hung on the open wall.",
    );
  });
});
