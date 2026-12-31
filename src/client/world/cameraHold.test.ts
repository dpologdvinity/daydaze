// Camera ownership regression tests for room frame callbacks.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraHold, setCameraHold } from "./cameraHold.ts";

test("an idle room releases only its own camera hold", () => {
  const prior = cameraHold.by;
  try {
    cameraHold.by = "aquarium";
    setCameraHold("stadium", false);
    assert.equal(cameraHold.by, "aquarium");
    setCameraHold("stadium", true);
    assert.equal(cameraHold.by, "stadium");
    setCameraHold("stadium", false);
    assert.equal(cameraHold.by, null);
  } finally {
    cameraHold.by = prior;
  }
});
