// The daily map goals expose all ladders, actual venue arrivals, prior claims,
// and a live UTC reset. Controls work with the ordinary button semantics.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, mock, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { challengesFor, dayOf } from "../../../game/economy/challenges.ts";
import { PRIZE_TABLES } from "../../../game/economy/prizes.ts";
import { VENUE_PLACES } from "../../../game/city/places.ts";

const now = Date.UTC(2027, 0, 2, 23, 59, 55);
const day = dayOf(now);

describe("DailyChallenges", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let Panel: typeof import("./DailyChallenges.tsx").DailyChallenges;
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    Panel = (await import("./DailyChallenges.tsx")).DailyChallenges;
  });
  after(() => restore());
  afterEach(() => {
    rtl.cleanup();
    mock.timers.reset();
  });

  test("renders three goals with rewards, claim state and the same travel destinations", () => {
    mock.timers.enable({ apis: ["Date"], now });
    const [first] = challengesFor(day);
    const calls: unknown[] = [];
    const view = rtl.render(
      h(Panel, {
        challenges: { day, done: [first.game] },
        onGo: (spawn) => calls.push(spawn),
        travelLocked: false,
        fareTo: () => 17,
      }),
    );
    assert.ok(view.getByText("Today's challenges · 1/3 claimed"));
    assert.match(
      view.getByRole("region", { name: "Today's challenges" }).textContent ??
        "",
      /50 coins.*75 XP/,
    );
    const rows = view.getAllByRole("listitem");
    assert.equal(rows.length, 3);
    assert.equal(rows[0].getAttribute("data-done"), "true");
    assert.equal(rows[1].getAttribute("data-done"), "false");
    for (const [index, c] of challengesFor(day).entries()) {
      const place = VENUE_PLACES.find(
        (p) => p.room === PRIZE_TABLES[c.game].room,
      );
      assert.ok(place);
      assert.match(rows[index].textContent ?? "", new RegExp(c.ladder));
      assert.match(
        rows[index].textContent ?? "",
        new RegExp(`Grade ${c.grade}`),
      );
      const button = rtl
        .within(rows[index])
        .getByRole("button", { name: `Go to ${place.label} · 17 coins` });
      rtl.fireEvent.click(button);
      assert.deepEqual(calls[index], place.spawn);
    }
  });

  test("blocks travel during a courier run but leaves the ordinary replay goal visible", () => {
    mock.timers.enable({ apis: ["Date"], now });
    let calls = 0;
    const view = rtl.render(
      h(Panel, {
        challenges: { day, done: ["fit-check", "wine-pour", "dance-duet"] },
        onGo: () => calls++,
        travelLocked: true,
      }),
    );
    assert.ok(
      view.getByText("Today's bonuses are claimed. Keep playing any activity."),
    );
    for (const button of view.getAllByRole("button")) {
      assert.ok(button instanceof window.HTMLButtonElement && button.disabled);
      rtl.fireEvent.click(button);
    }
    assert.equal(calls, 0);
    view.rerender(
      h(Panel, {
        challenges: { day: day + 1, done: [] },
        onGo: () => {},
        travelLocked: false,
      }),
    );
    assert.ok(
      view.getByText("Daily rewards resume when the city clock catches up."),
    );
  });

  test("a lower-is-better golf goal uses the correct direction", () => {
    const golfDay = Array.from({ length: 6 }, (_, offset) => day + offset).find(
      (d) => challengesFor(d).some((c) => c.game === "mini-golf"),
    );
    assert.notEqual(golfDay, undefined);
    if (golfDay === undefined) throw new Error("Missing golf day");
    mock.timers.enable({ apis: ["Date"], now: golfDay * 86_400_000 });
    const view = rtl.render(
      h(Panel, {
        challenges: { day: 0, done: [] },
        onGo: () => {},
        travelLocked: false,
      }),
    );
    const golf = view
      .getAllByRole("listitem")
      .find((row) => row.textContent?.includes("Lagoon Links"));
    assert.ok(golf);
    assert.match(golf.textContent ?? "", /or better/);
  });

  test("an open map rotates at UTC midnight and the old day cannot mark tomorrow done", () => {
    mock.timers.enable({ apis: ["Date", "setInterval"], now });
    const [first] = challengesFor(day);
    const view = rtl.render(
      h(Panel, {
        challenges: { day, done: [first.game] },
        onGo: () => {},
        travelLocked: false,
      }),
    );
    assert.ok(view.getByText("Today's challenges · 1/3 claimed"));
    rtl.act(() => mock.timers.tick(15_000));
    assert.ok(view.getByText("Today's challenges · 0/3 claimed"));
    assert.equal(
      view.getAllByRole("listitem")[0].getAttribute("data-done"),
      "false",
    );
    assert.match(
      view.getAllByRole("listitem")[0].textContent ?? "",
      new RegExp(PRIZE_TABLES[challengesFor(day + 1)[0].game].label),
    );
  });
});
