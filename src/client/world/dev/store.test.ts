// The dev panel's remembered prefs and shared store: well-formed fields load,
// malformed fields fall back to defaults, patch notifies subscribers and
// persists only preference keys, and resetPrefs restores defaults while keeping
// the panel open.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PREFS,
  MAX_PANEL_OPACITY,
  MAX_TURNTABLE_SPEED,
  MAX_WALK_SPEED,
  MIN_PANEL_HEIGHT,
  MIN_PANEL_OPACITY,
  MIN_PANEL_WIDTH,
  MIN_TURNTABLE_SPEED,
  MIN_WALK_SPEED,
  PREFS_KEY,
  actions,
  canvas,
  clampOpacity,
  clampTurntableSpeed,
  clampWalkSpeed,
  devState,
  getDevWalkSpeed,
  nearestNpcTarget,
  parsePrefs,
  patch,
  resetPrefs,
  subscribe,
  applyPendingTeleport,
  goAndTeleport,
  setDevRoom,
} from "./store.ts";

test("parsePrefs keeps well-formed fields", () => {
  const p = parsePrefs(
    JSON.stringify({
      open: true,
      minimized: true,
      tab: "render",
      wireframe: true,
      opacity: 0.7,
      closed: ["go"],
      at: [10, 20],
      size: [480, 520],
    }),
  );
  assert.equal(p.open, true);
  assert.equal(p.minimized, true);
  assert.equal(p.tab, "render");
  assert.equal(p.wireframe, true);
  assert.equal(p.opacity, 0.7);
  assert.equal(p.freeCam, false);
  assert.deepEqual(p.closed, ["go"]);
  assert.deepEqual(p.at, [10, 20]);
  assert.deepEqual(p.size, [480, 520]);
});

test("parsePrefs drops malformed fields and bad JSON", () => {
  const p = parsePrefs(
    JSON.stringify({
      open: "yes",
      minimized: 1,
      tab: "bogus",
      closed: ["go", 3],
      at: [1, "x"],
      size: [MIN_PANEL_WIDTH - 10, MIN_PANEL_HEIGHT - 10],
    }),
  );
  assert.equal(p.open, false);
  assert.equal(p.minimized, false);
  assert.equal(p.tab, "go");
  assert.deepEqual(p.closed, ["go"]);
  assert.equal(p.at, null);
  assert.equal(p.size, null);
  assert.equal(parsePrefs("{nope").open, false);
  assert.equal(parsePrefs(null).at, null);
  assert.equal(parsePrefs("null").open, false);
});

test("patch updates state, notifies subscribers, and resetPrefs restores defaults", () => {
  const saved = new Map<string, string>();
  const prevStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => {
        saved.set(k, v);
      },
    },
  });
  let calls = 0;
  const unsubscribe = subscribe(() => {
    calls++;
  });
  try {
    patch({
      open: true,
      minimized: true,
      tab: "render",
      wireframe: true,
      devHour: 12,
      devWeather: "rain",
    });
    assert.equal(calls, 1);
    assert.equal(devState().tab, "render");
    assert.equal(devState().minimized, true);
    assert.equal(devState().devHour, 12);
    assert.equal(devState().devWeather, "rain");

    const stored = parsePrefs(saved.get(PREFS_KEY) ?? null);
    assert.equal(stored.open, true);
    assert.equal(stored.minimized, true);
    assert.equal(stored.tab, "render");
    assert.equal(stored.wireframe, true);

    resetPrefs();
    assert.equal(calls, 2);
    assert.equal(devState().open, true);
    assert.equal(devState().minimized, DEFAULT_PREFS.minimized);
    assert.equal(devState().tab, DEFAULT_PREFS.tab);
    assert.equal(devState().wireframe, DEFAULT_PREFS.wireframe);
    assert.equal(devState().paused, false);
  } finally {
    unsubscribe();
    if (prevStorage) {
      Object.defineProperty(globalThis, "localStorage", prevStorage);
    } else {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
  }
});

test("canvas and actions defaults are safe no-ops", () => {
  assert.equal(canvas.camera(), null);
  assert.equal(canvas.lookTarget(), null);
  assert.equal(canvas.playerPose(), null);
  assert.equal(actions.teleport, null);
  assert.equal(actions.teleportTo, null);
  assert.equal(actions.teleportToNearestNpc, null);
  assert.equal(actions.focus, null);
  assert.equal(actions.applyPreset, null);
  assert.equal(actions.stepFrame, null);
  assert.equal(actions.resetMemoryBaseline, null);
});

test("clampTurntableSpeed and patch keep turntableSpeed within bounds", () => {
  assert.equal(clampTurntableSpeed(Number.NaN), 0.6);
  assert.equal(clampTurntableSpeed(0), MIN_TURNTABLE_SPEED);
  assert.equal(clampTurntableSpeed(99), MAX_TURNTABLE_SPEED);
  assert.equal(clampTurntableSpeed(1.5), 1.5);
  patch({
    turntableSpeed: 10,
    hideHud: true,
    turntable: true,
    showWalkArea: true,
    showShadowFrustums: true,
    showNormals: true,
  });
  assert.equal(devState().turntableSpeed, MAX_TURNTABLE_SPEED);
  assert.equal(devState().hideHud, true);
  assert.equal(devState().showWalkArea, true);
  resetPrefs();
  assert.equal(devState().turntableSpeed, 0.6);
  assert.equal(devState().hideHud, false);
  assert.equal(devState().turntable, false);
  assert.equal(devState().showWalkArea, false);
  assert.equal(devState().showShadowFrustums, false);
  assert.equal(devState().showNormals, false);
});

