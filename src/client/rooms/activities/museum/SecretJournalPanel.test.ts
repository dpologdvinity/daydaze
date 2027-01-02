// The clue journal is accessible, collapsible and only accepts nearby clues.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import { playerSpot } from "../../../world/playerSpot.ts";
import { secretPlayerPosition } from "./secretJournal.ts";
import {
  WALK_INS,
  cityPoint,
} from "../../../../game/city/buildings/walkIns.ts";
import { SECRET_CHAINS } from "../../../../game/hobbies/secretChains.ts";

const [first] = SECRET_CHAINS.lantern.stops;
test("physical reach uses the real current venue and floor", () => {
  assert.deepEqual(
    secretPlayerPosition("museum", "museum", { x: 1, y: 0, z: 2 }),
    [1, 2],
  );
  assert.equal(
    secretPlayerPosition("garden", "museum", { x: 1, y: 0, z: 2 }),
    null,
  );
  assert.equal(
    secretPlayerPosition("museum", "museum", { x: 1, y: 1, z: 2 }),
    null,
  );
  assert.equal(
    secretPlayerPosition("museum", "museum", { x: NaN, y: 0, z: 2 }),
    null,
  );
  const walkIn = WALK_INS.find((w) => w.venue === "museum");
  assert.ok(walkIn);
  const [x, z] = cityPoint(walkIn.floor, first.at);
  const local = secretPlayerPosition("city", "museum", {
    x,
    y: walkIn.floor.origin[1],
    z,
  });
  assert.ok(local);
  assert.ok(Math.hypot(local[0] - first.at[0], local[1] - first.at[1]) < 0.01);
  assert.equal(
    secretPlayerPosition("city", "museum", {
      x,
      y: walkIn.floor.origin[1] + 2,
      z,
    }),
    null,
  );
  assert.equal(secretPlayerPosition("city", "aquarium", { x, y: 0, z }), null);
  assert.equal(
    secretPlayerPosition("city", "museum", { x: 0, y: 0, z: 0 }),
    null,
  );
});

describe("SecretJournalPanel", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let Panel: typeof import("./SecretJournalPanel.tsx").SecretJournalPanel;
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    Panel = (await import("./SecretJournalPanel.tsx")).SecretJournalPanel;
  });
  afterEach(() => rtl.cleanup());
  after(() => restore());

  test("opens at the first venue, disables distant inspections, and enables a reachable clue", async () => {
    const ids: string[] = [];
    Object.assign(playerSpot, { x: 0, y: 0, z: 0 });
    const view = rtl.render(
      h(Panel, {
        room: "museum",
        venue: "museum",
        onInspect: (id) => ids.push(id),
      }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Open clue journal" }),
    );
    const inspect = view.getByRole("button", { name: "Inspect clue" });
    assert.ok(inspect.getAttribute("disabled") !== null);
    Object.assign(playerSpot, { x: first.at[0], y: 0, z: first.at[1] });
    await rtl.waitFor(() =>
      assert.equal(inspect.getAttribute("disabled"), null),
    );
    rtl.fireEvent.click(inspect);
    assert.deepEqual(ids, ["lantern"]);
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Hide clue journal" }),
    );
    assert.ok(view.getByRole("button", { name: "Open clue journal" }));
  });

  test("shows an active clue away from its venue, archives completion, and hides fresh journal elsewhere", () => {
    const fn = () => {};
    const view = rtl.render(
      h(Panel, { room: "city", venue: "city", onInspect: fn }),
    );
    assert.equal(
      view.queryByRole("button", { name: "Open clue journal" }),
      null,
    );
    view.rerender(
      h(Panel, {
        room: "city",
        venue: "city",
        journal: { steps: { lantern: 1 }, keepsakes: [] },
        onInspect: fn,
      }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Open clue journal" }),
    );
    assert.ok(view.getByText(/Next: Community Garden/));
    assert.ok(view.getByText("Travel to the next venue."));
    view.rerender(
      h(Panel, {
        room: "museum",
        venue: "museum",
        journal: {
          steps: { lantern: 4 },
          keepsakes: [SECRET_CHAINS.lantern.reward],
        },
        onInspect: fn,
      }),
    );
    assert.match(
      view.getByRole("status").textContent ?? "",
      /Brass lantern keepsake/,
    );
    assert.equal(view.queryByRole("button", { name: "Inspect clue" }), null);
  });
  test("opens the same notebook for a nearby urban mystery before finding a Lantern Loop clue", () => {
    const view = rtl.render(
      h(Panel, {
        room: "city",
        venue: "city",
        onInspect: () => undefined,
        mysteries: h("p", null, "Urban legends"),
      }),
    );
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Open mystery journal" }),
    );
    assert.ok(view.getByText("Urban legends"));
    rtl.fireEvent.click(
      view.getByRole("button", { name: "Hide clue journal" }),
    );
    assert.ok(view.getByRole("button", { name: "Open mystery journal" }));
  });
});
