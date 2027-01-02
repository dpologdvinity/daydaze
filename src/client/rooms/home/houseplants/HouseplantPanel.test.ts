// UI tests for HouseplantPanel: rendering the shelf, watering a plant to
// discover a rare cultivar, propagating a cutting, exchanging it, switching to
// the botanical journal tab, and closing the panel.

import { describe, it, before, after } from "node:test";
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

  after(() => {
    cleanup();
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
});
