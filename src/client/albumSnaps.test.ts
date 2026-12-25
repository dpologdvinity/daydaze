// Album snapshots: new ones go first, the album keeps only the latest, and stored
// entries are validated (jpeg or png data and a place).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addSnap,
  keepSnap,
  loadSnaps,
  framedSnaps,
  frameSnap,
  FRAME_LIMIT,
  setSnapFramed,
  mergeSnaps,
  parseSnaps,
  SNAP_LIMIT,
  snaps,
} from "./albumSnaps.ts";

const snap = (n: number) => ({
  src: `data:image/jpeg;base64,${n}`,
  place: `Place ${n}`,
  at: n,
});

test("new snapshots go first, and the album keeps only the latest", () => {
  let album: ReturnType<typeof parseSnaps> = [];
  for (let n = 1; n <= SNAP_LIMIT + 3; n++) album = addSnap(album, snap(n));
  assert.equal(album.length, SNAP_LIMIT);
  assert.equal(album[0]?.at, SNAP_LIMIT + 3);
  assert.equal(album.at(-1)?.at, 4);
});

test("stored snapshots are validated: only jpeg or png data and a place", () => {
  const good = snap(1);
  const raw = JSON.stringify([
    good,
    { src: "https://evil.example/x.png", place: "x", at: 2 },
    { src: "data:image/jpeg;base64,AA", place: 5, at: 3 },
    "nope",
  ]);
  assert.deepEqual(parseSnaps(raw), [good]);
  assert.deepEqual(parseSnaps("{broken"), []);
  assert.deepEqual(parseSnaps(null), []);
});

test("booth capture identities prevent a repeat snapshot", () => {
  const first = { ...snap(1), id: "booth-1" };
  assert.deepEqual(addSnap([first], { ...snap(2), id: "booth-1" }), [first]);
  assert.deepEqual(parseSnaps(JSON.stringify([first, { ...snap(2), id: 5 }])), [
    first,
  ]);
});

