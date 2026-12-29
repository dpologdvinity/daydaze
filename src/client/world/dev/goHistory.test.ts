// Tests for the dev panel's Go / World pure helpers: recent jumps parsing,
// deduplication and capping, bookmark add/remove/validation, localStorage
// resilience, shareable URL builder, time scale clamping, and date validation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTimeScale } from "../../timeScale.ts";
import {
  BOOKMARKS_KEY,
  MAX_RECENT_JUMPS,
  RECENT_JUMPS_KEY,
  addBookmark,
  buildShareUrl,
  clampTimeScale,
  formatHourParam,
  isValidIsoDate,
  loadBookmarks,
  loadRecentJumps,
  parseBookmarks,
  parsePlayerPos,
  parseRecentJumps,
  recordRecentJump,
  removeBookmark,
  saveBookmarks,
  saveRecentJumps,
} from "./goHistory.ts";

function withMockStorage(
  initial: Record<string, string>,
  run: (saved: Map<string, string>) => void,
): void {
  const saved = new Map(Object.entries(initial));
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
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
    run(saved);
  } finally {
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
}

test("clampTimeScale bounds values and handles non-finite input", () => {
  assert.equal(clampTimeScale(0.01), 0.1);
  assert.equal(clampTimeScale(2.5), 2.5);
  assert.equal(clampTimeScale(99), 10);
  assert.equal(clampTimeScale(Number.NaN), 1);
  assert.equal(clampTimeScale(Infinity), 1);
});

test("buildShareUrl timescale above 1 round-trips through parseTimeScale", () => {
  const url = buildShareUrl({ timescale: 5 });
  assert.equal(parseTimeScale(url), 5);
  assert.equal(parseTimeScale("?timescale="), 1);
  assert.equal(parseTimeScale("?timescale=0.01"), 1);
  assert.equal(parseTimeScale("?timescale=11"), 1);
});

test("isValidIsoDate accepts real calendar dates and rejects invalid ones", () => {
  assert.equal(isValidIsoDate("2026-12-25"), true);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("12-25-2026"), false);
  assert.equal(isValidIsoDate(""), false);
});

test("formatHourParam formats and wraps hours to HH:MM", () => {
  assert.equal(formatHourParam(6), "06:00");
  assert.equal(formatHourParam(18.5), "18:30");
  assert.equal(formatHourParam(24), "00:00");
  assert.equal(formatHourParam(-1), "23:00");
});

test("parsePlayerPos parses formatted x,z strings and rejects invalid ones", () => {
  assert.deepEqual(parsePlayerPos("12.5, -4"), { x: 12.5, z: -4 });
  assert.deepEqual(parsePlayerPos("1, 2, 3"), { x: 1, z: 3 });
  assert.equal(parsePlayerPos("only-one"), null);
  assert.equal(parsePlayerPos("a, b"), null);
});

test("parseRecentJumps keeps valid items and drops malformed or bad JSON", () => {
  const valid = parseRecentJumps(
    JSON.stringify([
      { label: "plaza", room: "city", x: 1, z: 2, yaw: 0.5, at: 100 },
      { label: "club", room: "pulse", at: 90 },
      { label: "", room: "city", at: 80 },
      { room: "city", at: 70 },
      "bad",
      null,
    ]),
  );
  assert.equal(valid.length, 2);
  assert.deepEqual(valid[0], {
    label: "plaza",
    room: "city",
    x: 1,
    z: 2,
    yaw: 0.5,
    at: 100,
  });
  assert.deepEqual(valid[1], { label: "club", room: "pulse", at: 90 });
  assert.deepEqual(parseRecentJumps(null), []);
  assert.deepEqual(parseRecentJumps("{bad"), []);
  assert.deepEqual(parseRecentJumps("{}"), []);
});

test("recordRecentJump deduplicates, puts newest first, and caps at 8", () => {
  let list = recordRecentJump([], { label: "plaza", room: "city", at: 1 });
  list = recordRecentJump(list, { label: "pulse", room: "pulse", at: 2 });
  list = recordRecentJump(list, { label: "plaza", room: "city", at: 3 });
  assert.equal(list.length, 2);
  assert.equal(list[0]?.label, "plaza");
  assert.equal(list[0]?.at, 3);

  for (let i = 0; i < MAX_RECENT_JUMPS + 4; i++) {
    list = recordRecentJump(list, {
      label: `spot-${i}`,
      room: "city",
      x: i * 10,
      z: 0,
      at: 10 + i,
    });
  }
  assert.equal(list.length, MAX_RECENT_JUMPS);
  assert.equal(list[0]?.label, `spot-${MAX_RECENT_JUMPS + 3}`);
});

