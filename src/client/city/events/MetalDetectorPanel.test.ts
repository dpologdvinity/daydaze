// React component tests for MetalDetectorPanel: claiming the free detector,
// accessible non-audio signal readout, skill-based dig prompt in reach, and
// journal rendering for discovered vs undiscovered buried treasures.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { installDom } from "../../test-dom.ts";
import { dayOf } from "../../../game/economy/challenges.ts";
import {
  activeSitesForDay,
  claimDetector,
  emptyMetalDetecting,
  TREASURES,
} from "../../../game/hobbies/metalDetecting.ts";

describe("MetalDetectorPanel", () => {
  let restoreDom: () => void;
  let createElement: typeof import("react").createElement;
  let render: typeof import("@testing-library/react").render;
  let fireEvent: typeof import("@testing-library/react").fireEvent;
  let cleanup: typeof import("@testing-library/react").cleanup;
  let MetalDetectorPanel: typeof import("./MetalDetectorPanel.tsx").MetalDetectorPanel;
  let metalDetectingDesk: typeof import("./metalDetectingDesk.ts").metalDetectingDesk;

  before(async () => {
    restoreDom = installDom();
    ({ createElement } = await import("react"));
    ({ render, fireEvent, cleanup } = await import("@testing-library/react"));
    ({ MetalDetectorPanel } = await import("./MetalDetectorPanel.tsx"));
    ({ metalDetectingDesk } = await import("./metalDetectingDesk.ts"));
  });

  after(() => {
    cleanup();
    restoreDom();
  });

  it("renders nothing when closed and shows free detector claim when open", () => {
    metalDetectingDesk.set({
      open: false,
      state: emptyMetalDetecting(),
      position: null,
      claim: null,
      recover: null,
    });
    const closed = render(createElement(MetalDetectorPanel));
    assert.equal(closed.container.textContent, "");
    closed.unmount();

    let claimed = false;
    metalDetectingDesk.set({
      open: true,
      state: emptyMetalDetecting(),
      claim: () => {
        claimed = true;
      },
    });
    const opened = render(createElement(MetalDetectorPanel));
    const btn = opened.getByRole("button", { name: "Claim free detector" });
    fireEvent.click(btn);
    assert.equal(claimed, true);
    opened.unmount();
  });

  it("shows accessible visual signal without audio and starts dig when in reach", () => {
    const active = activeSitesForDay(dayOf(Date.now()), "clear");
    const first = active[0];
    assert.ok(first);
    const t = TREASURES[0];
    metalDetectingDesk.set({
      open: true,
      muted: true,
      condition: "clear",
      position: first.site.position,
      state: { ...claimDetector(emptyMetalDetecting()), journal: [t.id] },
      recover: () => t,
    });
    const view = render(createElement(MetalDetectorPanel));
    assert.match(view.container.textContent ?? "", /Dig spot reached!/);
    assert.match(view.container.textContent ?? "", /100%/);
    assert.match(view.container.textContent ?? "", /HERE/);
    assert.match(view.container.textContent ?? "", /visual mode/);
    assert.match(view.container.textContent ?? "", new RegExp(t.title));
    assert.ok(
      view.getByRole("progressbar", { name: "Detector signal strength" }),
    );
    fireEvent.click(view.getByRole("button", { name: "Dig here" }));
    assert.ok(view.getByRole("button", { name: "Probe now" }));
    fireEvent.click(view.getByRole("button", { name: "Close metal detector" }));
    assert.equal(metalDetectingDesk.get().open, false);
    view.unmount();
  });
});
