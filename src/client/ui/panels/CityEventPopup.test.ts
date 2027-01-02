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
    Object.assign(playerSpot, prior);
  });

  function arrange(kind: PopupKind) {
    const offset = popupClocks[kind]() - wallSeconds();
    const slot = popupSlotFrom(kind, 1000);
    mock.timers.enable({
      apis: ["Date"],
      now: Math.round((popupStart(slot) + 5 - offset) * 1000),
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

  test("applaud only while nearby and live; close dismisses the occurrence", () => {
    const { claimed, where, wardrobe, slot } = arrange("street-performer");
    const onJoin = mock.fn((_event: CityEvent) => undefined);
    const view = rtl.render(
      h(Popup, { inCity: true, claimed, wardrobe, onJoin }),
    );
    assert.match(view.container.textContent ?? "", /Sidewalk Spotlight/);
    const button = view.getByRole("button", { name: "Applaud" });
    playerSpot.x = 999;
    rtl.fireEvent.click(button);
    assert.equal(onJoin.mock.callCount(), 0);
    playerSpot.x = where[0];
    rtl.fireEvent.click(button);
    assert.equal(onJoin.mock.calls[0]?.arguments[0].slot, slot);
    mock.timers.setTime(Date.now() + POPUP_LENGTH * 1000);
    rtl.fireEvent.click(button);
    assert.equal(onJoin.mock.callCount(), 1);
    rtl.fireEvent.click(view.getByRole("button", { name: "Close event" }));
    assert.equal(view.container.textContent, "");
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

  test("party offer disappears when leaving the city and can be dismissed", () => {
    const { claimed, wardrobe } = arrange("popup-party");
    const onJoin = mock.fn((_event: CityEvent) => undefined);
    const view = rtl.render(
      h(Popup, { inCity: true, claimed, wardrobe, onJoin }),
    );
    const button = view.getByRole("button", { name: "Dance together" });
    rtl.fireEvent.click(button);
    assert.equal(onJoin.mock.callCount(), 1);
    view.rerender(h(Popup, { inCity: false, claimed, wardrobe, onJoin }));
    assert.equal(view.container.textContent, "");
    view.rerender(h(Popup, { inCity: true, claimed, wardrobe, onJoin }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Not now" }));
    assert.equal(view.container.textContent, "");
  });
});
