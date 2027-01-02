// The accessible route guide exposes the hidden door only at physical reach
// and within its opening hours, and leaves regular activity directions intact.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { playerSpot } from "../../world/playerSpot.ts";
import { setDevHour } from "../../city/weather/daylight.ts";
import { driving } from "../../world/driving.ts";
import { taxiRide, resetTaxiRide } from "../../city/traffic/taxiStore.ts";
import { startBumpers } from "../../../game/speedway/session.ts";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css"))
      return { format: "module", source: "", shortCircuit: true };
    return nextLoad(url, context);
  },
});

describe("AfterHoursPanel", () => {
  let restore: () => void;
  let h: typeof import("react").createElement;
  let rtl: typeof import("@testing-library/react");
  let mod: typeof import("./AfterHoursPanel.tsx");
  before(async () => {
    restore = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    mod = await import("./AfterHoursPanel.tsx");
  });
  afterEach(() => {
    rtl.cleanup();
    setDevHour(null);
    driving.session = null;
    driving.passenger = null;
    driving.approaching = false;
    resetTaxiRide();
  });
  after(() => restore());

  test("opens clues remotely but only enables the door on foot at the alley", async () => {
    setDevHour(22);
    Object.assign(playerSpot, { x: 0, y: 0, z: 0 });
    const entered: string[] = [];
    const view = rtl.render(
      h(mod.AfterHoursPanel, {
        room: "city",
        venue: "city",
        visited: ["steel-door"],
        onEnter: (id) => entered.push(id),
      }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "After-hours clues" }),
    );
    assert.ok(view.getByText("Discovered ★"));
    assert.equal(
      view.queryByRole("button", { name: "Enter hidden door" }),
      null,
    );
    Object.assign(playerSpot, { x: 151, y: 0, z: -62 });
    await rtl.waitFor(() =>
      assert.ok(view.getByRole("button", { name: "Enter hidden door" })),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Enter hidden door" }),
    );
    assert.deepEqual(entered, ["amber-door"]);
    await rtl.act(async () => setDevHour(12));
    assert.ok(
      view
        .getByRole("button", { name: "Door closed" })
        .hasAttribute("disabled"),
    );
    rtl.fireEvent.click(view.getByRole("button", { name: "Hide clues" }));
    assert.ok(view.getByRole("button", { name: "Door closed" }));
  });

  test("in the room, the special is visible only during its window and the exit stays available", async () => {
    setDevHour(12);
    const view = rtl.render(
      h(mod.AfterHoursPanel, {
        room: "back-room",
        venue: "back-room",
        visited: ["amber-door"],
        onEnter: () => {},
      }),
    );
    assert.equal(view.queryByRole("region", { name: "After hours" }), null);
    await rtl.act(async () => setDevHour(20));
    assert.ok(view.getByText(/Play Crazy Eights with Odette/));
    assert.ok(view.getByText(/regular exit at any time/));
    rtl.fireEvent.click(view.getByRole("button", { name: "All clues" }));
    assert.ok(view.getByText("The cobalt entrance"));
  });

  test("driving, passenger, approaching and taxi states cannot enter", () => {
    assert.equal(mod.afterHoursOnFoot(), true);
    driving.session = startBumpers();
    assert.equal(mod.afterHoursOnFoot(), false);
    driving.session = null;
    driving.passenger = "friend";
    assert.equal(mod.afterHoursOnFoot(), false);
    driving.passenger = null;
    driving.approaching = true;
    assert.equal(mod.afterHoursOnFoot(), false);
    driving.approaching = false;
    taxiRide.set({ phase: "choosing" });
    assert.equal(mod.afterHoursOnFoot(), false);
    taxiRide.set({ phase: "riding" });
    assert.equal(mod.afterHoursOnFoot(), false);
  });
});
