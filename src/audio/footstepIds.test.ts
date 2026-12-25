// Recorded footstep selection and packaged file coverage.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import {
  FOOTSTEP_SOUND_IDS,
  footstepContact,
  footstepId,
  footstepsFor,
} from "./footstepIds.ts";

test("steps distinguish ground materials and heels on hard floors", () => {
  assert.equal(footstepId("hard", "sneakers", false), "footstep-pavement");
  assert.equal(
    footstepId("pavement", "stiletto-booties", true),
    "footstep-heel-alt",
  );
  assert.equal(footstepId("tile", "slingback-heels", false), "footstep-heel");
  assert.equal(footstepId("tile", "block-heel-boots", false), "footstep-heel");
  assert.equal(footstepId("tile", "sneakers", true), "footstep-tile-alt");
  for (const surface of [
    "wood",
    "metal",
    "gravel",
    "puddle",
    "grass",
    "sand",
    "soft",
  ] as const) {
    assert.equal(
      footstepId(surface, "slingback-heels", false),
      `footstep-${surface}`,
    );
    assert.equal(
      footstepId(surface, "sneakers", true),
      `footstep-${surface}-alt`,
    );
  }
  assert.equal(footstepId("wet", "sneakers", false), "footstep-puddle");
});

test("each recorded step has a browser fallback and city preloads all variants", () => {
  assert.deepEqual(footstepsFor("city"), FOOTSTEP_SOUND_IDS);
  assert.deepEqual(footstepsFor("apartment"), [
    "footstep-wood",
    "footstep-wood-alt",
  ]);
  assert.deepEqual(footstepsFor("water-park"), [
    "footstep-tile",
    "footstep-tile-alt",
    "footstep-heel",
    "footstep-heel-alt",
  ]);
  for (const id of FOOTSTEP_SOUND_IDS) {
    for (const ext of ["ogg", "mp3"])
      assert.ok(existsSync(`public/audio/${id}.${ext}`), `${id}.${ext}`);
  }
});

test("footsteps require ground contact and never play while swimming", () => {
  assert.equal(footstepContact("dry", true), true);
  assert.equal(footstepContact("wade", true), true);
  assert.equal(footstepContact("dry", false), false);
  assert.equal(footstepContact("swim", true), false);
});
