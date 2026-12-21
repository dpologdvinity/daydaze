// Every hair style has a closet picture tile, so its button never shows a
// blank square. Tiles come from art/doll/blender/thumbs.py.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { HAIR_STYLES } from "./look.ts";

test("every hair style has a closet tile", () => {
  const missing = HAIR_STYLES.map(
    (h) => `public/closet/hair-${h.id}.webp`,
  ).filter((file) => !existsSync(file));
  assert.deepEqual(missing, []);
});