test("runtime render diagnostics fields default and update without persisting", () => {
  const saved = new Map<string, string>();
  const prevStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => {
        saved.set(k, v);
      },
    },
  });
  try {
    patch({
      programs: 12,
      geoBaseline: 40,
      texBaseline: 18,
      fpsHistory: [60, 58],
      msHistory: [16.7, 17.2],
      dprOverride: 1.3,
    });
    assert.equal(devState().programs, 12);
    assert.equal(devState().geoBaseline, 40);
    assert.equal(devState().texBaseline, 18);
    assert.deepEqual(devState().fpsHistory, [60, 58]);
    assert.deepEqual(devState().msHistory, [16.7, 17.2]);
    assert.equal(devState().dprOverride, 1.3);
    // none of the runtime fields should trigger a localStorage write
    assert.equal(saved.size, 0);

    resetPrefs();
    assert.equal(devState().dprOverride, null);
  } finally {
    if (prevStorage) {
      Object.defineProperty(globalThis, "localStorage", prevStorage);
    } else {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
  }
});

test("clampWalkSpeed and patch keep walkSpeed within bounds", () => {
  assert.equal(clampWalkSpeed(Number.NaN), 1);
  assert.equal(clampWalkSpeed(0), MIN_WALK_SPEED);
  assert.equal(clampWalkSpeed(99), MAX_WALK_SPEED);
  assert.equal(clampWalkSpeed(3.5), 3.5);
  assert.equal(clampOpacity(Number.NaN), MAX_PANEL_OPACITY);
  assert.equal(clampOpacity(0.1), MIN_PANEL_OPACITY);
  assert.equal(clampOpacity(1.5), MAX_PANEL_OPACITY);
  assert.equal(clampOpacity(0.65), 0.65);
  assert.equal(
    parsePrefs(JSON.stringify({ opacity: 0.1 })).opacity,
    MIN_PANEL_OPACITY,
  );
  assert.equal(
    parsePrefs(JSON.stringify({ opacity: "x" })).opacity,
    MAX_PANEL_OPACITY,
  );
  assert.equal(parsePrefs(JSON.stringify({ tab: "audio" })).tab, "audio");
  patch({ walkSpeed: 10, opacity: 0.2 });
  assert.equal(devState().walkSpeed, MAX_WALK_SPEED);
  assert.equal(devState().opacity, MIN_PANEL_OPACITY);
  // Node test runner has no import.meta.env.DEV, so getter safely returns 1
  assert.equal(getDevWalkSpeed(), 1);
  resetPrefs();
  assert.equal(devState().walkSpeed, 1);
  assert.equal(devState().opacity, MAX_PANEL_OPACITY);
});

test("nearestNpcTarget returns offset facing spot for closest finite NPC", () => {
  assert.equal(nearestNpcTarget(0, 0, []), null);
  assert.equal(nearestNpcTarget(0, 0, [{ x: Number.NaN, z: 1 }]), null);
  const picked = nearestNpcTarget(0, 0, [
    { x: 20, z: 0 },
    { x: 5, z: 0 },
  ]);
  assert.ok(picked);
  assert.ok(Math.abs(picked.x - 3.8) < 1e-9);
  assert.ok(Math.abs(picked.z) < 1e-9);
  assert.ok(Math.abs(picked.yaw - Math.PI / 2) < 1e-9);

  const overlapping = nearestNpcTarget(2, 3, [{ x: 2, z: 3 }], 1.5);
  assert.ok(overlapping);
  assert.ok(Math.abs(overlapping.x - 2) < 1e-9);
  assert.ok(Math.abs(overlapping.z - 4.5) < 1e-9);
  assert.ok(Math.abs(Math.abs(overlapping.yaw) - Math.PI) < 1e-9);
});

test("goAndTeleport travels first and teleports only after the new room mounts", () => {
  const calls: string[] = [];
  actions.teleportTo = (x, z) => calls.push(`tp ${x},${z}`);
  setDevRoom("city");
  // already there: teleports at once, no travel
  goAndTeleport("city", 1, 2, 0, (r) => calls.push(`go ${r}`), 0);
  assert.deepEqual(calls, ["tp 1,2"]);
  // another room: travels, parks the teleport
  calls.length = 0;
  goAndTeleport("plaza", 3, 4, 0, (r) => calls.push(`go ${r}`), 0);
  assert.deepEqual(calls, ["go plaza"]);
  // still in the old room: nothing applies
  assert.equal(applyPendingTeleport(1), false);
  goAndTeleport("plaza", 3, 4, 0, () => {}, 0);
  setDevRoom("plaza");
  assert.equal(applyPendingTeleport(1), true);
  assert.deepEqual(calls, ["go plaza", "tp 3,4"]);
  // consumed once, and stale ones are dropped
  assert.equal(applyPendingTeleport(1), false);
  goAndTeleport("city", 5, 6, 0, () => {}, 0);
  setDevRoom("city");
  assert.equal(applyPendingTeleport(60_000), false);
  actions.teleportTo = null;
});
