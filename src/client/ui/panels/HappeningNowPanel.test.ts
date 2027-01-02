// Component tests for HappeningNowPanel: offline truthful status, solo game
// launch, event visit action, and Escape dismissal.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { ROOMS, type RoomId } from "../../../game/rooms.ts";

type Rtl = typeof import("@testing-library/react");
type PanelMod = typeof import("./HappeningNowPanel.tsx");
type StoreMod = typeof import("../state/happeningNow.ts");

describe("HappeningNowPanel", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let panel: PanelMod;
  let store: StoreMod;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    panel = await import("./HappeningNowPanel.tsx");
    store = await import("../state/happeningNow.ts");
  });
  after(() => restoreDom());
  afterEach(() => {
    rtl.cleanup();
    store.closeHappeningNow();
  });

  test("renders nothing while closed", () => {
    const view = rtl.render(
      h(panel.HappeningNowPanel, {
        currentRoom: "plaza",
        onGo: () => undefined,
        onPlayGame: () => undefined,
      }),
    );
    assert.equal(view.container.textContent, "");
  });

  test("shows offline status, upcoming sessions, and nearby solo game when opened", () => {
    store.openHappeningNow();
    let played: string | null = null;
    const view = rtl.render(
      h(panel.HappeningNowPanel, {
        currentRoom: "arcade-bar",
        onGo: () => undefined,
        onPlayGame: (game) => {
          played = game;
        },
      }),
    );
    assert.match(view.getByRole("status").textContent ?? "", /Offline mode/);
    assert.ok(view.getByRole("region", { name: "Upcoming sessions" }));
    const playButtons = view.getAllByRole("button", { name: "Play" });
    assert.ok(playButtons.length > 0);
    rtl.fireEvent.click(playButtons[0]);
    assert.ok(played !== null);
    assert.equal(store.happeningNow.get().open, false);
  });

  test("dismisses on Escape key", () => {
    store.openHappeningNow();
    rtl.render(
      h(panel.HappeningNowPanel, {
        currentRoom: "plaza",
        onGo: () => undefined,
        onPlayGame: () => undefined,
      }),
    );
    assert.equal(store.happeningNow.get().open, true);
    rtl.fireEvent.keyDown(window, { key: "Escape" });
    assert.equal(store.happeningNow.get().open, false);
  });

  test("visiting an event or solo venue closes the dialog and asks for travel", () => {
    const trips: RoomId[] = [];
    store.openHappeningNow();
    const view = rtl.render(
      h(panel.HappeningNowPanel, {
        currentRoom: "apartment",
        onGo: (room) => trips.push(room),
        onPlayGame: () => undefined,
      }),
    );
    assert.ok(view.getByRole("dialog", { name: "Happening now" }));
    assert.equal(document.activeElement?.textContent, "Happening now");
    assert.ok(view.getByText(/No minigame pads right here/));
    rtl.fireEvent.click(
      view.getByRole("button", { name: ROOMS["arcade-bar"].name }),
    );
    assert.deepEqual(trips, ["arcade-bar"]);
    assert.equal(store.happeningNow.get().open, false);
    rtl.act(() => store.openHappeningNow());
    rtl.fireEvent.click(view.getAllByRole("button", { name: "Visit" })[0]);
    assert.equal(trips.length, 2);
    assert.equal(store.happeningNow.get().open, false);
    rtl.act(() => store.openHappeningNow());
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Close Happening now" }),
    );
    assert.equal(store.happeningNow.get().open, false);
  });
});
