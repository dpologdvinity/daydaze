// The secret door geometry appears only in the nightlife district, at the
// actual facade. A normal click walks to the approach rather than teleporting.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { act, mountR3f } from "../../testing/mountR3f.test.ts";
import { AfterHoursDoors } from "./AfterHoursDoors.tsx";
import { setNeighborhood } from "../here.ts";
import { setDevHour } from "../weather/daylight.ts";
import { AFTER_HOURS } from "../../../game/venues/nightlife/afterHours.ts";
import type { Vec2 } from "../../../game/core/walk.ts";

test("discreet doors have physical click targets and rotate lighting without real lights", async (t) => {
  setNeighborhood("nightlife-row");
  setDevHour(22);
  const picks: Vec2[] = [];
  const mounted = await mountR3f(
    createElement(AfterHoursDoors, { onPick: (p) => picks.push(p) }),
  );
  t.after(async () => {
    await mounted.unmount();
    setNeighborhood("downtown");
    setDevHour(null);
  });
  const marker = mounted.scene.getObjectByName("after-hours-amber-door");
  assert.ok(marker);
  assert.deepEqual(marker.position.toArray(), [151, 0, -60.04]);
  assert.equal(marker.children.length, 3);
  const instance: unknown = Reflect.get(marker, "__r3f");
  assert.ok(instance && typeof instance === "object");
  const handlers: unknown = Reflect.get(instance, "handlers");
  assert.ok(handlers && typeof handlers === "object");
  const click: unknown = Reflect.get(handlers, "onClick");
  assert.equal(typeof click, "function");
  if (typeof click !== "function") throw new Error("no door click");
  let stops = 0;
  const stopPropagation = () => stops++;
  Reflect.apply(click, undefined, [{ delta: 8, stopPropagation }]);
  Reflect.apply(click, undefined, [{ delta: 0, stopPropagation }]);
  assert.deepEqual(picks, [AFTER_HOURS["amber-door"].approach]);
  assert.equal(stops, 1);
  await act(async () => setDevHour(12));
  assert.ok(mounted.scene.getObjectByName("after-hours-steel-door"));
  await act(async () => setNeighborhood("downtown"));
  assert.equal(
    mounted.scene.getObjectByName("after-hours-steel-door"),
    undefined,
  );
});
