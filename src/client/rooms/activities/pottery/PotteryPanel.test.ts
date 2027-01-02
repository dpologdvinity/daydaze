// Component tests for PotteryPanel: shelf count in idle/done states, and the
// full-shelf replace-or-skip prompt that never destroys a pot without a tap.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, afterEach, before, describe, test } from "node:test";
import {
  GLAZES,
  SHELF_CAP,
  TARGETS,
  scorePot,
  type FiredPot,
} from "../../../../game/minigames/pottery.ts";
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

  test("full shelf lists all 8 pots with Replace buttons and Gallery 44 guidance", () => {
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
    assert.match(view.container.textContent ?? "", /Shelf: 8\/8/);
    assert.match(view.container.textContent ?? "", /Gallery 44/);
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
});
