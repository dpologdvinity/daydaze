// Component tests for PotteryPanel: shelf count in idle/done states, and the
// full-shelf replace-or-skip prompt that never destroys a pot without a tap.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, afterEach, before, describe, mock, test } from "node:test";
import {
  GLAZES,
  SHELF_CAP,
  TARGETS,
  scorePot,
  shapeClay,
  type FiredPot,
} from "../../../../game/minigames/pottery.ts";
import { potterBank } from "../../../../game/dialogue/potter.ts";
import { installDom } from "../../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type PanelMod = typeof import("./PotteryPanel.tsx");
type SessionMod = typeof import("./session.ts");

function makePot(
  target: keyof typeof TARGETS,
  glaze: string = GLAZES[0].color,
): FiredPot {
  const t = TARGETS[target];
  const clay = { left: [...t.radii], right: [...t.radii], height: t.height };
  return { clay, target, glaze, score: scorePot(clay, target).score };
}

function fullShelf(): FiredPot[] {
  return Array.from({ length: SHELF_CAP }, (_, i) =>
    makePot(
      (["bowl", "vase", "mug"] as const)[i % 3],
      GLAZES[i % GLAZES.length].color,
    ),
  );
}

describe("PotteryPanel shelf", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let panelMod: PanelMod;
  let session: SessionMod;
  let h: typeof import("react").createElement;

  before(async () => {
    registerHooks({
      load(url, context, nextLoad) {
        if (url.endsWith(".css")) {
          return { format: "module", source: "", shortCircuit: true };
        }
        return nextLoad(url, context);
      },
    });
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    panelMod = await import("./PotteryPanel.tsx");
    session = await import("./session.ts");
  });
  after(() => restoreDom());
  afterEach(() => {
    rtl.cleanup();
    session.pottery.set({
      phase: "idle",
      pots: [],
      saved: null,
      pendingPot: null,
      commit: null,
    });
  });

  test("shows shelf occupancy in idle and done states", () => {
    session.pottery.set({ phase: "idle", pots: [makePot("bowl")] });
    const view = rtl.render(h(panelMod.PotteryPanel));
    assert.match(view.container.textContent ?? "", /Shelf: 1\/8/);
    assert.ok(view.getByRole("button", { name: "Throw a pot" }));

    rtl.cleanup();
    const saved = makePot("mug", GLAZES[1].color);
    session.pottery.set({
      phase: "done",
      pots: [makePot("bowl"), saved],
      saved,
    });
    const doneView = rtl.render(h(panelMod.PotteryPanel));
    assert.match(doneView.container.textContent ?? "", /Fired! 100\/100/);
    assert.match(doneView.container.textContent ?? "", /Shelf: 2\/8/);
  });

  test("full shelf lists all 8 pots with Replace buttons and gallery guidance", async (t) => {
    // Exercise the authored variant that refers to the gallery desk.
    t.mock.method(Math, "random", () => 0.75);
    const shelf = fullShelf();
    const pending = makePot("vase", "#68b5a4");
    const commits: FiredPot[][] = [];
    session.pottery.set({
      phase: "full",
      pots: shelf,
      saved: shelf.at(-1) ?? null,
      pendingPot: pending,
      commit: (pots) => commits.push(pots),
    });

    const view = rtl.render(h(panelMod.PotteryPanel));
    await rtl.waitFor(() => {
      const nudge = view.getByRole("status").textContent ?? "";
      assert.ok(potterBank["action-shelf-full"]?.includes(nudge));
      assert.match(nudge, /gallery desk/i);
    });
    assert.match(view.container.textContent ?? "", /Shelf: 8\/8/);
    assert.match(view.container.textContent ?? "", /Sea glass vase, 100\/100/);
    assert.equal(view.queryByRole("button", { name: "Leave the wheel" }), null);

    for (let i = 1; i <= SHELF_CAP; i++) {
      assert.ok(
        view.getByRole("button", { name: new RegExp(`^Replace slot ${i} `) }),
      );
    }

    rtl.fireEvent.click(view.getByRole("button", { name: /^Replace slot 3 / }));
    assert.equal(commits.length, 1);
    assert.deepEqual(commits[0].at(-1), pending);
    assert.equal(session.pottery.get().phase, "done");
    assert.equal(session.pottery.get().pendingPot, null);
  });

  test("Don't keep this pot drops only the pending pot", () => {
    const shelf = fullShelf();
    const commits: FiredPot[][] = [];
    session.pottery.set({
      phase: "full",
      pots: shelf,
      saved: shelf.at(-1) ?? null,
      pendingPot: makePot("mug", "#b59aca"),
      commit: (pots) => commits.push(pots),
    });

    const view = rtl.render(h(panelMod.PotteryPanel));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Don't keep this pot" }),
    );
    assert.equal(commits.length, 0);
    assert.deepEqual(session.pottery.get().pots, shelf);
    assert.equal(session.pottery.get().phase, "idle");
    assert.equal(session.pottery.get().pendingPot, null);
  });

  test("falls back to Glazed when a pot carries an unrecognized glaze hex", () => {
    const shelf = fullShelf();
    session.pottery.set({
      phase: "full",
      pots: shelf,
      saved: shelf.at(-1) ?? null,
      pendingPot: makePot("bowl", "#000000"),
      commit: () => {},
    });

    const view = rtl.render(h(panelMod.PotteryPanel));
    assert.match(view.container.textContent ?? "", /Glazed bowl, 100\/100/);
  });

  test("throw, glaze, and firing phases update the session", () => {
    session.pottery.set({ phase: "idle" });
    const view = rtl.render(h(panelMod.PotteryPanel));
    rtl.fireEvent.click(view.getByRole("button", { name: "vase" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Throw a pot" }));
    assert.equal(session.pottery.get().phase, "throw");
    assert.equal(session.pottery.get().target, "vase");

    // adjust band, radius, and height sliders
    rtl.fireEvent.change(view.getByLabelText(/Band/), {
      target: { value: "2" },
    });
    rtl.fireEvent.change(view.getByLabelText("Left radius"), {
      target: { value: "0.45" },
    });
    rtl.fireEvent.change(view.getByLabelText("Right radius"), {
      target: { value: "0.45" },
    });
    rtl.fireEvent.change(view.getByLabelText("Pot height"), {
      target: { value: "1.1" },
    });
    assert.equal(session.pottery.get().clay.left[2], 0.45);
    assert.equal(session.pottery.get().clay.height, 1.1);

    // proceed to glaze, switch glaze, return to throw, back to glaze, fire
    rtl.fireEvent.click(view.getByRole("button", { name: "Ready to glaze" }));
    assert.equal(session.pottery.get().phase, "glaze");
    rtl.fireEvent.click(view.getByRole("button", { name: "Sea glass" }));
    assert.equal(session.pottery.get().glaze, GLAZES[1].color);
    rtl.fireEvent.click(view.getByRole("button", { name: "Back to shaping" }));
    assert.equal(session.pottery.get().phase, "throw");
    rtl.fireEvent.click(view.getByRole("button", { name: "Ready to glaze" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Fire in the kiln" }));
    assert.equal(session.pottery.get().phase, "firing");
    assert.match(view.container.textContent ?? "", /Firing in the kiln/);

    rtl.fireEvent.click(view.getByRole("button", { name: "Leave the wheel" }));
    assert.equal(session.pottery.get().phase, "idle");
  });

  test("collapsed wall shows Fresh clay button that resets the wheel", () => {
    const thin = {
      left: Array<number>(8).fill(0.95),
      right: Array<number>(8).fill(0.95),
      height: 1.5,
    };
    session.pottery.set({ phase: "throw", clay: thin, target: "bowl" });
    const view = rtl.render(h(panelMod.PotteryPanel));
    assert.match(view.container.textContent ?? "", /collapsed/);
    rtl.fireEvent.click(view.getByRole("button", { name: "Fresh clay" }));
    assert.equal(session.pottery.get().phase, "throw");
    assert.equal(session.pottery.get().clay.height, 0.9);
  });

  test("full shelf shows a handwritten action-shelf-full potter line", async () => {
    const shelf = fullShelf();
    session.pottery.set({
      phase: "full",
      pots: shelf,
      saved: shelf.at(-1) ?? null,
      pendingPot: makePot("vase"),
      commit: () => {},
    });
    const view = rtl.render(h(panelMod.PotteryPanel));
    await rtl.waitFor(() => {
      assert.ok(
        potterBank["action-shelf-full"]?.includes(
          view.getByRole("status").textContent ?? "",
        ),
      );
    });
  });

  test("unmounting before the dialogue loads is safe", async () => {
    const shelf = fullShelf();
    session.pottery.set({
      phase: "full",
      pots: shelf,
      pendingPot: makePot("vase"),
      commit: () => {},
    });
    const view = rtl.render(h(panelMod.PotteryPanel));
    view.unmount();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(session.pottery.get().phase, "full");
  });

  test("dragging the profile shapes the clay with one pointer at a time", () => {
    session.pottery.set({ phase: "idle" });
    const view = rtl.render(h(panelMod.PotteryPanel));
    rtl.fireEvent.click(view.getByRole("button", { name: "Throw a pot" }));
    const svg = view.getByLabelText("Drag to shape your pot");
    svg.setPointerCapture = () => {};
    svg.getBoundingClientRect = () => new window.DOMRect(0, 0, 240, 170);
    const start = session.pottery.get().clay;

    // x 60 is left of the axis (radius 0.6); y 96 is band 3
    rtl.fireEvent.pointerDown(svg, { pointerId: 1, clientX: 60, clientY: 96 });
    const left = shapeClay(start, "left", 3, 0.6);
    assert.deepEqual(session.pottery.get().clay, left);

    // a second pointer is ignored while the first is down
    rtl.fireEvent.pointerDown(svg, { pointerId: 2, clientX: 180, clientY: 96 });
    rtl.fireEvent.pointerMove(svg, { pointerId: 2, clientX: 180, clientY: 96 });
    assert.deepEqual(session.pottery.get().clay, left);

    // the first pointer keeps dragging, now on the right side at band 5
    rtl.fireEvent.pointerMove(svg, { pointerId: 1, clientX: 180, clientY: 60 });
    assert.deepEqual(
      session.pottery.get().clay,
      shapeClay(left, "right", 5, 0.6),
    );

    // a foreign pointerup does not release; the real one does
    rtl.fireEvent.pointerUp(svg, { pointerId: 2 });
    rtl.fireEvent.pointerDown(svg, { pointerId: 3, clientX: 60, clientY: 96 });
    const held = session.pottery.get().clay;
    rtl.fireEvent.pointerUp(svg, { pointerId: 1 });
    rtl.fireEvent.pointerMove(svg, { pointerId: 1, clientX: 60, clientY: 150 });
    assert.deepEqual(session.pottery.get().clay, held);

    // cancel and lost capture also release the pointer
    rtl.fireEvent.pointerDown(svg, { pointerId: 4, clientX: 60, clientY: 96 });
    rtl.fireEvent.pointerCancel(svg, { pointerId: 4 });
    rtl.fireEvent.pointerDown(svg, { pointerId: 5, clientX: 60, clientY: 96 });
    rtl.fireEvent.lostPointerCapture(svg, { pointerId: 5 });
    rtl.fireEvent.pointerDown(svg, { pointerId: 6, clientX: 60, clientY: 150 });
    assert.notDeepEqual(session.pottery.get().clay, held);
  });

  test("dragging does nothing once the wall has collapsed", () => {
    const thin = {
      left: Array<number>(8).fill(0.95),
      right: Array<number>(8).fill(0.95),
      height: 1.5,
    };
    session.pottery.set({ phase: "throw", clay: thin, target: "bowl" });
    const view = rtl.render(h(panelMod.PotteryPanel));
    const svg = view.getByLabelText("Drag to shape your pot");
    svg.setPointerCapture = () => {};
    svg.getBoundingClientRect = () => new window.DOMRect(0, 0, 240, 170);
    rtl.fireEvent.pointerDown(svg, { pointerId: 1, clientX: 60, clientY: 96 });
    assert.deepEqual(session.pottery.get().clay, thin);
  });

  test("the kiln finishes the firing after 2.5 s and keeps the pot", () => {
    let fire: (() => void) | null = null;
    const timer = mock.method(window, "setTimeout", (fn: () => void) => {
      fire = fn;
      return 7;
    });
    const commits: FiredPot[][] = [];
    const t = TARGETS.bowl;
    session.pottery.set({
      phase: "firing",
      target: "bowl",
      clay: { left: [...t.radii], right: [...t.radii], height: t.height },
      pots: [],
      commit: (pots) => commits.push(pots),
    });
    const view = rtl.render(h(panelMod.PotteryPanel));
    assert.equal(timer.mock.calls[0]?.arguments[1], 2500);
    rtl.act(() => fire?.());
    timer.mock.restore();
    assert.equal(session.pottery.get().phase, "done");
    assert.equal(commits.length, 1);
    view.unmount();
  });
});
