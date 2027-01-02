// The portfolio desk renders meaningful plan comparisons, guards incomplete
// submissions, and exports the real accepted design through the photo album.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { drawDesignPrint } from "./designPrint.ts";
import { createDefaultSave } from "../../../game/save.ts";
import type { DesignDraft } from "../../../game/home/designCommissions.ts";

const accepted: DesignDraft = {
  id: "lounge",
  before: [],
  after: [
    { id: "sofa", cell: [0, 0], rotation: 0, variant: 1 },
    { id: "lamp", cell: [4, 0], rotation: 0 },
    { id: "wall-art", cell: [0, 0], rotation: 0, variant: 5 },
  ],
};

describe("DesignCommissions", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let Apartment: typeof import("./ApartmentPanel.tsx").ApartmentPanel;
  let Desk: typeof import("./DesignCommissions.tsx").DesignCommissions;
  let contextAvailable = true;
  let storageAvailable = true;
  const calls: string[] = [];
  const ctx = {
    fillRect: () => {},
    fillText: (label: string) => {
      calls.push(label);
    },
    drawImage: () => {},
  };
  const values = new Map<string, string>();
  let oldStorage: PropertyDescriptor | undefined;
  before(async () => {
    restore = installDom();
    oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (!storageAvailable) throw new Error("full");
          values.set(key, value);
        },
      },
    });
    Object.defineProperty(window.HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: () => (contextAvailable ? ctx : null),
    });
    Object.defineProperty(window.HTMLCanvasElement.prototype, "toDataURL", {
      configurable: true,
      value: (mime: string) => `data:${mime};base64,YQ==`,
    });
    Object.defineProperty(window.HTMLAnchorElement.prototype, "click", {
      configurable: true,
      value: () => {
        calls.push("download");
      },
    });
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    Desk = (await import("./DesignCommissions.tsx")).DesignCommissions;
    Apartment = (await import("./ApartmentPanel.tsx")).ApartmentPanel;
  });
  afterEach(() => rtl.cleanup());
  after(() => {
    if (oldStorage)
      Object.defineProperty(globalThis, "localStorage", oldStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
    restore();
  });
  test("starts a brief, shows quality and plan details, rejects incomplete and stale drafts", () => {
    const actions: string[] = [];
    const props = {
      draft: null,
      portfolio: undefined,
      onStart: (id: string) => actions.push(id),
      onCancel: () => actions.push("cancel"),
      onSubmit: () => actions.push("submit"),
      canSubmit: false,
    };
    const view = rtl.render(h(Desk, props));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Start Teal creative studio" }),
    );
    assert.deepEqual(actions, ["studio"]);
    view.rerender(h(Desk, { ...props, draft: { ...accepted, after: [] } }));
    assert.match(view.getByRole("status").textContent ?? "", /Quality 0%/);
    assert.equal(
      view
        .getByRole("button", { name: "Apply design and save portfolio" })
        .hasAttribute("disabled"),
      true,
    );
    view.rerender(h(Desk, { ...props, draft: accepted }));
    assert.match(view.getByRole("status").textContent ?? "", /Quality 100%/);
    assert.match(view.container.textContent ?? "", /saved home or inventory/);
    assert.equal(
      view
        .getByRole("button", { name: "Apply design and save portfolio" })
        .hasAttribute("disabled"),
      true,
    );
    view.rerender(h(Desk, { ...props, draft: accepted, canSubmit: true }));
    assert.ok(view.getByRole("img", { name: /Preview: Velvet sofa/ }));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Apply design and save portfolio" }),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Cancel draft" }));
    view.rerender(
      h(Desk, {
        ...props,
        draft: accepted,
        portfolio: { lounge: accepted },
        canSubmit: true,
      }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Apply restyled design" }),
    );
    assert.deepEqual(actions, ["studio", "submit", "cancel", "submit"]);
  });
  test("the apartment's real placement editor keeps an unaccepted draft private and retries a rejected submission", () => {
    const save = createDefaultSave("Stylist");
    const committed: DesignDraft[] = [];
    let ordinaryChanges = 0;
    let canCommit = false;
    const view = rtl.render(
      h(Apartment, {
        home: save.home,
        stash: save.stash,
        onChange: () => {
          ordinaryChanges++;
        },
        onCommission: (draft) => {
          if (!canCommit) return false;
          committed.push(draft);
          return true;
        },
        canAcceptCommission: true,
        onShelf: () => {},
        save,
        onCook: () => {},
      }),
    );
    const click = (name: string | RegExp) =>
      rtl.fireEvent.click(
        view.getByRole("button", { name, exact: typeof name === "string" }),
      );
    click("Design commissions");
    click("Start Rose-hour lounge");
    click(/^Velvet sofa \(/);
    click("Empty cell 1, 1");
    click("Cancel draft");
    assert.equal(ordinaryChanges, 0);
    assert.ok(view.getByRole("button", { name: "Empty cell 1, 1" }));
    click("Start Rose-hour lounge");
    click(/^Velvet sofa \(/);
    click("Empty cell 1, 1");
    click(/^Floor lamp \(/);
    click("Empty cell 5, 1");
    click("Apply design and save portfolio");
    assert.match(view.container.textContent ?? "", /Your draft is still here/);
    assert.equal(committed.length, 0);
    canCommit = true;
    click("Apply design and save portfolio");
    assert.equal(committed.length, 1);
    assert.equal(committed[0].after.length, 2);
    assert.equal(ordinaryChanges, 0);
    click(/^Velvet sofa \(/);
    click("Empty cell 1, 1");
    assert.equal(ordinaryChanges, 1);
  });
  test("exports actual before/after plans, handles full album and unavailable canvas", () => {
    const view = rtl.render(
      h(Desk, {
        draft: null,
        portfolio: { lounge: accepted },
        onStart: () => {},
        onCancel: () => {},
        onSubmit: () => {},
        canSubmit: false,
      }),
    );
    assert.match(view.container.textContent ?? "", /1 \/ 3 portfolio briefs/);
    rtl.fireEvent.click(
      view.getByText("Rose-hour lounge · Accepted · Quality 100%"),
    );
    const print = view.getByRole("button", { name: "Save portfolio print" });
    rtl.fireEvent.click(print);
    assert.equal(
      view.getByRole("status").textContent,
      "Design print added to your album.",
    );
    assert.ok(calls.includes("Velvet sofa"));
    assert.ok(calls.includes("Framed print"));
    assert.ok(calls.includes("download"));
    assert.match(values.get("daydaze-album-v1") ?? "", /Rose-hour lounge/);
    storageAvailable = false;
    rtl.fireEvent.click(print);
    assert.equal(
      view.getByRole("status").textContent,
      "Print downloaded; album storage was unavailable.",
    );
    storageAvailable = true;
    contextAvailable = false;
    rtl.fireEvent.click(print);
    assert.equal(
      view.getByRole("status").textContent,
      "Unable to make a print.",
    );
    assert.equal(
      drawDesignPrint(document.createElement("canvas"), accepted),
      false,
    );
    contextAvailable = true;
  });
});
