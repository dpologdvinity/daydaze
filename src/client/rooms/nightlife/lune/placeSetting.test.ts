// Diners face each other, so their place settings mirror in x (#1911).

import assert from "node:assert/strict";
import test from "node:test";
import { settingOffsets } from "./placeSetting.ts";

test("the two diners' place settings are mirror images", () => {
  const a = settingOffsets(-1);
  const b = settingOffsets(1);
  assert.equal(b.napkin, -a.napkin);
  assert.equal(b.fork, -a.fork);
  assert.equal(b.knife, -a.knife);
  assert.deepEqual(
    b.glasses,
    a.glasses.map((g) => -g),
  );
  assert.ok(a.fork * a.knife < 0, "fork and knife on opposite sides");
});
