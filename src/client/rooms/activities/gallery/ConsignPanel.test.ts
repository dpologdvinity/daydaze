// Component tests for Gallery 44 ConsignPanel: empty shelf, consigning moves
// a pot and updates data-consigned, and collecting a sold piece pays coins and
// updates data-consigned-sold.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import {
  freshClay,
  type FiredPot,
} from "../../../../game/minigames/pottery.ts";
import { installDom } from "../../../test-dom.ts";

import type { GalleryConsignCommit } from "./consignSession.ts";
type Rtl = typeof import("@testing-library/react");
type PanelMod = typeof import("./ConsignPanel.tsx");
type SessionMod = typeof import("./consignSession.ts");

function makePot(
  target: FiredPot["target"],
  score: number,
  glaze = "#68b5a4",
): FiredPot {
  return { clay: freshClay(), target, glaze, score };
}

describe("ConsignPanel", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let panelMod: PanelMod;
  let session: SessionMod;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    session = await import("./consignSession.ts");
    panelMod = await import("./ConsignPanel.tsx");
  });

  after(() => {
    restoreDom();
  });

  afterEach(() => {
    rtl.cleanup();
    session.galleryConsign.set({
      pots: [],
      consigned: { pieces: [], day: 0, collected: 0 },
      coins: 100,
      nowOffsetMs: 0,
      commit: null,
    });
  });

  test("renders empty shelf state with zero consigned counts", () => {
    const view = rtl.render(h(panelMod.ConsignPanel));
    const panel = view.getByLabelText("Gallery 44 consignment");
    assert.equal(panel.getAttribute("data-consigned"), "0");
    assert.equal(panel.getAttribute("data-consigned-sold"), "0");
    assert.match(
      view.container.textContent ?? "",
      /No fired pots on your shelf/,
    );
  });

  test("consigning moves pot off the shelf and updates data-consigned", () => {
    let committed: GalleryConsignCommit | null = null;
    session.galleryConsign.set({
      pots: [makePot("vase", 100)],
      coins: 100,
      commit: (next) => {
        committed = next;
      },
    });
    const view = rtl.render(h(panelMod.ConsignPanel));
    rtl.fireEvent.click(
      view.getByRole("button", { name: /Consign Sea glass vase/i }),
    );
    const panel = view.getByLabelText("Gallery 44 consignment");
    assert.equal(panel.getAttribute("data-consigned"), "1");
    assert.equal(panel.getAttribute("data-consigned-sold"), "0");
    assert.ok(committed);
    assert.equal(session.galleryConsign.get().pots.length, 0);
    assert.equal(session.galleryConsign.get().consigned.pieces.length, 1);
  });

  test("collecting a sold piece pays coins and clears data-consigned-sold", () => {
    const pastListedAt = Date.now() - 2 * 3_600_000;
    let committed: GalleryConsignCommit | null = null;
    session.galleryConsign.set({
      pots: [],
      consigned: {
        pieces: [
          { pot: makePot("bowl", 80), listedAt: pastListedAt, price: 51 },
        ],
        day: 0,
        collected: 0,
      },
      coins: 100,
      commit: (next) => {
        committed = next;
      },
    });
    const view = rtl.render(h(panelMod.ConsignPanel));
    const panel = view.getByLabelText("Gallery 44 consignment");
    assert.equal(panel.getAttribute("data-consigned"), "1");
    assert.equal(panel.getAttribute("data-consigned-sold"), "1");

    rtl.fireEvent.click(view.getByRole("button", { name: /Collect \(1\)/i }));
    assert.equal(panel.getAttribute("data-consigned"), "0");
    assert.equal(panel.getAttribute("data-consigned-sold"), "0");
    assert.equal(session.galleryConsign.get().coins, 151);
    assert.ok(committed);
    assert.match(view.getByRole("status").textContent ?? "", /51 coins/);
  });

  test("shows gallerist dialogue, unsold countdown, and handles full-slot and empty-collect guards", async () => {
    assert.equal(session.listPotForConsignment(99), null);
    assert.equal(session.collectSoldConsignments().coinsEarned, 0);

    const now = Date.now();
    const pots = [makePot("mug", 70)];
    session.galleryConsign.set({
      pots,
      consigned: {
        pieces: [
          { pot: makePot("bowl", 80), listedAt: now, price: 51 },
          { pot: makePot("mug", 60), listedAt: now, price: 28 },
          { pot: makePot("vase", 90), listedAt: now, price: 74 },
        ],
        day: 0,
        collected: 0,
      },
      coins: 100,
      commit: null,
    });
    assert.equal(session.listPotForConsignment(0), null);

    const view = rtl.render(h(panelMod.ConsignPanel));
    await rtl.waitFor(() => {
      assert.match(view.container.textContent ?? "", /\d+ min/);
    });
    assert.equal(
      view
        .getByLabelText("Gallery 44 consignment")
        .getAttribute("data-consigned"),
      "3",
    );
  });
});
