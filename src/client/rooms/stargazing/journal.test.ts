// Telescope sightings survive reloads and remain with their local save profile.
import test from "node:test";
import assert from "node:assert/strict";
import { account } from "../../net/account.ts";
import { SAVE_KEY } from "../../../game/core/save.ts";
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
