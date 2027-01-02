// UI tests for HouseplantPanel: rendering the shelf, watering a plant to
// discover a rare cultivar, propagating a cutting, exchanging it, switching to
// the botanical journal tab, and closing the panel.

import { describe, it, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { installDom } from "../../../test-dom.ts";
import {
  HOUSEPLANT_SPECIES,
  createDefaultHouseplants,
  waterPlant,
  type HouseplantSave,
} from "../../../../game/hobbies/houseplants.ts";

describe("HouseplantPanel", () => {
  let restore: () => void;
  let createElement: typeof import("react").createElement;
  let render: typeof import("@testing-library/react").render;
  let fireEvent: typeof import("@testing-library/react").fireEvent;
  let cleanup: typeof import("@testing-library/react").cleanup;
  let HouseplantPanel: typeof import("./HouseplantPanel.tsx").HouseplantPanel;

  before(async () => {
    restore = installDom();
    ({ createElement } = await import("react"));
    ({ render, fireEvent, cleanup } = await import("@testing-library/react"));
    ({ HouseplantPanel } = await import("./HouseplantPanel.tsx"));
  });

  afterEach(() => cleanup());
  after(() => {
    restore();
  });

  it("waters, propagates, swaps cuttings, and shows the botanical journal", () => {
    const start = Date.now() - HOUSEPLANT_SPECIES.monstera.growthDurationMs;
    let current: HouseplantSave = createDefaultHouseplants(start);
    let closed = false;
    const onUpdate = (next: HouseplantSave) => {
      current = next;
    };

    const view = render(
      createElement(HouseplantPanel, {
        houseplants: current,
        coins: 50,
        onUpdate,
        onClose: () => {
          closed = true;
        },
      }),
    );

    assert.ok(view.getByRole("region", { name: "Houseplants & journal" }));

    // Water starter monstera -> triggers rare cultivar Thai Constellation
    fireEvent.click(
      view.getByRole("button", { name: "Water Monstera Deliciosa" }),
    );
    assert.equal(current.plants[0].rare, true);
    assert.ok(
      view.getByRole("status").textContent?.includes("Thai Constellation"),
    );

    // Rerender with updated state and take a cutting
    view.rerender(
      createElement(HouseplantPanel, {
        houseplants: current,
        coins: 50,
        onUpdate,
        onClose: () => {
          closed = true;
        },
      }),
    );
    fireEvent.click(
      view.getByRole("button", {
        name: "Take cutting from Monstera Deliciosa",
      }),
    );
    assert.equal(current.cuttings.length, 1);

    // Switch to Propagate tab and run club exchange
    view.rerender(
      createElement(HouseplantPanel, {
        houseplants: current,
        coins: 50,
        onUpdate,
        onClose: () => {
          closed = true;
        },
      }),
    );
    fireEvent.click(view.getByRole("button", { name: /Propagate \(1\)/ }));
    fireEvent.click(view.getByRole("button", { name: "Club exchange" }));
    assert.equal(current.cuttings[0].species, "philodendron");

    // Switch to Journal tab and check progress
    view.rerender(
      createElement(HouseplantPanel, {
        houseplants: current,
        coins: 50,
        onUpdate,
        onClose: () => {
          closed = true;
        },
      }),
    );
    fireEvent.click(view.getByRole("button", { name: /Journal \(1\/6\)/ }));
    assert.ok(view.getByText(/Rare: 1\/6/));
    assert.ok(view.getByText(/Show ribbons: 0/));

    // Enter club show from mature state
    const mature = waterPlant(current, current.plants[0].id, Date.now());
    assert.ok(mature);
    fireEvent.click(view.getByRole("button", { name: "Close" }));
    assert.equal(closed, true);
  });
  it("adopts, changes pot and light, pots a cutting, enters a show and rejects a poor purchase", () => {
    const start = Date.now() - 13 * 60 * 60 * 1000;
    let current = createDefaultHouseplants(start);
    let coins = 50;
    let seenExpected: HouseplantSave | undefined;
    const onUpdate = (
      next: HouseplantSave,
      cost: number,
      expected: HouseplantSave,
    ) => {
      seenExpected = expected;
      assert.equal(expected, current);
      current = next;
      coins -= cost;
    };
    const props = () => ({
      houseplants: current,
      coins,
      onUpdate,
      onClose: () => {},
    });
    const view = render(createElement(HouseplantPanel, props()));
    const rerender = () =>
      view.rerender(createElement(HouseplantPanel, props()));
    assert.ok(view.getByText(/Paused \(dry\)/));
    fireEvent.change(view.getByLabelText("Pot for Monstera Deliciosa"), {
      target: { value: "brass" },
    });
    assert.equal(current.plants[0].pot, "brass");
    rerender();
    fireEvent.change(view.getByLabelText("Light for Monstera Deliciosa"), {
      target: { value: "shade" },
    });
    assert.equal(current.plants[0].light, "shade");
    rerender();
    fireEvent.click(
      view.getByRole("button", { name: "Enter Monstera Deliciosa in show" }),
    );
    assert.equal(current.showEntries.length, 1);
    rerender();
    fireEvent.click(
      view.getByRole("button", {
        name: "Take cutting from Monstera Deliciosa",
      }),
    );
    rerender();
    fireEvent.click(view.getByRole("button", { name: /Propagate \(1\)/ }));
    fireEvent.click(view.getByRole("button", { name: "Pot on shelf" }));
    rerender();
    assert.equal(current.plants.length, 2);
    assert.ok(view.getByText(/No cuttings yet/));
    fireEvent.click(view.getByRole("button", { name: /Shelf \(2\// }));
    fireEvent.change(view.getByLabelText("New plant pot"), {
      target: { value: "glass" },
    });
    fireEvent.change(view.getByLabelText("New plant light"), {
      target: { value: "bright" },
    });
    fireEvent.click(view.getByRole("button", { name: "Peacock (20c)" }));
    rerender();
    assert.equal(current.plants[2]?.species, "calathea");
    assert.equal(current.plants[2]?.pot, "glass");
    assert.equal(current.plants[2]?.light, "bright");
    assert.equal(coins, 30);
    assert.ok(seenExpected);
    coins = 0;
    rerender();
    fireEvent.click(view.getByRole("button", { name: "Golden (12c)" }));
    assert.ok(view.getByRole("status").textContent?.includes("Need 12 coins"));
    assert.equal(current.plants.length, 3);
  });
  it("refreshes growth readouts while the player watches the plant", async () => {
    const current = createDefaultHouseplants(
      Date.now() - HOUSEPLANT_SPECIES.monstera.growthDurationMs + 500,
    );
    const view = render(
      createElement(HouseplantPanel, {
        houseplants: current,
        coins: 0,
        onUpdate: () => {},
        onClose: () => {},
      }),
    );
    await view.findByText(/Stage 4\/4/, {}, { timeout: 3000 });
  });
});