test("a failed storage write preserves the print for this visit", () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const state = snaps.get();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {
        throw new Error("Storage is full");
      },
    },
  });
  try {
    snaps.set({ list: [], loaded: false });
    const print = { ...snap(1), id: "booth-1" };
    assert.equal(keepSnap(print), false);
    assert.deepEqual(snaps.get().list, [print]);
  } finally {
    snaps.set(state);
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("a stale tab merges photos saved by another tab before writing", () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const state = snaps.get();
  const other = { ...snap(2), id: "booth-other" };
  let stored = JSON.stringify([other, snap(1)]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => stored,
      setItem: (_key: string, value: string) => {
        stored = value;
      },
    },
  });
  try {
    snaps.set({ list: [snap(1)], loaded: true });
    assert.equal(keepSnap({ ...snap(3), id: "booth-new" }), true);
    assert.deepEqual(parseSnaps(stored), [
      { ...snap(3), id: "booth-new" },
      other,
      snap(1),
    ]);
  } finally {
    snaps.set(state);
    if (prev) Object.defineProperty(globalThis, "localStorage", prev);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("concurrent album writes converge without duplicate session identities", () => {
  const first = { ...snap(1), id: "same-session" };
  const second = { ...snap(2), id: "other-session" };
  const third = snap(3);
  assert.deepEqual(mergeSnaps([third, first], [second, first]), [
    third,
    second,
    first,
  ]);
  assert.deepEqual(mergeSnaps([second, first], [third, first]), [
    third,
    second,
    first,
  ]);
  assert.deepEqual(mergeSnaps([first], [{ ...first, at: 20 }]), [first]);
});

test("storage events reconcile simultaneous album writes and update open galleries", () => {
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const oldStorage = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  const state = snaps.get();
  const events = new EventTarget();
  let stored: string | null = JSON.stringify([snap(1)]);
  let writes = 0;
  let blocked = false;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: events,
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => {
        if (blocked) throw new Error("Storage is blocked");
        return stored;
      },
      setItem: (_key: string, value: string) => {
        stored = value;
        writes++;
      },
    },
  });
  const notify = (key: string | null, newValue: string | null) =>
    events.dispatchEvent(
      Object.assign(new Event("storage"), { key, newValue }),
    );
  try {
    snaps.set({ list: [], loaded: false });
    loadSnaps();
    assert.deepEqual(snaps.get().list, [snap(1)]);
    notify("unrelated", null);
    assert.deepEqual(snaps.get().list, [snap(1)]);
    // Another tab's newer write may already have replaced the event value.
    stored = JSON.stringify([snap(3)]);
    notify("daydaze-album-v1", JSON.stringify([snap(2)]));
    assert.deepEqual(snaps.get().list, [snap(3), snap(2), snap(1)]);
    assert.deepEqual(parseSnaps(stored), snaps.get().list);
    assert.equal(writes, 1);
    notify("daydaze-album-v1", stored);
    assert.equal(writes, 1, "a reconciled write must not cause another write");
    stored = null;
    notify(null, null);
    assert.deepEqual(snaps.get().list, []);
    // An event queued before the deletion must not recreate the cleared album.
    notify("daydaze-album-v1", JSON.stringify([snap(1)]));
    assert.deepEqual(snaps.get().list, []);
    assert.equal(stored, null);
    // A stale deletion event must not erase a newer album.
    stored = JSON.stringify([snap(4)]);
    notify("daydaze-album-v1", null);
    assert.deepEqual(snaps.get().list, [snap(4)]);
    blocked = true;
    notify("daydaze-album-v1", JSON.stringify([snap(5)]));
    assert.deepEqual(snaps.get().list, [snap(4)]);
    snaps.set({ list: [], loaded: false });
    loadSnaps();
    assert.deepEqual(snaps.get().list, []);
  } finally {
    snaps.set(state);
    if (oldWindow) Object.defineProperty(globalThis, "window", oldWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (oldStorage)
      Object.defineProperty(globalThis, "localStorage", oldStorage);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("framed apartment prints stay in the bounded album through later captures", () => {
  const first = snap(1);
  let album = setSnapFramed([first], first, true);
  for (let i = 2; i <= SNAP_LIMIT + 3; i++) album = addSnap(album, snap(i));
  assert.equal(album.length, SNAP_LIMIT);
  assert.deepEqual(framedSnaps(album), [{ ...first, framed: true }]);
  const restored = parseSnaps(JSON.stringify(album));
  assert.deepEqual(framedSnaps(restored), framedSnaps(album));
  const unframed = setSnapFramed(restored, first, false);
  assert.deepEqual(framedSnaps(unframed), []);
  assert.deepEqual(
    parseSnaps(JSON.stringify([{ ...first, framed: "yes" }])),
    [],
  );
});

test("the wall caps stored frame selections and supports an empty explicit selection", () => {
  const records = Array.from({ length: FRAME_LIMIT + 2 }, (_, i) => ({
    ...snap(i),
    framed: true,
  }));
  const trimmed = parseSnaps(JSON.stringify(records));
  assert.equal(trimmed.filter((item) => item.framed).length, FRAME_LIMIT);
  assert.equal(trimmed[FRAME_LIMIT]?.framed, false);
  assert.equal(setSnapFramed(trimmed, snap(100), true), trimmed);
  assert.equal(setSnapFramed(trimmed, trimmed[0], true), trimmed);
  assert.equal(setSnapFramed(trimmed, trimmed[FRAME_LIMIT], true), trimmed);
  assert.deepEqual(framedSnaps([snap(9)]), [snap(9)]);
  assert.deepEqual(mergeSnaps([{ ...snap(2), at: 1 }], [snap(1)]), [
    snap(1),
    { ...snap(2), at: 1 },
  ]);
});

test("wall button persists framing and clearing with fresh storage", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const state = snaps.get();
  const item = snap(1);
  let value = JSON.stringify([item]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => value,
      setItem: (_key: string, raw: string) => {
        value = raw;
      },
    },
  });
  try {
    snaps.set({ list: [item], loaded: true });
    frameSnap(item, true);
    assert.deepEqual(framedSnaps(parseSnaps(value)), [
      { ...item, framed: true },
    ]);
    frameSnap(item, false);
    assert.deepEqual(framedSnaps(parseSnaps(value)), []);
  } finally {
    snaps.set(state);
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("stored snapshots that are not a list are discarded", () => {
  assert.deepEqual(parseSnaps('{"a":1}'), []);
  assert.deepEqual(parseSnaps("7"), []);
});
