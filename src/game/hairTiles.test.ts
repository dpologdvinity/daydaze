// Every hair style the closet offers has a picture tile, so its button never
// shows a blank square (archived styles' tiles live in archive/hair/). Tiles
// come from art/doll/blender/thumbs.py.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { CLOSET_HAIR_STYLES } from "./avatar/look.ts";

test("every closet hair style has a tile", () => {
  const missing = CLOSET_HAIR_STYLES.map(
    (h) => `public/closet/hair-${h.id}.webp`,
  ).filter((file) => !existsSync(file));
  assert.deepEqual(missing, []);
});
