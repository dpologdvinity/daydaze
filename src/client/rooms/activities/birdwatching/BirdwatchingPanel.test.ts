// Field journal controls sample live framing, require a successful rendered
// snapshot and refuse a bird outside the actual camera view.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import { playerSpot } from "../../../world/playerSpot.ts";
import {
  BIRDS,
  captureBird,
  type BirdContext,
} from "../../../../game/hobbies/birdwatching.ts";
import { setDevHour, setDevWeather } from "../../../city/weather/daylight.ts";
import { photoRequest } from "../../../world/photoRequest.ts";

describe("BirdwatchingPanel", () => {
  let restore: () => void;
  const previousSpot = { ...playerSpot };
  const previousPhoto = photoRequest.get();
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let Panel: typeof import("./BirdwatchingPanel.tsx").BirdwatchingPanel;
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    Panel = (await import("./BirdwatchingPanel.tsx")).BirdwatchingPanel;
  });
  after(() => {
    rtl.cleanup();
    setDevHour(null);
    setDevWeather(null);
    Object.assign(playerSpot, previousSpot);
    photoRequest.set(previousPhoto);
    restore();
  });
  test("opens, misses, listens, requires camera evidence, captures and closes", async () => {
    setDevHour(9);
    setDevWeather("clear");
    const bird = BIRDS[0];
    const accepted: BirdContext[] = [];
    const onCapture = (shot: BirdContext) => {
      accepted.push(shot);
      return true;
    };
    Object.assign(playerSpot, { x: 0, y: 0, z: 0, yaw: 0 });
    const view = rtl.render(
      h(Panel, { site: "park", account: false, onCapture }),
    );
    const click = (name: string) =>
      rtl.fireEvent.click(view.getByRole("button", { name }));
    click("Open field journal · 0/8");
    assert.ok(view.getByText(/First photos earn 15 Fame XP/));
    click("Take bird photo");
    assert.match(
      view.getByRole("status").textContent ?? "",
      /No bird in frame/,
    );
    click("Listen to bird call");
    assert.match(view.getByRole("status").textContent ?? "", /Get closer/);
    Object.assign(playerSpot, { x: bird.at[0], z: bird.at[1] - 4 });
    click("Listen to bird call");
    assert.match(view.getByRole("status").textContent ?? "", /American robin/);
    click("Take bird photo");
    assert.equal(accepted.length, 0);
    rtl.act(() => photoRequest.get().complete?.({ visible: () => false }));
    assert.match(
      view.getByRole("status").textContent ?? "",
      /outside your camera view/,
    );
    view.rerender(
      h(Panel, { site: "park", account: true, ready: false, onCapture }),
    );
    assert.ok(view.getByText(/Loading your field journal/));
    assert.ok(
      view
        .getByRole("button", { name: "Take bird photo" })
        .hasAttribute("disabled"),
    );
    view.rerender(
      h(Panel, { site: "park", account: true, onCapture: () => false }),
    );
    click("Take bird photo");
    rtl.act(() => photoRequest.get().complete?.({ visible: () => true }));
    assert.match(
      view.getByRole("status").textContent ?? "",
      /Field journal is unavailable/,
    );
    view.rerender(h(Panel, { site: "park", account: false, onCapture }));
    click("Take bird photo");
    rtl.act(() =>
      photoRequest
        .get()
        .complete?.({ visible: (_at, name) => name === "field-bird-robin" }),
    );
    assert.equal(accepted.length, 1);
    assert.match(
      view.getByRole("status").textContent ?? "",
      /New field journal entry/,
    );
    const journal = captureBird(
      [],
      accepted[0] ?? { site: "park", from: [0, 0], yaw: 0, hour: 0, rain: 0 },
    ).journal;
    view.rerender(
      h(Panel, { site: "park", journal, account: true, onCapture }),
    );
    assert.ok(view.getByText(/saved to your account/));
    click("Take bird photo");
    rtl.act(() => photoRequest.get().complete?.({ visible: () => true }));
    assert.match(view.getByRole("status").textContent ?? "", /repeat sighting/);
    click("Close field journal");
    assert.ok(view.getByRole("button", { name: "Open field journal · 1/8" }));
  });
});
