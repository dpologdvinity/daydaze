// Telescope sightings survive reloads and remain with their local save profile.
import test from "node:test";
import assert from "node:assert/strict";
import { SAVE_KEY } from "../../../game/save.ts";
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
  try {
    const moment = { hour: 22, rain: 0, day: 4 };
    values.set(SAVE_KEY, JSON.stringify({ profileId: "profile-one" }));
    assert.deepEqual(keepSkySighting([], "orion", moment), ["orion"]);
    assert.deepEqual(readSkyJournal(), ["orion"]);
    const previousKey = skyProfileKey();
    values.set(SAVE_KEY, JSON.stringify({ profileId: "profile-two" }));
    assert.deepEqual(
      keepSkySighting(["orion"], "moon", moment, previousKey),
      [],
    );
    assert.deepEqual(readSkyJournal(), []);
    assert.deepEqual(keepSkySighting([], "moon", moment), ["moon"]);
    values.set(SAVE_KEY, JSON.stringify({ profileId: "profile-one" }));
    assert.deepEqual(readSkyJournal(), ["orion"]);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
