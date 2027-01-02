// Cloud save sync: bursts upload once after a quiet spell, flush sends at once,
// and saves go up only for an account whose cloud save has loaded.
import assert from "node:assert/strict";
import { purchaseApartment } from "../../game/home/propertyCatalog.ts";
import { test } from "node:test";
import { createDefaultSave, loadSave } from "../../game/save.ts";
import { cleanStrainCollection } from "../../game/economy/inventory.ts";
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

test("mergePlayerCloudSave keeps remote courier escrow deducted when local coins change during fetch", () => {
  const base = createDefaultSave("Kai");
  base.coins = 100;
  const current = { ...base, coins: 120 }; // earned +20 while fetch was pending
  const cloudRun = { drop: 0, endsAt: 100_000, health: 100 };
  const cloud = {
    ...base,
    coins: 50, // 50-coin courier deposit already deducted on cloud
    courier: { run: cloudRun, result: null, reputation: 0 },
  };
  const res = mergePlayerCloudSave(base, current, cloud);
  assert.equal(res.save.coins, 70);
  assert.deepEqual(res.save.courier, cloud.courier);
  assert.equal(res.dirty, true);

  // Overspending locally floors reconciled coins at 0 rather than going negative.
  const spent = { ...base, coins: 10 };
  const floored = mergePlayerCloudSave(base, spent, cloud);
  assert.equal(floored.save.coins, 0);
  assert.deepEqual(floored.save.courier, cloud.courier);
});

test("mergePlayerCloudSave keeps local courier contract and deposit delta when cloud has no active run", () => {
  const base = createDefaultSave("Kai");
  base.coins = 100;
  const localRun = { drop: 1, endsAt: 150_000, health: 90 };
  const current = {
    ...base,
    coins: 50, // -50 deposit paid locally
    courier: { run: localRun, result: null, reputation: 1 },
  };
  const cloud = { ...base, coins: 110 }; // +10 reward on cloud
  const res = mergePlayerCloudSave(base, current, cloud);
  assert.equal(res.save.coins, 60);
  assert.deepEqual(res.save.courier, current.courier);
  assert.equal(res.dirty, true);
});

test("mergePlayerCloudSave picks cloud for both wallet and escrow on divergent active runs or account switch", () => {
  const base = createDefaultSave("Kai");
  base.coins = 100;
  const localRun = { drop: 1, endsAt: 150_000, health: 90 };
  const cloudRun = { drop: 2, endsAt: 160_000, health: 80 };
  const current = {
    ...base,
    coins: 50,
    courier: { run: localRun, result: null, reputation: 0 },
  };
  const cloud = {
    ...base,
    coins: 40,
    courier: { run: cloudRun, result: null, reputation: 2 },
  };
  const divergent = mergePlayerCloudSave(base, current, cloud);
  assert.equal(divergent.save.coins, 40);
  assert.deepEqual(divergent.save.courier, cloud.courier);
  assert.equal(divergent.dirty, false);

  // Account switch never leaks previous account's coins or courier run.
  const otherCloud = {
    ...createDefaultSave("Other"),
    coins: 300,
    courier: { run: cloudRun, result: null, reputation: 5 },
  };
  const switched = mergePlayerCloudSave(base, current, otherCloud);
  assert.equal(switched.save.coins, 300);
  assert.deepEqual(switched.save.courier, otherCloud.courier);
  assert.equal(switched.dirty, false);
});

test("mergePlayerCloudSave keeps local delivery payout when finishing the same active cloud run", () => {
  const activeRun = { drop: 0, endsAt: 100_000, health: 100 };
  const base = {
    ...createDefaultSave("Kai"),
    coins: 50,
    courier: { run: activeRun, result: null, reputation: 0 },
  };
  const current = {
    ...base,
    coins: 300, // delivered +250 payout locally while fetch was pending
    courier: { run: null, result: "delivered" as const, reputation: 1 },
  };
  const cloud = { ...base };
  const res = mergePlayerCloudSave(base, current, cloud);
  assert.equal(res.save.coins, 300);
  assert.deepEqual(res.save.courier, current.courier);
  assert.equal(res.dirty, true);
});

test("photo assignments merge with the same profile and stay private across account switches", () => {
  const photoSave = createDefaultSave("Mango");
  const cloud = loadSave(
    JSON.stringify({
      ...photoSave,
      profileId: "cloud-one",
      photoAssignments: ["marina-sunrise"],
    }),
    photoSave.name,
  );
  const local = loadSave(
    JSON.stringify({
      ...photoSave,
      profileId: "cloud-one",
      photoAssignments: ["museum-archive"],
    }),
    photoSave.name,
  );
  const merged = mergePlayerCloudSave(photoSave, local, cloud);
  assert.deepEqual(merged.save.photoAssignments, [
    "marina-sunrise",
    "museum-archive",
  ]);
  assert.equal(merged.dirty, true);
  const switched = mergePlayerCloudSave(
    photoSave,
    { ...local, profileId: "other-cloud" },
    cloud,
  );
  assert.deepEqual(switched.save.photoAssignments, ["marina-sunrise"]);
});

test("captures during a profile switch never enter the new account", () => {
  const initial = createDefaultSave("Mango");
  const base = loadSave(
    JSON.stringify({
      ...initial,
      profileId: "local-old",
      photoAssignments: ["museum-archive"],
    }),
    initial.name,
  );
  const current = loadSave(
    JSON.stringify({
      ...base,
      photoAssignments: ["museum-archive", "beachside-sunset"],
    }),
    initial.name,
  );
  const cloud = loadSave(
    JSON.stringify({
      ...initial,
      profileId: "cloud-new",
      photoAssignments: ["marina-sunrise"],
    }),
    initial.name,
  );
  assert.deepEqual(
    mergePlayerCloudSave(base, current, cloud).save.photoAssignments,
    ["marina-sunrise"],
  );
});

