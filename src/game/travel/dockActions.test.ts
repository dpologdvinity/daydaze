// Dock actions: the lowest priority number is the primary, the rest keep priority
// order, and the input is never reordered in place.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dockSlots,
  layoutActions,
  splitActions,
  type DockAction,
} from "./dockActions.ts";

const a = (id: string, priority: number): DockAction => ({ id, priority });

test("no actions: nothing to show", () => {
  assert.deepEqual(splitActions([]), { primary: null, more: [] });
});

test("one action is the primary and there is no more menu", () => {
  assert.deepEqual(splitActions([a("seat", 2)]), {
    primary: a("seat", 2),
    more: [],
  });
});

test("the lowest priority number is the primary; the rest keep priority order", () => {
  const { primary, more } = splitActions([
    a("drive", 3),
    a("el-y", 0.1),
    a("taxi", 1),
    a("el-x", 0),
  ]);
  assert.equal(primary?.id, "el-x");
  assert.deepEqual(
    more.map((m) => m.id),
    ["el-y", "taxi", "drive"],
  );
});

test("equal priorities keep the order they were given in", () => {
  const { primary, more } = splitActions([a("b", 1), a("c", 1), a("a", 1)]);
  assert.equal(primary?.id, "b");
  assert.deepEqual(
    more.map((m) => m.id),
    ["c", "a"],
  );
});

test("the input is not reordered in place", () => {
  const input = [a("z", 2), a("y", 1)];
  splitActions(input);
  assert.deepEqual(
    input.map((x) => x.id),
    ["z", "y"],
  );
});

test("a desktop bar shows three actions and a phone bar two", () => {
  assert.equal(dockSlots(false), 3);
  assert.equal(dockSlots(true), 2);
});

test("the bar shows the first slots in rank order and folds the rest", () => {
  const acts = [a("seat", 3), a("drive", 2), a("taxi", 1), a("el", 0)];
  const { shown, more } = layoutActions(acts, 3);
  assert.deepEqual(
    shown.map((x) => x.id),
    ["el", "taxi", "drive"],
  );
  assert.deepEqual(
    more.map((x) => x.id),
    ["seat"],
  );
  const phone = layoutActions(acts, 2);
  assert.deepEqual(
    phone.shown.map((x) => x.id),
    ["el", "taxi"],
  );
  assert.deepEqual(
    phone.more.map((x) => x.id),
    ["drive", "seat"],
  );
});

test("fewer actions than slots fold nothing, and none shows nothing", () => {
  assert.deepEqual(layoutActions([a("seat", 3)], 3), {
    shown: [a("seat", 3)],
    more: [],
  });
  assert.deepEqual(layoutActions([], 3), { shown: [], more: [] });
});

test("a slot count below one still shows the primary", () => {
  const { shown, more } = layoutActions([a("b", 2), a("a", 1)], 0);
  assert.deepEqual(
    shown.map((x) => x.id),
    ["a"],
  );
  assert.deepEqual(
    more.map((x) => x.id),
    ["b"],
  );
});
