// Tests for the Plaza bar front's tiers (#1941): the neon martini and the two
// cocktails draw only at the adult tier; 13+ sees a soda neon instead.
import assert from "node:assert/strict";
import { test } from "node:test";
import { barFrontParts } from "./barFrontParts.ts";

test("the adult tier keeps the neon martini and both cocktails", () => {
  assert.deepEqual(
    barFrontParts(true).map((p) => p.kind),
    ["martini-neon", "cocktail", "cocktail"],
  );
});

test("the 13+ tier draws a soda neon and no martini or cocktail", () => {
  const parts = barFrontParts(false);
  assert.deepEqual(
    parts.map((p) => p.kind),
    ["soda-neon"],
  );
  // the soda cup takes the martini's spot on the facade
  assert.deepEqual(parts[0]?.position, barFrontParts(true)[0]?.position);
});
