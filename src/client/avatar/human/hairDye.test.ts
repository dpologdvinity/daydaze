// Hair dyes are picked in sRGB. Ink and other nearly black swatches should
// reach the material at their chosen brightness.
import assert from "node:assert/strict";
import { test } from "node:test";
import { hairDye } from "./hairDye.ts";

test("keeps the brightness and hue of Ink and custom dark dyes", () => {
  for (const dye of ["1b1014", "171310", "101624", "c0c0c8", "ff4fb3"]) {
    assert.equal(hairDye(`#${dye}`).getHexString(), dye);
  }
});

test("leaves a small amount of diffuse color in pure black hair", () => {
  assert.equal(hairDye("#000000").getHexString(), "0d0d0d");
});

test("untextured hair falls back to its default dye in original color mode", () => {
  assert.equal(hairDye("original").getHexString(), "1b1014");
});
