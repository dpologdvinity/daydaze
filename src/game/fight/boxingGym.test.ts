// The boxing and recovery models, fight animations and recordings must ship
// with the scene so a fresh checkout can play a bout without missing assets.
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { test } from "node:test";

test("the boxing, fight and hospital runtime assets ship", () => {
  const files = [
    "models/boxing/boxing-ring.glb",
    "models/boxing/boxing-gloves.glb",
    "models/boxing/boxing-gloves-hi.glb",
    "models/boxing/punching-bag.glb",
    "models/boxing/punching-bag-hi.glb",
    "models/doll/anims-fight.glb",
    "models/doll/anims-fight-m.glb",
    "models/hospital/hospital-bed.glb",
    "models/hospital/prescription.glb",
    ...["punch", "fall", "move", "block", "gasp", "bell", "cheer"].map(
      (name) => `audio/fight-${name}.ogg`,
    ),
  ];
  for (const file of files) {
    const asset = statSync(new URL(`../../../public/${file}`, import.meta.url));
    assert.ok(asset.isFile() && asset.size > 0, file);
  }
});
