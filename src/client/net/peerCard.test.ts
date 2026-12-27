// Tests for the peerCard store and mute persistence: loads mutes from
// localStorage, toggles entries back, and tolerates failing writes.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { MUTES_KEY } from "../../net/mutes.ts";

describe("peerCard", () => {
  let original: PropertyDescriptor | undefined;
  let data: Map<string, string>;
  let failWrite = false;

  before(() => {
    original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    data = new Map<string, string>([[MUTES_KEY, JSON.stringify(["peer-a"])]]);
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (failWrite) throw new Error("quota");
          data.set(key, value);
        },
      },
    });
  });
  after(() => {
    if (original) {
      Object.defineProperty(globalThis, "localStorage", original);
    } else {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
  });

  test("persists toggled mutes back into localStorage", async () => {
    const mod = await import("./peerCard.ts");
    // Reset state in case an earlier test file imported peerCard.ts first
    // under `npm test` (--test-isolation=none).
    failWrite = false;
    mod.peerCard.set({ mutes: ["peer-a"] });
    assert.deepEqual(mod.peerCard.get().mutes, ["peer-a"]);

    mod.mute("peer-b");
    assert.deepEqual(mod.peerCard.get().mutes, ["peer-a", "peer-b"]);
    assert.deepEqual(JSON.parse(data.get(MUTES_KEY) ?? "[]"), [
      "peer-a",
      "peer-b",
    ]);

    mod.mute("peer-a");
    assert.deepEqual(mod.peerCard.get().mutes, ["peer-b"]);
  });

  test("updates in-memory mutes even when localStorage writes throw", async () => {
    const mod = await import("./peerCard.ts");
    mod.peerCard.set({ mutes: ["peer-b"] });
    failWrite = true;
    mod.mute("peer-c");
    assert.deepEqual(mod.peerCard.get().mutes, ["peer-b", "peer-c"]);
  });
});
