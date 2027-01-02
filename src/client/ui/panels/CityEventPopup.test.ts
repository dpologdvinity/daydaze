// Interaction tests for the plaza pop-up actions, including a stale click and
// merchant stock remaining available after the player claims attendance XP.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, mock, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { CITY_EVENT_KINDS } from "../../../game/city/events/cityEventKinds.ts";
import {
  popupSite,
  popupStart,
  popupSlotFrom,
  POPUP_LENGTH,
  type PopupKind,
} from "../../../game/city/events/popups.ts";
import { popupStock } from "../../../game/city/events/popupMerchant.ts";
import { itemsIn } from "../../../game/economy/shop.ts";
import type { Progression } from "../../../game/progression/progression.ts";
import type { CityEvent } from "../../../game/city/events/cityEvents.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import { playerSpot } from "../../world/playerSpot.ts";
import { popupClocks } from "../../city/events/eventClocks.ts";

describe("CityEventPopup plaza visits", () => {
  let restore: () => void;
  let h: typeof import("react").createElement;
  let rtl: typeof import("@testing-library/react");
  let Popup: typeof import("./CityEventPopup.tsx").CityEventPopup;
  const prior = { ...playerSpot };
  const polls = new Map<number, () => void>();
  let pollId = 0;
  function advance(ms: number) {
    mock.timers.setTime(Date.now() + ms);
    rtl.act(() => {
      for (const poll of polls.values()) poll();
    });
  }

  before(async () => {
    restore = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    Popup = (await import("./CityEventPopup.tsx")).CityEventPopup;
  });
  after(() => restore());
  afterEach(() => {
    rtl.cleanup();
    mock.timers.reset();
    mock.restoreAll();
    polls.clear();
    Object.assign(playerSpot, prior);
  });

  function arrange(kind: PopupKind) {
    const offset = popupClocks[kind]() - wallSeconds();
    const slot = popupSlotFrom(kind, 1000);
    mock.timers.enable({
      apis: ["Date"],
      now: Math.round((popupStart(slot) + 5 - offset) * 1000),
    });
    mock.method(window, "setInterval", (handler: () => void) => {
      const id = ++pollId;
      polls.set(id, handler);
      return id;
    });
    mock.method(window, "clearInterval", (id: number) => {
      polls.delete(id);
    });
    const where = popupSite(slot).where;
    playerSpot.x = where[0];
    playerSpot.z = where[1];
    const claimed: Progression["city"] = {};
    for (const other of CITY_EVENT_KINDS) {
      if (other !== kind) claimed[other] = Number.MAX_SAFE_INTEGER;
    }
    // The merchant remains offered after its attendance claim until owned.
    // Other tests may have advanced its independent debug clock, so suppress
    // every possible thrift find when testing a different kind.
    const wardrobe =
      kind === "traveling-merchant"
        ? []
        : itemsIn("boutique")
            .filter((item) => item.slot === "outfit")
            .map((item) => item.id);
    return { slot, claimed, wardrobe, where };
  }

  test("a street show responds to matching cues, claims only after completion and allows replay", async () => {
    const { claimed, where, wardrobe, slot } = arrange("street-performer");
    const onJoin = mock.fn((_event: CityEvent) => undefined);
    const onPerformanceMove = mock.fn((_move: string | null) => undefined);
    const props = {
      inCity: true,
      claimed,
      wardrobe,
      onJoin,
      onPerformanceMove,
    };
    const view = rtl.render(h(Popup, props));
    const join = view.getByRole("button", { name: "Join the routine" });
    playerSpot.x = 999;
    rtl.fireEvent.click(join);
    assert.equal(view.queryByText(/Follow the host/), null);
    playerSpot.x = where[0];
    rtl.fireEvent.click(join);
    assert.match(view.container.textContent ?? "", /0 \/ 4/);
    assert.equal(onPerformanceMove.mock.calls[0]?.arguments[0], "groove");
    const current = () => view.getByText(/^Now:/).textContent?.slice(5) ?? "";
    const wrong = ["Groove", "Sway", "Two-step"].find(
      (move) => move !== current(),
    );
    assert.ok(wrong);
    rtl.fireEvent.click(view.getByRole("button", { name: wrong }));
    assert.match(view.container.textContent ?? "", /Wait for the next cue/);
    for (let i = 0; i < 4; i++) {
      rtl.fireEvent.click(view.getByRole("button", { name: current() }));
      if (i < 3) {
        assert.ok(
          view
            .getByRole("button", { name: current() })
            .hasAttribute("disabled"),
        );
        advance(4000);
      }
    }
    assert.match(view.container.textContent ?? "", /Encore!/);
    assert.equal(onJoin.mock.callCount(), 0);
    await rtl.act(async () =>
      rtl.fireEvent.click(
        view.getByRole("button", { name: "Collect attendance" }),
      ),
    );
    assert.equal(onJoin.mock.calls[0]?.arguments[0].slot, slot);
    view.rerender(
      h(Popup, { ...props, claimed: { ...claimed, "street-performer": slot } }),
    );
    assert.match(view.container.textContent ?? "", /Attendance earned/);
    assert.equal(
      view.queryByRole("button", { name: "Collect attendance" }),
      null,
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Play again" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Join the routine" }));
    assert.match(view.container.textContent ?? "", /0 \/ 4/);
    rtl.fireEvent.click(view.getByRole("button", { name: "Leave routine" }));
    assert.ok(view.getByRole("button", { name: "Join the routine" }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Close event" }));
    assert.equal(view.container.textContent, "");
  });

  test("two visitors share cues, and a failed attendance request can be retried", async () => {
    const { claimed, wardrobe, where } = arrange("popup-party");
    let fail = true;
    const onJoin = mock.fn(async (_event: CityEvent) => {
      if (fail) throw new Error("offline");
    });
    const first = rtl.render(
      h(Popup, { inCity: true, claimed, wardrobe, onJoin }),
    );
    const second = rtl.render(
      h(Popup, { inCity: true, claimed, wardrobe, onJoin }),
    );
    const viewA = rtl.within(first.container);
    const viewB = rtl.within(second.container);
    for (const view of [viewA, viewB])
      rtl.fireEvent.click(
        view.getByRole("button", { name: "Join the routine" }),
      );
    const current = () => viewA.getByText(/^Now:/).textContent?.slice(5) ?? "";
    playerSpot.x = where[0] + 9;
    rtl.fireEvent.click(viewA.getByRole("button", { name: current() }));
    assert.match(first.container.textContent ?? "", /0 \/ 4/);
    playerSpot.x = where[0];
    for (let i = 0; i < 4; i++) {
      assert.equal(
        viewB.getByText(/^Now:/).textContent,
        viewA.getByText(/^Now:/).textContent,
      );
      rtl.fireEvent.click(viewA.getByRole("button", { name: current() }));
      if (i < 3) advance(4000);
    }
    assert.match(second.container.textContent ?? "", /0 \/ 4/);
    const collect = viewA.getByRole("button", { name: "Collect attendance" });
    playerSpot.x = where[0] + 9;
    rtl.fireEvent.click(collect);
    assert.equal(onJoin.mock.callCount(), 0);
    playerSpot.x = where[0];
    await rtl.act(async () => rtl.fireEvent.click(collect));
    assert.match(
      first.container.textContent ?? "",
      /Could not collect attendance/,
    );
    fail = false;
    await rtl.act(async () => rtl.fireEvent.click(collect));
    assert.equal(onJoin.mock.callCount(), 2);
    first.unmount();
    second.unmount();
    assert.equal(polls.size, 0);
  });

  test("a show with too little time remaining cannot start a routine", () => {
    const { claimed, wardrobe } = arrange("street-performer");
    const view = rtl.render(
      h(Popup, { inCity: true, claimed, wardrobe, onJoin: () => undefined }),
    );
    advance((POPUP_LENGTH - 10) * 1000);
    assert.ok(
      view
        .getByRole("button", { name: "Show ending" })
        .hasAttribute("disabled"),
    );
  });

  test("merchant keeps a personal offer after joining; price and ownership gate buy", () => {
    const { claimed, slot, wardrobe } = arrange("traveling-merchant");
    const stock = popupStock(slot);
    const onJoin = mock.fn((_event: CityEvent) => undefined);
    const onBuy = mock.fn((_event: CityEvent, _id: string) => undefined);
    const view = rtl.render(
      h(Popup, { inCity: true, claimed, wardrobe, coins: 0, onJoin, onBuy }),
    );
    assert.ok(
      view.getByRole("button", { name: "Need coins" }).hasAttribute("disabled"),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Meet merchant" }));
    assert.equal(onJoin.mock.callCount(), 1);
    view.rerender(
      h(Popup, {
        inCity: true,
        claimed: { ...claimed, "traveling-merchant": slot },
        wardrobe,
        coins: stock.price,
        onJoin,
        onBuy,
      }),
    );
    assert.ok(
      view.getByRole("button", { name: "Joined" }).hasAttribute("disabled"),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Buy find" }));
    assert.equal(onBuy.mock.calls[0]?.arguments[1], stock.id);
    view.rerender(
      h(Popup, {
        inCity: true,
        claimed: { ...claimed, "traveling-merchant": slot },
        wardrobe: [stock.id],
        coins: 0,
        onJoin,
        onBuy,
      }),
    );
    assert.equal(view.container.textContent, "");
  });

  test("party aborts on movement, connection change, leaving the city and expiry", () => {
    const { claimed, wardrobe, where } = arrange("popup-party");
    const onJoin = mock.fn((_event: CityEvent) => undefined);
    const onPerformanceMove = mock.fn((_move: string | null) => undefined);
    const props = {
      inCity: true,
      claimed,
      wardrobe,
      onJoin,
      onPerformanceMove,
    };
    const view = rtl.render(h(Popup, props));
    const start = () =>
      rtl.fireEvent.click(
        view.getByRole("button", { name: "Join the routine" }),
      );
    start();
    playerSpot.x = where[0] + 9;
    advance(500);
    assert.ok(
      view
        .getByRole("button", { name: "Join the routine" })
        .hasAttribute("disabled"),
    );
    assert.equal(onPerformanceMove.mock.calls.at(-1)?.arguments[0], null);
    playerSpot.x = where[0];
    advance(500);
    start();
    view.rerender(h(Popup, { ...props, performanceConnected: true }));
    assert.ok(view.getByRole("button", { name: "Join the routine" }));
    start();
    view.rerender(h(Popup, { ...props, inCity: false }));
    assert.equal(view.container.textContent, "");
    view.rerender(h(Popup, props));
    start();
    advance(POPUP_LENGTH * 1000);
    assert.equal(view.container.textContent, "");
    assert.equal(onJoin.mock.callCount(), 0);
  });
});
