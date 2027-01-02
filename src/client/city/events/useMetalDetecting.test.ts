// App-side detector callback tests: live position, duplicate pending receipt,
// confirmed notices and account signup-safe milestone settlement.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { createDefaultSave, type SaveV1 } from "../../../game/save.ts";
import {
  activeSitesForDay,
  createDigSession,
  digSweetSpot,
  probeDig,
  SITE_COOLDOWN_MS,
} from "../../../game/hobbies/metalDetecting.ts";
import { dayOf } from "../../../game/economy/challenges.ts";

describe("useMetalDetecting", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let hook: typeof import("./useMetalDetecting.ts").useMetalDetecting;
  let desk: typeof import("./metalDetectingDesk.ts").metalDetectingDesk;
  let weather: typeof import("../weather/daylight.ts");
  let account: typeof import("../../net/account.ts").account;
  before(async () => {
    ({ useMetalDetecting: hook } = await import("./useMetalDetecting.ts"));
    ({ metalDetectingDesk: desk } = await import("./metalDetectingDesk.ts"));
    weather = await import("../weather/daylight.ts");
    ({ account } = await import("../../net/account.ts"));
    restore = installDom();
    rtl = await import("@testing-library/react");
  });
  after(() => {
    rtl.cleanup();
    weather.setDevHour(null);
    weather.setDevWeather(null);
    account.set({ signupPending: false });
    desk.set({
      open: false,
      readPosition: null,
      position: null,
      recover: null,
      claim: null,
    });
    restore();
  });

  test("validates actual conditions and position, consumes a receipt once and waits for signup", async (t) => {
    t.mock.timers.enable({
      apis: ["Date", "setInterval"],
      now: Date.UTC(2027, 0, 2, 12),
    });
    weather.setDevHour(12);
    weather.setDevWeather("clear");
    const target = activeSitesForDay(dayOf(Date.now()), "clear")[0];
    let live = false;
    const latest = { current: createDefaultSave("Detector") };
    const updates: ((save: SaveV1) => SaveV1)[] = [];
    const notices: string[] = [];
    const view = rtl.renderHook(
      ({ save }) =>
        hook(
          save,
          latest,
          (update) => updates.push(update),
          (text) => notices.push(text),
        ),
      { initialProps: { save: latest.current } },
    );
    const apply = async () => {
      const update = updates.shift();
      assert.ok(update);
      latest.current = update(latest.current);
      await rtl.act(async () => view.rerender({ save: latest.current }));
    };
    desk.get().claim?.();
    await apply();
    assert.equal(latest.current.metalDetecting?.detectorOwned, true);
    desk.get().claim?.();
    assert.equal(updates.length, 0);
    let dig = createDigSession(target.site.id, 1);
    for (let i = 0; i < 2; i++) {
      const sweet = digSweetSpot(dig, dig.step);
      dig = probeDig(dig, (sweet.min + sweet.max) / 2);
    }
    assert.equal(desk.get().recover?.(dig), null);
    desk.set({
      open: true,
      position: target.site.position,
      readPosition: () => (live ? target.site.position : null),
    });
    assert.equal(desk.get().recover?.(dig), null);
    live = true;
    account.set({ signupPending: true });
    assert.equal(desk.get().recover?.(dig)?.id, target.treasure.id);
    assert.equal(desk.get().recover?.(dig), null);
    assert.equal(notices.length, 0);
    await apply();
    assert.deepEqual(latest.current.metalDetecting?.journal, [
      target.treasure.id,
    ]);
    assert.equal(notices.length, 1);
    assert.deepEqual(latest.current.progression.hobbies, []);
    assert.equal(desk.get().recover?.(dig), null);
    weather.setDevWeather("rain");
    await rtl.act(async () => t.mock.timers.tick(1000));
    assert.equal(desk.get().condition, "rain");
    // Another tab can settle the same site before this receipt's updater.
    weather.setDevWeather("clear");
    t.mock.timers.setTime(Date.now() + SITE_COOLDOWN_MS);
    assert.ok(desk.get().recover?.(dig));
    const state = latest.current.metalDetecting;
    assert.ok(state);
    latest.current = {
      ...latest.current,
      metalDetecting: {
        ...state,
        siteCooldowns: { ...state.siteCooldowns, [dig.siteId]: Date.now() },
      },
    };
    await apply();
    assert.equal(notices.length, 1);

    // A profile switch between preview and application never credits the new user.
    t.mock.timers.setTime(Date.now() + SITE_COOLDOWN_MS);
    const nextSite = activeSitesForDay(dayOf(Date.now()), "clear")[0];
    let nextDig = createDigSession(nextSite.site.id, 4);
    for (let i = 0; i < 2; i++) {
      const sweet = digSweetSpot(nextDig, nextDig.step);
      nextDig = probeDig(nextDig, (sweet.min + sweet.max) / 2);
    }
    desk.set({ readPosition: () => nextSite.site.position });
    assert.ok(desk.get().recover?.(nextDig));
    latest.current = createDefaultSave("Other");
    await rtl.act(async () => view.rerender({ save: latest.current }));
    await apply();
    assert.equal(latest.current.metalDetecting, undefined);
    assert.equal(notices.length, 1);
    desk.get().claim?.();
    latest.current = createDefaultSave("Yet another");
    await apply();
    assert.equal(latest.current.metalDetecting, undefined);
    view.unmount();
  });
});
