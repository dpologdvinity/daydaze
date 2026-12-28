// Street food ambience is local and fades as the player moves away.
import assert from "node:assert/strict";
import { test } from "node:test";
import { STREET_PROPS } from "../game/city/street/meshyStreet.ts";
import { FOOD_CARTS } from "../game/city/street/vendors.ts";
import { createVendorSoundPlayer, vendorSoundAt } from "./streetFoodSound.ts";
import type { OneShotId } from "./soundFiles.ts";

test("cooking and concession sounds are audible only around their vendors", () => {
  for (const [file, kind] of [
    ["avika-grill", "grill"],
    ["sketchfab-food-truck", "grill"],
    ["panipuri-cart", "pani"],
    ["kokorec-cart", "grill"],
    ["coffee-cart", "steam"],
    ["popcorn-vendor", "popcorn"],
    ["vietnam-drinks-cart", "drinks"],
  ] as const) {
    const spot = STREET_PROPS.find((p) => p.file === file)?.spots[0];
    assert.ok(spot, file);
    assert.equal(vendorSoundAt([spot.x, spot.z])?.kind, kind);
    const close = vendorSoundAt([spot.x, spot.z]);
    const farther = vendorSoundAt([spot.x, spot.z + 4]);
    assert.ok(close && farther);
    assert.ok(farther.level < close.level);
  }
  assert.equal(vendorSoundAt([0, 100]), null);
});

test("a staffed grill is silent before the cart opens", () => {
  const cart = FOOD_CARTS.find((spot) => spot.kind === "halal");
  assert.ok(cart);
  assert.equal(vendorSoundAt(cart.at, 8), null);
  assert.equal(vendorSoundAt(cart.at, 12)?.kind, "grill");
});

test("a first visit starts a recording immediately and delayed playback stays local", () => {
  const spot = STREET_PROPS.find((p) => p.file === "vietnam-drinks-cart")
    ?.spots[0];
  assert.ok(spot);
  const calls: { id: OneShotId; gain: number | (() => number) }[] = [];
  const player = createVendorSoundPlayer(
    (id, gain = 1) => {
      calls.push({ id, gain });
      return Promise.resolve(undefined);
    },
    () => undefined,
  );
  player.update([0, 100], 5.1);
  assert.equal(calls.length, 0);
  player.update([spot.x, spot.z], 5.2);
  assert.equal(calls.length, 1);
  const first = calls[0];
  assert.ok(first);
  assert.equal(first.id, "street-ice");
  assert.equal(typeof first.gain, "function");
  if (typeof first.gain !== "function") throw new Error("expected live gain");
  assert.equal(first.gain(), 0.35);
  player.update([spot.x, spot.z + 4], 5.3);
  assert.ok(first.gain() > 0 && first.gain() < 0.35);
  assert.equal(calls.length, 1);
  player.update([0, 100], 5.4);
  assert.equal(first.gain(), 0);
  player.update([spot.x, spot.z], 5.5);
  assert.equal(calls.length, 2);
  assert.equal(first.gain(), 0, "old visit stays cancelled after reentry");
  const reentry = calls[1];
  assert.ok(reentry && typeof reentry.gain === "function");
  player.update([spot.x, spot.z], 11.6);
  assert.equal(reentry.gain(), 0, "a superseded pulse stays silent");
  assert.equal(calls.at(-1)?.id, "street-pour");
  const last = calls.at(-1);
  assert.ok(last && typeof last.gain === "function");
  player.stop();
  assert.equal(last.gain(), 0);
});

test("an audible recording follows the listener and stops on departure", async () => {
  const spot = STREET_PROPS.find((p) => p.file === "vietnam-drinks-cart")
    ?.spots[0];
  assert.ok(spot);
  const gains: number[] = [];
  let stopped = 0;
  const player = createVendorSoundPlayer(
    async () => ({
      setGain: (gain: number) => gains.push(gain),
      stop: () => {
        stopped++;
      },
    }),
    () => undefined,
  );
  player.update([spot.x, spot.z], 0);
  await Promise.resolve();
  player.update([spot.x, spot.z + 4], 0.1);
  assert.ok(gains.some((gain) => gain > 0 && gain < 0.35));
  player.update([0, 100], 0.2);
  assert.equal(stopped, 1);
  player.update([spot.x, spot.z], 0.3);
  player.stop();
  await Promise.resolve();
  assert.equal(stopped, 2, "a late playback handle is immediately stopped");
});

test("a grill alternates preparation sounds and quiet intervals while its loop follows the listener", () => {
  const spot = STREET_PROPS.find((prop) => prop.file === "avika-grill")
    ?.spots[0];
  assert.ok(spot);
  const at = [spot.x, spot.z] as const;
  const clips: OneShotId[] = [];
  const levels: number[] = [];
  const player = createVendorSoundPlayer(
    (id) => {
      clips.push(id);
      return Promise.resolve(undefined);
    },
    (id, level) => {
      assert.equal(id, "street-grill");
      levels.push(level);
    },
  );

  player.update(at, 0);
  player.update(at, 6);
  assert.deepEqual(clips, ["street-chop"]);
  player.update(at, 12);
  player.stop();
  assert.deepEqual(clips, ["street-chop", "street-chop"]);
  assert.deepEqual(levels, [0.35, 0.35, 0.35, 0]);
});