test("parseBookmarks, addBookmark, and removeBookmark manage bookmarks safely", () => {
  const parsed = parseBookmarks(
    JSON.stringify([
      {
        id: "b1",
        name: "Sunset",
        room: "city",
        x: 10,
        z: 20,
        yaw: 1.2,
        hour: 18.5,
        weather: "clear",
        cam: "1,2,3,4,5,6",
      },
      { id: "", name: "Bad", room: "city", x: 0, z: 0, yaw: 0 },
      "nope",
    ]),
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]?.name, "Sunset");
  assert.deepEqual(parseBookmarks("{"), []);

  const added = addBookmark(parsed, {
    id: "b2",
    name: "Rainy",
    room: "city",
    x: -5,
    z: 8,
    yaw: 0,
    hour: null,
    weather: "rain",
    cam: "",
  });
  assert.equal(added.length, 2);
  assert.equal(added[0]?.id, "b2");

  const generated = addBookmark([], {
    name: "   ",
    room: "city",
    x: 10.4,
    z: -2.6,
    yaw: 0,
    hour: Number.NaN,
    weather: null,
    cam: "",
  });
  assert.match(generated[0]?.id ?? "", /^bm-/);
  assert.equal(generated[0]?.name, "city (10, -3)");
  assert.equal(generated[0]?.hour, null);

  assert.deepEqual(parseBookmarks("[]"), []);
  assert.deepEqual(parseBookmarks("{}"), []);
  assert.deepEqual(
    parseBookmarks(
      JSON.stringify([
        { id: "c1", name: "NoOpt", room: "cafe", x: 1, z: 2, yaw: 0 },
      ]),
    ),
    [
      {
        id: "c1",
        name: "NoOpt",
        room: "cafe",
        x: 1,
        z: 2,
        yaw: 0,
        hour: null,
        weather: null,
        cam: "",
      },
    ],
  );
  assert.deepEqual(
    removeBookmark(added, "b1").map((b) => b.id),
    ["b2"],
  );
});

test("load/save helpers persist to localStorage and ignore failures", () => {
  withMockStorage({}, (saved) => {
    const jumps = recordRecentJump([], { label: "cafe", room: "cafe", at: 42 });
    saveRecentJumps(jumps);
    assert.ok(saved.has(RECENT_JUMPS_KEY));
    assert.equal(loadRecentJumps()[0]?.room, "cafe");

    const bms = addBookmark([], {
      id: "x1",
      name: "Roof",
      room: "rooftop",
      x: 1,
      z: 2,
      yaw: 0,
      hour: 21,
      weather: null,
      cam: "",
    });
    saveBookmarks(bms);
    assert.ok(saved.has(BOOKMARKS_KEY));
    assert.equal(loadBookmarks()[0]?.name, "Roof");
  });

  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    },
  });
  try {
    assert.deepEqual(loadRecentJumps(), []);
    assert.deepEqual(loadBookmarks(), []);
    assert.doesNotThrow(() =>
      saveRecentJumps([{ label: "a", room: "city", at: 1 }]),
    );
    assert.doesNotThrow(() => saveBookmarks([]));
  } finally {
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("buildShareUrl assembles query params and skips defaults", () => {
  assert.equal(
    buildShareUrl(
      {
        room: "city",
        x: 12.345,
        z: -4,
        yaw: 1.5,
        hour: 18.5,
        weather: "rain",
        cam: "1,2,3,4,5,6",
        timescale: 0.5,
        date: "2026-12-25",
      },
      "http://localhost:5173/?old=1#hash",
    ),
    "http://localhost:5173/?room=city&at=12.35%2C-4&yaw=1.5&time=18%3A30&weather=rain&cam=1%2C2%2C3%2C4%2C5%2C6&timescale=0.5&date=2026-12-25",
  );
  assert.equal(
    buildShareUrl({ room: "cafe", timescale: 1, date: "bad" }),
    "?room=cafe",
  );
  assert.equal(
    buildShareUrl({}, "http://localhost:5173/"),
    "http://localhost:5173/",
  );
  assert.equal(buildShareUrl({}), "");
});
