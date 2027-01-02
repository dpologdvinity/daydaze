// Tests for the shared wanted state: crimes raise heat and the HUD stars,
// ticking decays it, a courier run holds a heat floor, and a capture jails the
// player (and clears heat) only when App accepts the sentence.
import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { NOT_WANTED, starsOf } from "../../game/wanted/wanted.ts";
import { courierDesk } from "../city/events/courierDesk.ts";
import {
  arrestDesk,
  captureWanted,
  clearHeat,
  courierHeat,
  crashHeat,
  crime,
  heat,
  heistAlarmHeat,
  lowerCourierHeat,
  tickHeat,
  wantedHud,
} from "./heat.ts";

describe("wanted heat", () => {
  afterEach(() => {
    clearHeat();
    courierDesk.set({ run: null });
    arrestDesk.onCapture = null;
  });

  test("a crime raises heat and publishes the stars to the HUD", () => {
    crime("heist");
    assert.ok(heat.state.heat > 0);
    assert.equal(wantedHud.get().stars, starsOf(heat.state));
    assert.ok(wantedHud.get().stars > 0);
  });

  test("crash heat adds raw heat", () => {
    crashHeat(80);
    assert.ok(heat.state.heat >= 80);
    assert.ok(wantedHud.get().stars > 0);
  });

  test("clearHeat drops to not wanted", () => {
    crime("heist");
    clearHeat();
    assert.equal(heat.state, NOT_WANTED);
    assert.deepEqual(wantedHud.get(), { stars: 0, inSight: false });
  });

  test("ticking in sight is published; decay lowers heat out of sight", () => {
    crashHeat(100);
    tickHeat(16, true);
    assert.equal(wantedHud.get().inSight, true);
    const hot = heat.state.heat;
    tickHeat(600_000, false);
    assert.ok(heat.state.heat < hot);
  });

  test("a courier run keeps a heat floor while ticking", () => {
    courierDesk.set({
      run: { drop: 0, endsAt: Date.now() + 60_000, health: 100 },
    });
    tickHeat(16, false);
    const floor = heat.state.heat;
    courierHeat();
    assert.ok(heat.state.heat >= floor);
    crashHeat(200);
    lowerCourierHeat();
    assert.ok(heat.state.heat <= 200 + floor);
  });

  test("a heist alarm raises wanted heat to at least the requested stars", () => {
    heistAlarmHeat(3);
    assert.equal(starsOf(heat.state), 3);
    assert.equal(wantedHud.get().stars, 3);
    heistAlarmHeat(1);
    assert.equal(starsOf(heat.state), 3);
  });

  test("a capture jails the player only if App accepts, then clears heat", () => {
    crashHeat(200);
    captureWanted(1000);
    assert.ok(heat.state.heat > 0, "no handler: heat stays");
    let jailed: number | null = null;
    arrestDesk.onCapture = (jail) => {
      jailed = jail.endsAt;
      return false;
    };
    captureWanted(1000);
    assert.ok(jailed !== null && jailed > 1000);
    assert.ok(heat.state.heat > 0, "refused: heat stays");
    arrestDesk.onCapture = () => true;
    captureWanted(1000);
    assert.equal(heat.state, NOT_WANTED);
  });
});
