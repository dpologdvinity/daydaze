// The checkout cue ships in both formats supported by the shared SFX player.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { soundFileFormats, type OneShotId } from "./soundIds.ts";

test("the checkout recording and fallback are packaged under their playback ID", () => {
  const id: OneShotId = "shop-checkout";
  for (const format of soundFileFormats(id))
    assert.ok(
      existsSync(
        new URL(`../../public/audio/${id}.${format}`, import.meta.url),
      ),
    );
});
