// Component tests for the first-night guide: the plan card, its arrival
// controls, switching and dismissing, and the one-time "what next" card with
// its online-only option.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import type { FirstNight as Night } from "../../../game/firstNight.ts";
import type { RoomId } from "../../../game/core/roomTypes.ts";
import type { Ladder } from "../../../game/progression/progression.ts";

type Rtl = typeof import("@testing-library/react");
type Mod = typeof import("./FirstNight.tsx");

describe("FirstNight", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let mod: Mod;
  let h: typeof import("react").createElement;

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    mod = await import("./FirstNight.tsx");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  /** Renders with recorders; `night` can be swapped with `rerender`. */
  function mount(
    night: Night | undefined,
    room: RoomId = "city",
    online = false,
  ) {
    const picks: (Ladder | null)[] = [];
    const go: string[] = [];
    const calls = { picks, go, friends: 0 };
    const props = (n: Night | undefined) => ({
      night: n,
      room,
      online,
      onPick: (l: Ladder | null) => calls.picks.push(l),
      onGo: (p: { room: string }) => calls.go.push(p.room),
      onFriends: () => (calls.friends += 1),
    });
    const view = rtl.render(h(mod.FirstNight, props(night)));
    return {
      calls,
      view,
      rerender: (n: Night | undefined) =>
        view.rerender(h(mod.FirstNight, props(n))),
    };
  }

  const text = (v: { view: { container: HTMLElement } }) =>
    v.view.container.textContent ?? "";

  test("shows nothing without a chosen path, or after it is done", () => {
    assert.equal(text(mount(undefined)), "");
    assert.equal(text(mount({ path: null, done: false })), "");
    assert.equal(text(mount({ path: "fame", done: true })), "");
  });

  test("away from the venue it offers travel, and travel asks for that venue", () => {
    const m = mount({ path: "fame", done: false });
    assert.match(text(m), /Karaoke Loft/);
    rtl.fireEvent.click(
      rtl.within(m.view.container).getByText("Take me there"),
    );
    assert.deepEqual(m.calls.go, ["karaoke"]);
  });

  test("at the venue it names the button and controls instead", () => {
    const m = mount({ path: "fame", done: false }, "karaoke");
    assert.match(text(m), /Sing a song/);
    assert.match(text(m), /J, K or L/);
    assert.equal(
      rtl.within(m.view.container).queryByText("Take me there"),
      null,
    );
  });

  test("switching picks another ladder; closing dismisses with null", () => {
    const m = mount({ path: "fame", done: false });
    rtl.fireEvent.click(
      rtl.within(m.view.container).getByText("Street: Splat City"),
    );
    rtl.fireEvent.click(
      rtl.within(m.view.container).getByLabelText("Hide tonight's plan"),
    );
    assert.deepEqual(m.calls.picks, ["street", null]);
  });

  test("finishing during the session shows what next; online adds Meet people", () => {
    const m = mount({ path: "fame", done: false }, "karaoke", true);
    m.rerender({ path: "fame", done: true });
    const q = rtl.within(m.view.container);
    assert.match(text(m), /What next|night out/);
    rtl.fireEvent.click(q.getByText("Hustle: Belt Sushi Yard"));
    assert.deepEqual(m.calls.go, ["sushi-bar"]);
  });

  test("what next hides Meet people offline and never returns on reload", () => {
    const m = mount({ path: "street", done: false });
    m.rerender({ path: "street", done: true });
    assert.equal(rtl.within(m.view.container).queryByText("Meet people"), null);
    rtl.fireEvent.click(
      rtl.within(m.view.container).getByText("Keep exploring"),
    );
    assert.equal(text(m), "");
    // a save that is already done at mount shows nothing
    rtl.cleanup();
    assert.equal(text(mount({ path: "street", done: true })), "");
  });

  test("Meet people opens the friends list", () => {
    const m = mount({ path: "hustle", done: false }, "city", true);
    m.rerender({ path: "hustle", done: true });
    rtl.fireEvent.click(rtl.within(m.view.container).getByText("Meet people"));
    assert.equal(m.calls.friends, 1);
  });
});
