// The dev panel's remembered prefs and shared store: well-formed fields load,
// malformed fields fall back to defaults, patch notifies subscribers and
// persists only preference keys, and resetPrefs restores defaults while keeping
// the panel open.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PREFS,
  PREFS_KEY,
  actions,
  canvas,
  devState,
  parsePrefs,
  patch,
  resetPrefs,
  subscribe,
} from "./store.ts";

test("parsePrefs keeps well-formed fields", () => {
  const p = parsePrefs(
    JSON.stringify({
      open: true,
      minimized: true,
      tab: "render",
      wireframe: true,
      closed: ["go"],
      at: [10, 20],
    }),
  );
  assert.equal(p.open, true);
  assert.equal(p.minimized, true);
  assert.equal(p.tab, "render");
  assert.equal(p.wireframe, true);
  assert.equal(p.freeCam, false);
  assert.deepEqual(p.closed, ["go"]);
  assert.deepEqual(p.at, [10, 20]);
});

test("parsePrefs drops malformed fields and bad JSON", () => {
  const p = parsePrefs(
    JSON.stringify({
      open: "yes",
      minimized: 1,
      tab: "bogus",
      closed: ["go", 3],
      at: [1, "x"],
    }),
  );
  assert.equal(p.open, false);
  assert.equal(p.minimized, false);
  assert.equal(p.tab, "go");
  assert.deepEqual(p.closed, ["go"]);
  assert.equal(p.at, null);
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
  assert.equal(actions.focus, null);
});
