// Contract phone tests: actionable offers, arrival, completion and retry states.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import {
  chooseContract,
  newContractSession,
  finishContractGame,
  CONTRACT_DESTINATIONS,
} from "../../../game/economy/contractSession.ts";
import { VENUE_PLACES } from "../../../game/city/places.ts";
import type { Spawn } from "../../../game/rooms.ts";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css"))
      return { format: "module", source: "", shortCircuit: true };
    return nextLoad(url, context);
  },
});

describe("ContractsApp", () => {
  let restoreDom: () => void;
  let originalElement: PropertyDescriptor | undefined;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let App: typeof import("./ContractsApp.tsx").ContractsApp;
  before(async () => {
    restoreDom = installDom();
    originalElement = Object.getOwnPropertyDescriptor(
      globalThis,
      "HTMLElement",
    );
    Object.defineProperty(globalThis, "HTMLElement", {
      value: window.HTMLElement,
      configurable: true,
    });
    const dialog = window.HTMLDialogElement.prototype;
    dialog.showModal ??= function () {
      this.setAttribute("open", "");
    };
    dialog.close ??= function () {
      this.removeAttribute("open");
    };
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    App = (await import("./ContractsApp.tsx")).ContractsApp;
  });
  afterEach(() => rtl.cleanup());
  after(() => {
    if (originalElement)
      Object.defineProperty(globalThis, "HTMLElement", originalElement);
    else Reflect.deleteProperty(globalThis, "HTMLElement");
    restoreDom();
  });

  test("accepts, declines and routes an offer, then displays arrival and completion", () => {
    const state = newContractSession(42);
    const first = state.board.contracts[0];
    const room = CONTRACT_DESTINATIONS[first.game];
    assert.ok(room);
    const place = VENUE_PLACES.find((p) => p.room === room);
    assert.ok(place);
    const accepted: string[] = [];
    const declined: string[] = [];
    const destinations: Spawn[] = [];
    let closed = 0;
    const props = {
      state,
      venue: "plaza" as const,
      busy: false,
      notice: "",
      onRetry: () => {},
      onAccept: (id: string) => void accepted.push(id),
      onDecline: (id: string) => void declined.push(id),
      onGo: (spawn: Spawn) => void destinations.push(spawn),
      onClose: () => void closed++,
    };
    const view = rtl.render(h(App, props));
    rtl.fireEvent.click(view.getAllByRole("button", { name: "Accept" })[0]);
    rtl.fireEvent.click(view.getAllByRole("button", { name: "Decline" })[0]);
    assert.deepEqual(accepted, [first.id]);
    assert.deepEqual(declined, [first.id]);
    const active = chooseContract(state, first.id);
    view.rerender(h(App, { ...props, state: active }));
    rtl.fireEvent.click(view.getByRole("button", { name: "Go there" }));
    assert.deepEqual(destinations, [place.spawn]);
    assert.equal(closed, 1);
    view.rerender(h(App, { ...props, state: active, busy: true }));
    assert.ok(
      view.getByRole("button", { name: "Go there" }).hasAttribute("disabled"),
    );
    view.rerender(h(App, { ...props, state: active, venue: room }));
    assert.ok(view.getByText("You're here. Finish the activity."));
    view.rerender(
      h(App, {
        ...props,
        state: finishContractGame(active, first.game, "S").state,
      }),
    );
    assert.match(view.getByRole("status").textContent ?? "", /Completed:/);
    assert.equal(view.getAllByRole("button", { name: "Accept" }).length, 4);
  });

  test("shows loading and error states, retries, and disables actions while busy", () => {
    let retries = 0;
    const props = {
      state: undefined,
      venue: "plaza" as const,
      busy: true,
      notice: "",
      onRetry: () => void retries++,
      onAccept: () => {},
      onDecline: () => {},
      onGo: () => {},
      onClose: () => {},
    };
    const view = rtl.render(h(App, props));
    assert.match(
      view.getByRole("status").textContent ?? "",
      /Updating contracts/,
    );
    view.rerender(h(App, { ...props, busy: false, notice: "Try again." }));
    assert.ok(view.getByRole("alert"));
    rtl.fireEvent.click(view.getByRole("button", { name: "Retry" }));
    assert.equal(retries, 1);
    view.rerender(h(App, { ...props, state: newContractSession(42) }));
    assert.ok(
      view
        .getAllByRole("button", { name: "Accept" })
        .every((button) => button.hasAttribute("disabled")),
    );
  });
  test("unknown destinations are ignored safely", () => {
    const session = newContractSession(42);
    const state = {
      ...session,
      board: {
        ...session.board,
        contracts: [
          { ...session.board.contracts[0], game: "hoops" as const },
          ...session.board.contracts.slice(1),
        ],
      },
    };
    const view = rtl.render(
      h(App, {
        state,
        venue: "plaza",
        busy: false,
        notice: "",
        onRetry: () => {},
        onAccept: () => {},
        onDecline: () => {},
        onGo: () => {},
        onClose: () => {},
      }),
    );
    assert.equal(view.getAllByRole("listitem").length, 3);
  });
});
