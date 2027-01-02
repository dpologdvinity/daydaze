// DOM tests for the property catalog, dream previews and confirmation controls.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { createDefaultSave } from "../../../game/save.ts";
import { purchaseApartment } from "../../../game/home/propertyCatalog.ts";
import { installDom } from "../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type Catalog = typeof import("./PropertyCatalog.tsx");

describe("PropertyCatalog", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let catalog: Catalog;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    catalog = await import("./PropertyCatalog.tsx");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  test("free housing remains available even when funds are insufficient", () => {
    let purchases = 0;
    const view = rtl.render(
      h(catalog.PropertyCatalog, {
        save: createDefaultSave("Mango"),
        ready: true,
        onPurchase: () => {
          purchases++;
        },
      }),
    );
    const details = view.container.querySelector("details");
    assert.ok(details);
    details.open = true;
    assert.ok(view.getByText(/starter home is always free/));
    assert.ok(
      view.getByRole("img", { name: /Apartment decorating floor plan/ }),
    );
    assert.ok(view.getByText("400 coins to go"));
    const buy = view.getByRole("button", {
      name: "Buy apartment",
    });
    assert.equal(buy.hasAttribute("disabled"), true);
    rtl.fireEvent.click(buy);
    assert.equal(purchases, 0);
  });

  test("both dream plans are labeled concepts even after their savings goals are met", () => {
    const view = rtl.render(
      h(catalog.PropertyCatalog, {
        save: { ...createDefaultSave("Mango"), coins: 12000 },
        ready: true,
        onPurchase: () => assert.fail("concepts cannot be purchased"),
      }),
    );
    const details = view.container.querySelector("details");
    assert.ok(details);
    details.open = true;
    rtl.fireEvent.click(view.getByRole("button", { name: /^Garden house/ }));
    assert.ok(
      view.getByRole("img", {
        name: /living room, bedroom, kitchen and garden/,
      }),
    );
    assert.ok(view.getByText(/Concept preview/));
    assert.ok(view.getByText("Savings goal reached"));
    assert.equal(view.queryByRole("button", { name: "Buy apartment" }), null);
    rtl.fireEvent.click(
      view.getByRole("button", { name: /^Skyline penthouse/ }),
    );
    assert.ok(
      view.getByRole("img", {
        name: /lounge, bedroom, dressing room and skyline terrace/,
      }),
    );
    assert.ok(view.getByText("Savings goal reached"));
    assert.equal(view.queryByRole("button", { name: "Buy apartment" }), null);
  });

  test("canceling or switching previews clears confirmation; a completed purchase shows ownership", () => {
    const available = { ...createDefaultSave("Mango"), coins: 500 };
    const owned = purchaseApartment(available, 100);
    assert.ok(owned);
    let purchases = 0;
    const onPurchase = () => {
      purchases++;
    };
    const view = rtl.render(
      h(catalog.PropertyCatalog, { save: available, ready: true, onPurchase }),
    );
    const details = view.container.querySelector("details");
    assert.ok(details);
    details.open = true;
    const buy = () =>
      rtl.fireEvent.click(view.getByRole("button", { name: "Buy apartment" }));
    buy();
    rtl.fireEvent.click(view.getByRole("button", { name: "Cancel" }));
    assert.equal(view.queryByRole("button", { name: /Confirm/ }), null);
    buy();
    rtl.fireEvent.click(view.getByRole("button", { name: /^Garden house/ }));
    rtl.fireEvent.click(
      view.getByRole("button", { name: /^Your own apartment/ }),
    );
    assert.equal(view.queryByRole("button", { name: /Confirm/ }), null);
    buy();
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Confirm 500 coin purchase" }),
    );
    assert.equal(purchases, 1);
    view.rerender(
      h(catalog.PropertyCatalog, { save: owned, ready: true, onPurchase }),
    );
    assert.ok(view.getByText(/Property catalog · Owner/));
    assert.ok(view.getByRole("status"));
    assert.equal(view.queryByRole("button", { name: "Buy apartment" }), null);
    assert.equal(view.queryByRole("button", { name: /Confirm/ }), null);
    assert.equal(purchases, 1);
  });

  test("an account that is not ready must wait, including during confirmation", () => {
    const save = { ...createDefaultSave("Mango"), coins: 500 };
    const onPurchase = () => assert.fail("purchase is unavailable");
    const view = rtl.render(
      h(catalog.PropertyCatalog, { save, ready: false, onPurchase }),
    );
    const details = view.container.querySelector("details");
    assert.ok(details);
    details.open = true;
    const button = () => view.getByRole("button", { name: "Buy apartment" });
    assert.equal(button().hasAttribute("disabled"), true);
    view.rerender(
      h(catalog.PropertyCatalog, { save, ready: true, onPurchase }),
    );
    assert.equal(button().hasAttribute("disabled"), false);
    rtl.fireEvent.click(button());
    view.rerender(
      h(catalog.PropertyCatalog, { save, ready: false, onPurchase }),
    );
    assert.equal(button().hasAttribute("disabled"), true);
    assert.equal(view.queryByRole("button", { name: /Confirm/ }), null);
    view.rerender(
      h(catalog.PropertyCatalog, {
        save: { ...save, coins: 499 },
        ready: true,
        onPurchase,
      }),
    );
    assert.equal(button().hasAttribute("disabled"), true);
    assert.equal(view.queryByRole("button", { name: /Confirm/ }), null);
  });
});
