// Street food ambience is local and fades as the player moves away.
import assert from "node:assert/strict";
import { test } from "node:test";
import { STREET_PROPS } from "../game/city/meshyStreet.ts";
import { vendorSoundAt } from "./streetFoodSound.ts";

test("cooking and concession sounds are audible only around their vendors", () => {
  for (const [file, kind] of [
    ["avika-grill", "grill"],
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
