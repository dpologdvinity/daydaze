// Normal editor controls, accessible keyboard placement, private saving and
// profile isolation. The actual painting is shared with the 3D wall renderer.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import { writeMuralSlot } from "../../../../game/hobbies/murals.ts";

const mark = { shape: "star", paint: 2, size: 2, turn: 0, x: 4, y: 3 };

describe("MuralPanel", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let react: typeof import("react");
  let Panel: (typeof import("./MuralPanel.tsx"))["MuralPanel"];
  let desk: (typeof import("./muralDesk.ts"))["muralDesk"];
  let apply: (typeof import("./muralDesk.ts"))["applyMuralAction"];
  let original: PropertyDescriptor | undefined;
  const draws: string[] = [];
  before(async () => {
    restore = installDom();
    original = Object.getOwnPropertyDescriptor(
      window.HTMLCanvasElement.prototype,
      "getContext",
    );
    Object.defineProperty(window.HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: () => ({
        save: () => {},
        restore: () => {},
        beginPath: () => {},
        rect: () => {},
        clip: () => draws.push("clip"),
        fillRect: () => {},
        moveTo: () => {},
        lineTo: () => {},
        closePath: () => {},
        fill: () => draws.push("fill"),
      }),
    });
    react = await import("react");
    rtl = await import("@testing-library/react");
    ({ MuralPanel: Panel } = await import("./MuralPanel.tsx"));
    ({ muralDesk: desk, applyMuralAction: apply } =
      await import("./muralDesk.ts"));
  });
  afterEach(() => {
    rtl.cleanup();
    desk.set({ owner: "", portfolio: undefined, commit: null });
    draws.length = 0;
  });
  after(() => {
    if (original)
      Object.defineProperty(
        window.HTMLCanvasElement.prototype,
        "getContext",
        original,
      );
    restore();
  });

  function mount() {
    desk.set({
      owner: "artist",
      portfolio: undefined,
      commit: (owner, action) => {
        if (owner !== desk.get().owner) return null;
        const portfolio = apply(desk.get().portfolio, action);
        if (portfolio) desk.set({ portfolio });
        return portfolio;
      },
    });
    return rtl.render(react.createElement(Panel));
  }

  test("place stencils with pointer and keyboard, undo/redo, save and display", () => {
    const ui = mount();
    const cell = ui.getByRole("button", { name: "Column 1, row 1" });
    rtl.fireEvent.click(cell);
    assert.match(ui.getByText(/1 \/ 48 layers/).textContent ?? "", /1/);
    rtl.fireEvent.keyDown(cell, { key: "ArrowRight" });
    const next = ui.getByRole("button", { name: "Column 2, row 1" });
    assert.equal(document.activeElement, next);
    rtl.fireEvent.keyDown(next, { key: "ArrowDown" });
    const below = ui.getByRole("button", { name: "Column 2, row 2" });
    assert.equal(document.activeElement, below);
    rtl.fireEvent.keyDown(below, { key: "ArrowLeft" });
    const left = ui.getByRole("button", { name: "Column 1, row 2" });
    rtl.fireEvent.keyDown(left, { key: "ArrowUp" });
    assert.equal(document.activeElement, cell);
    rtl.fireEvent.keyDown(cell, { key: "Enter" });
    rtl.fireEvent.click(ui.getByRole("button", { name: "Leaf" }));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Paint #3fe0d0" }));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Large" }));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Rotate stencil" }));
    rtl.fireEvent.click(next);
    rtl.fireEvent.click(ui.getByRole("button", { name: "Undo" }));
    assert.ok(ui.getByText("1 / 48 layers"));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Redo" }));
    assert.ok(ui.getByText("2 / 48 layers"));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Midnight" }));
    assert.match(ui.getByRole("status").textContent ?? "", /Save or reload/);
    rtl.fireEvent.click(ui.getByRole("button", { name: "Save private mural" }));
    assert.match(
      ui.getByRole("status").textContent ?? "",
      /Saved and displayed/,
    );
    assert.equal(desk.get().portfolio?.slots.sunrise?.marks?.length, 2);
    assert.equal(desk.get().portfolio?.wall?.slot, "sunrise");
    assert.ok(draws.includes("fill") && draws.includes("clip"));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Hide private wall" }));
    assert.equal(desk.get().portfolio?.wall?.slot, null);
    rtl.fireEvent.click(
      ui.getByRole("button", { name: "Display saved mural" }),
    );
    assert.equal(desk.get().portfolio?.wall?.slot, "sunrise");
    rtl.fireEvent.click(ui.getByRole("button", { name: "Remove saved mural" }));
    assert.equal(desk.get().portfolio?.slots.sunrise?.marks, null);
  });

  test("a stale slot cannot be overwritten; changing profiles discards the draft", () => {
    const ui = mount();
    rtl.fireEvent.click(ui.getByRole("button", { name: "Column 3, row 3" }));
    const remote = writeMuralSlot(
      undefined,
      "sunrise",
      [mark],
      undefined,
      "remote",
    );
    assert.ok(remote);
    react.act(() => desk.set({ portfolio: remote }));
    assert.match(
      ui.getByRole("status").textContent ?? "",
      /Another saved version/,
    );
    assert.equal(
      ui
        .getByRole("button", { name: "Save private mural" })
        .hasAttribute("disabled"),
      true,
    );
    rtl.fireEvent.click(
      ui.getByRole("button", { name: "Reload saved canvas" }),
    );
    assert.ok(ui.getByText("1 / 48 layers"));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Blank draft" }));
    assert.ok(ui.getByText("0 / 48 layers"));
    react.act(() => desk.set({ owner: "other", portfolio: undefined }));
    assert.ok(ui.getByText("0 / 48 layers"));
    assert.equal(
      ui.queryByRole("button", { name: "Display saved mural" }),
      null,
    );
  });

  test("a refused write leaves the draft intact and announces the conflict", () => {
    const ui = mount();
    rtl.fireEvent.click(ui.getByRole("button", { name: "Column 1, row 1" }));
    react.act(() => desk.set({ commit: () => null }));
    rtl.fireEvent.click(ui.getByRole("button", { name: "Save private mural" }));
    assert.match(ui.getByRole("status").textContent ?? "", /could be saved/);
    assert.ok(ui.getByText("1 / 48 layers"));
    assert.equal(desk.get().portfolio, undefined);
  });
});