test("car meet journals remain monotonic for the same identity and private across profile switches", () => {
  const base = createDefaultSave("Mango");
  const current = loadSave(
    JSON.stringify({
      ...base,
      profileId: "one-profile",
      carMeets: { slot: 20, attended: 5 },
    }),
    base.name,
  );
  const cloud = loadSave(
    JSON.stringify({
      ...base,
      profileId: "one-profile",
      carMeets: { slot: 19, attended: 4 },
    }),
    base.name,
  );
  assert.deepEqual(
    mergePlayerCloudSave(current, current, cloud).save.carMeets,
    current.carMeets,
  );
  assert.deepEqual(
    mergePlayerCloudSave(current, current, {
      ...cloud,
      profileId: "other-profile",
    }).save.carMeets,
    cloud.carMeets,
  );
});

test("a local setting change and a new photo both survive one cloud merge", () => {
  const base = createDefaultSave("Mango");
  const cloud = loadSave(
    JSON.stringify({ ...base, profileId: "same-profile" }),
    base.name,
  );
  const current = loadSave(
    JSON.stringify({
      ...cloud,
      settings: { ...cloud.settings, muted: !cloud.settings.muted },
      photoAssignments: ["museum-archive"],
    }),
    base.name,
  );
  const merged = mergePlayerCloudSave(cloud, current, cloud);
  assert.equal(merged.dirty, true);
  assert.equal(merged.save.settings.muted, current.settings.muted);
  assert.deepEqual(merged.save.photoAssignments, ["museum-archive"]);
});

test("only an explicit flush marks the upload as unloading", () => {
  const flags: boolean[] = [];
  const timers = fakeTimers();
  const sync = createSaveSync<number>({
    put: (_v, unloading) => void flags.push(unloading),
    delayMs: 3000,
    timers,
  });
  sync.push(1);
  timers.advance(3000);
  sync.push(2);
  sync.flush(true);
  assert.deepEqual(flags, [false, true]);
});

test("simultaneous apartment purchases do not debit the fetched wallet twice", () => {
  const base = { ...createDefaultSave("Mango"), coins: 600 };
  const current = purchaseApartment(base, 1);
  const cloud = purchaseApartment(base, 2);
  assert.ok(current && cloud);
  const merged = mergePlayerCloudSave(base, current, cloud);
  assert.equal(merged.save.coins, 100);
  assert.ok(merged.save.holdings?.apartment);
  const switched = mergePlayerCloudSave(
    base,
    current,
    createDefaultSave("Other"),
  );
  assert.equal(switched.save.holdings, undefined);
  assert.deepEqual(switched.save.stash, createDefaultSave("Other").stash);
});

test("a property purchase during a same-account fetch preserves the server's other furnishings", () => {
  const base = { ...createDefaultSave("Mango"), coins: 600 };
  const current = purchaseApartment(base, 1);
  assert.ok(current);
  // The server had another purchase before the local apartment purchase.
  const cloud = {
    ...base,
    stash: { ...base.stash, "wall-neon": 3, "coffee-table": 1 },
    coins: 550,
  };
  const merged = mergePlayerCloudSave(base, current, cloud);
  assert.equal(merged.save.coins, 50);
  assert.ok(merged.save.holdings?.apartment);
  assert.equal(merged.save.stash["wall-neon"], 3);
  assert.equal(merged.save.stash["coffee-table"], 1);
  assert.equal(merged.save.stash["sofa-corner"], 1);
});

test("a property purchase retains both unrelated local and remote furnishing edits", () => {
  const base = { ...createDefaultSave("Mango"), coins: 600 };
  const bought = purchaseApartment(base, 1);
  assert.ok(bought);
  const current = { ...bought, coins: 50, stash: { ...bought.stash, lamp: 2 } };
  const cloud = {
    ...base,
    coins: 550,
    stash: { ...base.stash, "coffee-table": 1 },
  };
  const merged = mergePlayerCloudSave(base, current, cloud);
  assert.equal(merged.save.coins, 0);
  assert.equal(merged.save.stash.lamp, 2);
  assert.equal(merged.save.stash["coffee-table"], 1);
  assert.equal(merged.save.stash["sofa-corner"], 1);
});

test("an existing owner keeps ordinary stash edits without another purchase merge", () => {
  const base = purchaseApartment(
    { ...createDefaultSave("Mango"), coins: 700 },
    1,
  );
  assert.ok(base);
  const current = { ...base, coins: 175, stash: { ...base.stash, lamp: 2 } };
  const merged = mergePlayerCloudSave(base, current, base);
  assert.equal(merged.save.coins, 175);
  assert.equal(merged.save.stash.lamp, 2);
  assert.equal(merged.save.holdings?.apartment?.updatedAt, 1);
});

test("secret journals keep the furthest step for the same profile and stay private on switch", () => {
  const base = { ...createDefaultSave("Mango"), profileId: "same-profile" };
  const current = {
    ...base,
    secretChains: { steps: { lantern: 3 }, keepsakes: [] },
  };
  const cloud = {
    ...base,
    secretChains: { steps: { lantern: 1 }, keepsakes: [] },
  };
  const merged = mergePlayerCloudSave(base, current, cloud);
  assert.deepEqual(merged.save.secretChains, current.secretChains);
  assert.equal(merged.dirty, true);
  assert.deepEqual(
    mergePlayerCloudSave(current, cloud, current).save.secretChains,
    current.secretChains,
  );
  const other = { ...createDefaultSave("Other"), profileId: "other-profile" };
  assert.equal(
    mergePlayerCloudSave(base, current, other).save.secretChains,
    undefined,
  );
});
