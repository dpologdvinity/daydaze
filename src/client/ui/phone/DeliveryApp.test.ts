// Component tests for DeliveryApp: ordering charges the dish price through
// onSpend, refuses with a message when the player cannot afford it, and leaves
// the order queue empty on failure.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, afterEach, before, describe, test } from "node:test";
import { spend } from "../../../game/economy/wallet.ts";
import { FOOD_VENUES } from "../../../game/food/venues.ts";
import { installDom } from "../../test-dom.ts";

// Stub CSS imports so DeliveryApp and Dialog load under bare Node tests.
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) {
      return { format: "module", source: "", shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

type Rtl = typeof import("@testing-library/react");
type DeliveryAppMod = typeof import("./DeliveryApp.tsx");
type FoodStoreMod = typeof import("../../food/store.ts");

describe("DeliveryApp wallet charging", () => {
  let restoreDom: () => void;
  let origHtmlElement: PropertyDescriptor | undefined;
  let rtl: Rtl;
  let appMod: DeliveryAppMod;
  let foodStore: FoodStoreMod;
  let h: typeof import("react").createElement;

  before(async () => {
    // Load the food store before installing jsdom so cold.ts does not read
    // import.meta.env.DEV under bare Node.
    foodStore = await import("../../food/store.ts");
    restoreDom = installDom();
    origHtmlElement = Object.getOwnPropertyDescriptor(
      globalThis,
      "HTMLElement",
    );
    Object.defineProperty(globalThis, "HTMLElement", {
      value: window.HTMLElement,
      configurable: true,
      writable: true,
    });
    const dialogProto = window.HTMLDialogElement?.prototype;
    if (dialogProto) {
      if (!dialogProto.showModal) {
        dialogProto.showModal = function (this: HTMLDialogElement) {
          this.setAttribute("open", "");
        };
      }
      if (!dialogProto.close) {
        dialogProto.close = function (this: HTMLDialogElement) {
          this.removeAttribute("open");
        };
      }
    }
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    appMod = await import("./DeliveryApp.tsx");
  });

  after(() => {
    if (origHtmlElement) {
      Object.defineProperty(globalThis, "HTMLElement", origHtmlElement);
    } else {
      Reflect.deleteProperty(globalThis, "HTMLElement");
    }
    restoreDom();
  });
  afterEach(() => {
    rtl.cleanup();
    foodStore.resetFood();
  });

  test("charges the menu price when affordable and queues the order", () => {
    const venue = FOOD_VENUES[0];
    const dish = venue.menu[0];
    let coins = dish.price + 5;
    const onSpend = (price: number) => {
      const next = spend(coins, price);
      if (next === null) return false;
      coins = next;
      return true;
    };

    const view = rtl.render(
      h(appMod.DeliveryApp, { onClose: () => {}, coins, onSpend }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: new RegExp(venue.name) }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", {
        name: `Order ${dish.name} from ${venue.name}`,
      }),
    );

    assert.equal(coins, 5);
    assert.equal(foodStore.getFoodState().orders.length, 1);
    assert.equal(foodStore.getFoodState().orders[0].itemId, dish.id);
    assert.equal(view.queryByRole("alert"), null);
  });

  test("refuses the order with a message when the player cannot afford it", () => {
    const venue = FOOD_VENUES[0];
    const dish = venue.menu[0];
    let coins = dish.price - 1;
    const onSpend = (price: number) => {
      const next = spend(coins, price);
      if (next === null) return false;
      coins = next;
      return true;
    };

    const view = rtl.render(
      h(appMod.DeliveryApp, { onClose: () => {}, coins, onSpend }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: new RegExp(venue.name) }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", {
        name: `Order ${dish.name} from ${venue.name}`,
      }),
    );

    assert.equal(coins, dish.price - 1);
    assert.equal(foodStore.getFoodState().orders.length, 0);
    assert.match(
      view.getByRole("alert").textContent ?? "",
      /Not enough coins/i,
    );
  });
});
