// Scene-graph coverage for every physical rumor/evidence prop, real pointer
// interaction, proximity, the optional calm marker and replay eligibility.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { act, mountR3f } from "../../testing/mountR3f.test.ts";
import { LegendMarker, UrbanLegendClues } from "./UrbanLegendClues.tsx";
import { createPlayer } from "../../world/PlayerController.tsx";
import { secretDesk } from "../../rooms/activities/museum/secretJournal.ts";
import { urbanLegendDesk } from "./urbanLegendDesk.ts";
import {
  LEGENDS,
  type LegendJournal,
} from "../../../game/hobbies/urbanLegends.ts";
import { setDevHour, setDevWeather } from "../weather/daylight.ts";
import { driving } from "../../world/driving.ts";
import { setWalkInVenue } from "../here.ts";
import type { Vec2 } from "../../../game/core/walk.ts";

test("rumor markers display each unique sighting and the calm alternative", async (t) => {
  const clicks: Vec2[] = [];
  const onPick = (p: Vec2) => clicks.push(p);
  const mounted = await mountR3f(
    createElement(LegendMarker, {
      id: "ghost",
      journal: undefined,
      active: true,
      onPick,
    }),
  );
  t.after(() => mounted.unmount());
  const marker = () => mounted.scene.getObjectByName("urban-legend-ghost");
  const first = marker();
  assert.ok(first);
  assert.equal(first.children.length, 3);
  const instance: unknown = Reflect.get(first, "__r3f");
  assert.ok(instance && typeof instance === "object");
  const handlers: unknown = Reflect.get(instance, "handlers");
  assert.ok(handlers && typeof handlers === "object");
  const click: unknown = Reflect.get(handlers, "onClick");
  assert.equal(typeof click, "function");
  assert.ok(typeof click === "function");
  let stopped = 0;
  const stopPropagation = () => stopped++;
  Reflect.apply(click, undefined, [{ delta: 10, stopPropagation }]);
  Reflect.apply(click, undefined, [{ delta: 0, stopPropagation }]);
  assert.deepEqual(clicks, [LEGENDS.ghost.rumor]);
  assert.equal(stopped, 1);
  const journal: LegendJournal = {
    steps: { ghost: 1, signal: 1, lights: 1 },
    quiet: false,
  };
  await mounted.render(
    createElement(LegendMarker, { id: "ghost", journal, active: true, onPick }),
  );
  assert.equal(marker()?.children.at(-1)?.children.length, 2);
  await mounted.render(
    createElement(LegendMarker, {
      id: "ghost",
      journal: { ...journal, quiet: true },
      active: true,
      onPick,
    }),
  );
  assert.equal(marker()?.children.at(-1)?.children.length, 0);
  await mounted.render(
    createElement(LegendMarker, {
      id: "signal",
      journal,
      active: true,
      onPick,
    }),
  );
  assert.ok(mounted.scene.getObjectByName("urban-legend-rooftop-signal"));
  await mounted.render(
    createElement(LegendMarker, {
      id: "lights",
      journal,
      active: true,
      onPick,
    }),
  );
  assert.equal(
    mounted.scene.getObjectByName("urban-legend-lights")?.children.length,
    6,
  );
  await mounted.render(
    createElement(LegendMarker, {
      id: "lights",
      journal,
      active: false,
      onPick,
    }),
  );
  assert.equal(
    mounted.scene.getObjectByName("urban-legend-lights")?.children.length,
    3,
  );
});

test("scene inspection rechecks position, time, foot access and journal state", async (t) => {
  const player = createPlayer({ position: LEGENDS.ghost.rumor, yaw: 0 });
  const onPick = () => undefined;
  const calls: unknown[] = [];
  secretDesk.set({ journal: undefined });
  urbanLegendDesk.set({
    inspect: (...args) => {
      calls.push(args);
      return true;
    },
  });
  setDevHour(22);
  setDevWeather("clear");
  const mounted = await mountR3f(
    createElement(UrbanLegendClues, { player, onPick }),
  );
  t.after(async () => {
    await mounted.unmount();
    secretDesk.set({ journal: undefined });
    urbanLegendDesk.set({ inspect: null });
    setDevHour(null);
    setDevWeather(null);
    setWalkInVenue(null);
    driving.passenger = null;
  });
  await mounted.frames();
  assert.equal(urbanLegendDesk.get().near, "ghost");
  assert.equal(urbanLegendDesk.get().landmark, "ghost");
  await act(async () => setWalkInVenue("museum"));
  await mounted.frames();
  assert.equal(urbanLegendDesk.get().near, null);
  await act(async () => setWalkInVenue(null));
  await mounted.frames();
  assert.equal(urbanLegendDesk.get().take?.("signal"), "unavailable");
  assert.equal(urbanLegendDesk.get().take?.("ghost"), "recorded");
  assert.equal(calls.length, 1);
  const inspect = urbanLegendDesk.get().inspect;
  urbanLegendDesk.set({ inspect: () => false });
  assert.equal(urbanLegendDesk.get().take?.("ghost"), "unavailable");
  urbanLegendDesk.set({ inspect });
  await act(async () => {
    secretDesk.set({
      journal: {
        steps: { lantern: 0 },
        keepsakes: [],
        legends: { steps: { ghost: 1 }, quiet: false },
      },
    });
    player.walk.pos = LEGENDS.ghost.evidence;
    player.pos.set(LEGENDS.ghost.evidence[0], 0, LEGENDS.ghost.evidence[1]);
    setDevHour(12);
  });
  await mounted.frames();
  assert.equal(urbanLegendDesk.get().take?.("ghost"), "miss");
  await act(async () => setDevHour(22));
  player.pos.y = 2;
  assert.equal(urbanLegendDesk.get().take?.("ghost"), "unavailable");
  player.pos.y = 0;
  driving.passenger = "peer";
  assert.equal(urbanLegendDesk.get().take?.("ghost"), "unavailable");
  driving.passenger = null;
  assert.equal(urbanLegendDesk.get().take?.("ghost"), "recorded");
  await act(async () =>
    secretDesk.set({
      journal: {
        steps: { lantern: 0 },
        keepsakes: [],
        legends: { steps: { ghost: 2 }, quiet: false },
      },
    }),
  );
  assert.equal(urbanLegendDesk.get().take?.("ghost"), "unavailable");
  player.walk.pos = [0, 0];
  await mounted.frames();
  assert.equal(urbanLegendDesk.get().near, null);
  assert.equal(urbanLegendDesk.get().landmark, null);
  assert.equal(mounted.scene.getObjectByName("urban-legend-ghost"), undefined);
});
