// Telescope sightings survive reloads and remain with their local save profile.
import test from "node:test";
import assert from "node:assert/strict";
import { account } from "../../../net/account.ts";
import { SAVE_KEY } from "../../../../game/save.ts";
import { keepSkySighting, readSkyJournal, skyProfileKey } from "./journal.ts";

test("different local profiles retain independent sky journals", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  const previousAccount = account.get();
  try {
    const moment = { hour: 22, rain: 0, day: 4 };
    values.set(SAVE_KEY, JSON.stringify({ profileId: "profile-one" }));
    assert.deepEqual(keepSkySighting([], "orion", moment).journal, ["orion"]);
    assert.deepEqual(readSkyJournal(), ["orion"]);
    const previousKey = skyProfileKey();
    values.set(SAVE_KEY, JSON.stringify({ profileId: "profile-two" }));
    assert.deepEqual(
      keepSkySighting(["orion"], "moon", moment, previousKey).journal,
      [],
    );
    assert.deepEqual(readSkyJournal(), []);
    assert.deepEqual(keepSkySighting([], "moon", moment).journal, ["moon"]);
    values.set(SAVE_KEY, JSON.stringify({ profileId: "profile-one" }));
    assert.deepEqual(readSkyJournal(), ["orion"]);
    values.set(SAVE_KEY, "{}");
    account.set({
      me: { id: "first", name: "First", isGuest: false, isAdmin: false },
    });
    assert.deepEqual(keepSkySighting([], "moon", moment).journal, ["moon"]);
    const firstKey = skyProfileKey();
    account.set({
      me: { id: "second", name: "Second", isGuest: false, isAdmin: false },
    });
    assert.deepEqual(
      keepSkySighting(["moon"], "orion", moment, firstKey).journal,
      [],
    );
    assert.deepEqual(keepSkySighting([], "orion", moment).journal, ["orion"]);
    account.set({
      me: { id: "first", name: "First", isGuest: false, isAdmin: false },
    });
    assert.deepEqual(readSkyJournal(), ["moon"]);
    // Separate stale tabs write distinct keys without replacing one another.
    assert.equal(keepSkySighting([], "orion", moment).saved, true);
    assert.deepEqual(readSkyJournal(), ["orion", "moon"]);
    const storage = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: storage.getItem,
        setItem: () => {
          throw new Error("quota");
        },
      },
    });
    const failed = keepSkySighting([], "cassiopeia", moment);
    assert.equal(failed.saved, false);
    assert.equal(failed.journal.includes("cassiopeia"), false);
  } finally {
    account.set(previousAccount);
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("storage errors, guest accounts, legacy entries, and unchanged sightings behave safely", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map<string, string>();
  let writes = 0;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        writes++;
        values.set(key, value);
      },
    },
  });
  const previousAccount = account.get();
  try {
    // Guest account falls through to save profileId, then guest fallback.
    account.set({
      me: { id: "guest-1", name: "Guest", isGuest: true, isAdmin: false },
    });
    assert.equal(skyProfileKey(), "daydaze-sky-v1:guest");
    values.set(SAVE_KEY, JSON.stringify({ profileId: "local-id" }));
    assert.equal(skyProfileKey(), "daydaze-sky-v1:local-id");
    values.set(SAVE_KEY, JSON.stringify({ profileId: "bad id!" }));
    assert.equal(skyProfileKey(), "daydaze-sky-v1:guest");
    values.set(SAVE_KEY, "{not-json");
    assert.equal(skyProfileKey(), "daydaze-sky-v1:guest");

    // Merges legacy array with per-target "1" keys, deduplicating and ignoring invalid values.
    const key = skyProfileKey();
    values.set(key, JSON.stringify(["orion", "moon", "not-a-target"]));
    values.set(`${key}:moon`, "1");
    values.set(`${key}:ursa`, "1");
    values.set(`${key}:taurus`, "0");
    assert.deepEqual(readSkyJournal(key), ["orion", "moon", "ursa"]);

    // Already-known or unobservable sighting succeeds without writing storage.
    const night = { hour: 22, rain: 0, day: 4 };
    const day = { hour: 12, rain: 0, day: 4 };
    assert.deepEqual(keepSkySighting([], "orion", night, key), {
      journal: ["orion", "moon", "ursa"],
      saved: true,
    });
    assert.deepEqual(keepSkySighting([], "taurus", day, key), {
      journal: ["orion", "moon", "ursa"],
      saved: true,
    });
    assert.equal(writes, 0);

    // Malformed legacy JSON and throwing storage both return empty journals.
    values.set(key, "[broken");
    assert.deepEqual(readSkyJournal(key), []);
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => {
          throw new Error("storage disabled");
        },
        setItem: () => {
          throw new Error("storage disabled");
        },
      },
    });
    assert.equal(skyProfileKey(), "daydaze-sky-v1:guest");
    assert.deepEqual(readSkyJournal(), []);
  } finally {
    account.set(previousAccount);
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
