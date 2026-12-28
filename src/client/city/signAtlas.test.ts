// The facade sign atlas (realFacade.ts): every venue's own name has a cell,
// and the atlas stays within the 8,192 px texture limit.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILDINGS } from "../../game/city/layout.ts";
import {
  SIGN_ATLAS,
  SIGN_ROWS,
  VENUE_SIGN_TEXTS,
  signCell,
} from "./buildings/realFacade.ts";

test("every venue's sign text has a light cell in the atlas", () => {
  for (const b of BUILDINGS)
    if (b.sign) {
      const text = b.sign.text;
      assert.ok(
        SIGN_ROWS.some((r) => r.text === text && !r.dark),
        text,
      );
    }
  assert.equal(new Set(VENUE_SIGN_TEXTS).size, VENUE_SIGN_TEXTS.length);
});

test("the atlas fits the texture limit and every cell lies inside it", () => {
  // 8,192 px is the most many GPUs take (SwiftShader among them)
  assert.ok(SIGN_ATLAS.height <= 8_192, `${SIGN_ATLAS.height} px tall`);
  assert.ok(SIGN_ATLAS.width <= 8_192);
  const last = signCell(SIGN_ROWS.length - 1);
  assert.ok(
    last.x + 512 <= SIGN_ATLAS.width && last.y + 64 <= SIGN_ATLAS.height,
  );
});
