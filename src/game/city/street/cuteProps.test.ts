// Checks the cute tiny props: every row ships a GLB, is credited, is priced in
// the low-tier budget and gets at least one street spot; spots stay tiny and unique.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { MODEL_COST } from "../budget.ts";
import { CREDITS } from "../../core/credits.ts";
import { CUTE_DIR, CUTE_ROWS, cuteProps } from "./cuteProps.ts";
import { STREET_PROPS } from "./meshyStreet.ts";

const ASSETS = readFileSync("docs/assets.md", "utf8");
const credited = CREDITS.flatMap((c) => c.entries).map((e) => e.usedFor);

test("each cute row has a GLB, a cost, credits and docs", () => {
  for (const row of CUTE_ROWS) {
    const path = `public${CUTE_DIR}/${row.file}.glb`;
    assert.ok(existsSync(path), path);
    assert.ok(MODEL_COST[`city-cute/${row.file}`], `${row.file} cost`);
    assert.ok(
      credited.some((u) => u.includes(path)),
      `${row.file} credit`,
    );
    assert.ok(ASSETS.includes(path), `${row.file} in docs/assets.md`);
    assert.ok(row.height <= 0.6, `${row.file} is tiny`);
  }
});

test("cute props are in STREET_PROPS with spots, no duplicates", () => {
  for (const row of CUTE_ROWS) {
    const prop = STREET_PROPS.find((p) => p.file === row.file);
    assert.ok(prop && prop.spots.length > 0, `${row.file} has spots`);
    const keys = new Set(prop.spots.map((s) => `${s.x},${s.z}`));
    assert.equal(keys.size, prop.spots.length);
  }
});

test("cuteProps is deterministic and honors odds 0", () => {
  assert.deepEqual(cuteProps(), cuteProps());
  const none = cuteProps([{ ...CUTE_ROWS[0], odds: 0 }]);
  assert.equal(none[0].spots.length, 0);
});
