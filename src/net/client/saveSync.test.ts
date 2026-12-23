// Cloud save sync: bursts upload once after a quiet spell, flush sends at once,
// and saves go up only for an account whose cloud save has loaded.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createDefaultSave } from "../../game/save.ts";
import { cleanStrainCollection } from "../../game/inventory.ts";
import {
  createSaveSync,
  mayPush,
  mergeCloudSave,
  mergePlayerCloudSave,
  stillReady,
} from "./saveSync.ts";

function fakeTimers() {
  let now = 0;
  const due: { at: number; fn: () => void; id: number }[] = [];
  let next = 1;
  return {
    set: (fn: () => void, ms: number) => {
      due.push({ at: now + ms, fn, id: next });
      return next++;
    },
    clear: (id: number) => {
      const i = due.findIndex((d) => d.id === id);
      if (i >= 0) due.splice(i, 1);
    },
    advance(ms: number) {
      now += ms;
      for (const d of [...due].filter((d) => d.at <= now)) {
        due.splice(due.indexOf(d), 1);
        d.fn();
      }
    },
  };
}

test("a burst of changes goes up once, the latest, after the quiet spell", () => {
  const sent: number[] = [];
  const timers = fakeTimers();
  const sync = createSaveSync<number>({
    put: (v) => void sent.push(v),
    delayMs: 3000,
    timers,
  });
  sync.push(1);
  timers.advance(1000);
  sync.push(2);
  timers.advance(2999);
  assert.deepEqual(sent, []);
  timers.advance(1);
  assert.deepEqual(sent, [2]);
});

test("flush sends what's waiting now; cancel drops it", () => {
  const sent: number[] = [];
  const timers = fakeTimers();
  const sync = createSaveSync<number>({
    put: (v) => void sent.push(v),
    delayMs: 3000,
    timers,
  });
  sync.push(5);
  sync.flush();
  assert.deepEqual(sent, [5]);
  sync.flush();
  assert.deepEqual(sent, [5]);
  sync.push(6);
  sync.cancel();
  timers.advance(5000);
  assert.deepEqual(sent, [5]);
});

test("saves go up only for an account whose cloud save has loaded", () => {
  const account = { id: "u_a", name: "Kai", isGuest: false, isAdmin: false };
  assert.equal(mayPush(null, true), false);
  assert.equal(mayPush({ ...account, isGuest: true }, true), false);
  // signed in, but the account's own save hasn't come down yet
  assert.equal(mayPush(account, false), false);
  assert.equal(mayPush(account, true), true);
});

test("a refresh as the same account keeps the save loaded; a new one starts over", () => {
  const a = { id: "u_a" };
  assert.equal(stillReady(a, true, { id: "u_a" }), true);
  assert.equal(stillReady(a, true, { id: "u_b" }), false);
  assert.equal(stillReady(a, true, null), false);
  assert.equal(stillReady(null, false, a), false);
});

test("mergeCloudSave returns cloud untouched when no local edits happened", () => {
  const base = { coins: 10, closet: ["a"], progression: { xp: 1 } };
  const cloud = { coins: 50, closet: ["b"], progression: { xp: 9 } };
  const res = mergeCloudSave(base, base, cloud, ["progression"]);
  assert.equal(res.save, cloud);
  assert.equal(res.dirty, false);
});

test("mergeCloudSave preserves local edits made while the cloud fetch was pending", () => {
  const base = { coins: 10, closet: ["a"], progression: { xp: 1 } };
  const current = {
    coins: 10,
    closet: ["a", "new-look"],
    progression: { xp: 99 },
  };
  const cloud = { coins: 50, closet: ["b"], progression: { xp: 9 } };
  const res = mergeCloudSave(base, current, cloud, ["progression"]);
  assert.deepEqual(res.save, {
    coins: 50,
    closet: ["a", "new-look"],
    progression: { xp: 9 },
  });
  assert.equal(res.dirty, true);
});

test("mergeCloudSave keeps cloud cleanly if only server-owned keys changed", () => {
  const base = { coins: 10, progression: { xp: 1 } };
  const current = { coins: 10, progression: { xp: 5 } };
  const cloud = { coins: 50, progression: { xp: 9 } };
  const res = mergeCloudSave(base, current, cloud, ["progression"]);
  assert.deepEqual(res.save, cloud);
  assert.equal(res.dirty, false);
});

test("mergeCloudSave preserves local key deletions made during fetch", () => {
  const base: Record<string, unknown> = { coins: 10, temp: "old" };
  const current: Record<string, unknown> = { coins: 10 };
  const cloud: Record<string, unknown> = { coins: 50, temp: "cloud" };
  const res = mergeCloudSave(base, current, cloud);
  assert.deepEqual(res.save, { coins: 50 });
  assert.equal("temp" in res.save, false);
  assert.equal(res.dirty, true);
});

test("merging an account save keeps cloud strain discoveries and only new local entries", () => {
  const base = {
    ...createDefaultSave("Previous Player"),
    strainCollection: cleanStrainCollection(["moonlit-linen"]),
  };
  const current = {
    ...base,
    strainCollection: cleanStrainCollection(["moonlit-linen", "mango-mosaic"]),
  };
  const cloud = {
    ...createDefaultSave("Kai"),
    strainCollection: cleanStrainCollection(["velvet-orbit"]),
  };
  const res = mergePlayerCloudSave(base, current, cloud);
  assert.deepEqual(res.save.strainCollection, ["mango-mosaic", "velvet-orbit"]);
  assert.equal(res.dirty, true);
  assert.deepEqual(mergePlayerCloudSave(base, base, cloud), {
    save: cloud,
    dirty: false,
  });
  const alreadyDiscovered = {
    ...cloud,
    strainCollection: res.save.strainCollection,
  };
  assert.deepEqual(mergePlayerCloudSave(base, current, alreadyDiscovered), {
    save: alreadyDiscovered,
    dirty: false,
  });
});

test("merging the same player's cloud save retains unconfirmed local discoveries after reload", () => {
  const local = createDefaultSave("Collector");
  local.strainCollection = ["mango-mosaic"];
  const cloud = createDefaultSave("Collector");
  cloud.strainCollection = ["velvet-orbit"];
  const res = mergePlayerCloudSave(local, local, cloud);
  assert.deepEqual(res.save.strainCollection, ["mango-mosaic", "velvet-orbit"]);
  assert.equal(res.dirty, true);
});

test("strain-aware cloud merging retains the server-owned hobby wallet marker", () => {
  const base = { ...createDefaultSave("Collector"), hobbyCoins: 0 };
  const current = {
    ...base,
    hobbyCoins: 100,
    strainCollection: cleanStrainCollection(["mango-mosaic"]),
  };
  const cloud = {
    ...base,
    hobbyCoins: 200,
    strainCollection: cleanStrainCollection(["velvet-orbit"]),
  };
  const merged = mergePlayerCloudSave(base, current, cloud, ["hobbyCoins"]);
  assert.equal(merged.save.hobbyCoins, 200);
  assert.deepEqual(merged.save.strainCollection, [
    "mango-mosaic",
    "velvet-orbit",
  ]);
  assert.equal(merged.dirty, true);
});
