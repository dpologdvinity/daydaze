// Album snapshots: new ones go first, the album keeps only the latest, and stored
// entries are validated (jpeg or png data and a place).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addSnap,
  keepSnap,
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
