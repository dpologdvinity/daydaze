// Tests for the city location store and React hooks (neighborhood, park,
// walk-in venue, overview flag, indoor walk-in selection and active venue).
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import type { RoomId } from "../../game/core/roomTypes.ts";
import { installDom } from "../test-dom.ts";

type ReactMod = typeof import("react");
type Rtl = typeof import("@testing-library/react");
type HereMod = typeof import("./here.ts");
type WalkInsMod = typeof import("../../game/city/buildings/walkIns.ts");

describe("city here store and hooks", () => {
  let restoreDom: () => void;
  let react: ReactMod;
  let rtl: Rtl;
  let here: HereMod;
  let walkIns: WalkInsMod;

  before(async () => {
    restoreDom = installDom();
    react = await import("react");
    rtl = await import("@testing-library/react");
    here = await import("./here.ts");
    walkIns = await import("../../game/city/buildings/walkIns.ts");
  });

  after(() => restoreDom());

  afterEach(() => {
    rtl.cleanup();
    here.setNeighborhood("downtown");
    here.setInPark(false);
    here.setWalkInVenue(null);
    here.setCityOverview(false);
  });

  test("useNeighborhood updates on change, ignores duplicate writes, and unsubscribes", () => {
    let renders = 0;
    let latest = "";
    function Probe() {
      renders += 1;
      latest = here.useNeighborhood();
      return null;
    }

    const view = rtl.render(react.createElement(Probe));
    assert.equal(latest, "downtown");
    const afterMount = renders;

    rtl.act(() => here.setNeighborhood("downtown"));
    assert.equal(renders, afterMount);

    rtl.act(() => here.setNeighborhood("nightlife-row"));
    assert.equal(latest, "nightlife-row");
    assert.equal(renders, afterMount + 1);

    view.unmount();
    here.setNeighborhood("beachside");
    assert.equal(latest, "nightlife-row");
    assert.equal(renders, afterMount + 1);
  });

  test("useInPark updates on change, ignores duplicate writes, and unsubscribes", () => {
    let renders = 0;
    let latest = false;
    function Probe() {
      renders += 1;
      latest = here.useInPark();
      return null;
    }

    const view = rtl.render(react.createElement(Probe));
    assert.equal(latest, false);
    const afterMount = renders;

    rtl.act(() => here.setInPark(false));
    assert.equal(renders, afterMount);

    rtl.act(() => here.setInPark(true));
    assert.equal(latest, true);
    assert.equal(renders, afterMount + 1);

    view.unmount();
    here.setInPark(false);
    assert.equal(latest, true);
    assert.equal(renders, afterMount + 1);
  });

  test("useWalkInVenue updates on change, ignores duplicate writes, and unsubscribes", () => {
    let renders = 0;
    let latest: RoomId | null = null;
    function Probe() {
      renders += 1;
      latest = here.useWalkInVenue();
      return null;
    }

    const view = rtl.render(react.createElement(Probe));
    assert.equal(latest, null);
    const afterMount = renders;

    rtl.act(() => here.setWalkInVenue(null));
    assert.equal(renders, afterMount);

    rtl.act(() => here.setWalkInVenue("pulse"));
    assert.equal(latest, "pulse");
    assert.equal(renders, afterMount + 1);

    view.unmount();
    here.setWalkInVenue("karaoke");
    assert.equal(latest, "pulse");
    assert.equal(renders, afterMount + 1);
  });

  test("useCityOverview updates on change, ignores duplicate writes, and unsubscribes", () => {
    let renders = 0;
    let latest = false;
    function Probe() {
      renders += 1;
      latest = here.useCityOverview();
      return null;
    }

    const view = rtl.render(react.createElement(Probe));
    assert.equal(latest, false);
    const afterMount = renders;

    rtl.act(() => here.setCityOverview(false));
    assert.equal(renders, afterMount);

    rtl.act(() => here.setCityOverview(true));
    assert.equal(latest, true);
    assert.equal(renders, afterMount + 1);

    view.unmount();
    here.setCityOverview(false);
    assert.equal(latest, true);
    assert.equal(renders, afterMount + 1);
  });

  test("useIndoorWalkIn returns a placement only when active, outside overview, and in a walk-in", () => {
    const pulse = walkIns.WALK_INS.find((w) => w.venue === "pulse");
    assert.ok(pulse);
    let latest: ReturnType<HereMod["useIndoorWalkIn"]> = null;
    function Probe({ active }: { active: boolean }) {
      latest = here.useIndoorWalkIn(active);
      return null;
    }

    const view = rtl.render(react.createElement(Probe, { active: true }));
    assert.equal(latest, null);

    rtl.act(() => here.setWalkInVenue("pulse"));
    assert.equal(latest, pulse);

    // Overview mode turns off indoor walk-in culling.
    rtl.act(() => here.setCityOverview(true));
    assert.equal(latest, null);

    rtl.act(() => here.setCityOverview(false));
    assert.equal(latest, pulse);

    // Inactive callers (high/ultra tiers) never cull.
    view.rerender(react.createElement(Probe, { active: false }));
    assert.equal(latest, null);

    // Non-walk-in room ids return null even when active and not in overview.
    view.rerender(react.createElement(Probe, { active: true }));
    rtl.act(() => here.setWalkInVenue("forest"));
    assert.equal(latest, null);
  });

  test("useVenue resolves the city walk-in venue and leaves standalone rooms alone", () => {
    let latest: RoomId = "city";
    function Probe({ room }: { room: RoomId }) {
      latest = here.useVenue(room);
      return null;
    }

    const view = rtl.render(react.createElement(Probe, { room: "city" }));
    assert.equal(latest, "city");

    rtl.act(() => here.setWalkInVenue("pulse"));
    assert.equal(latest, "pulse");

    view.rerender(react.createElement(Probe, { room: "karaoke" }));
    assert.equal(latest, "karaoke");
  });
});
