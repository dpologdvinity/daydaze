// Checks the actual scoreboard support geometry against the grandstands.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Color } from "three";
import { installFakeCanvas } from "../../../testing/fakeCanvas.test.ts";
import { isMesh } from "../../../world/guards.ts";
import { disposeGroup } from "../../shops/food/real/kit.ts";
import { BANKS, buildStadium, SCOREBOARD_Y, SCOREBOARD_Z } from "./build.ts";

test("both scoreboard posts reach the board behind the seating banks", (t) => {
  installFakeCanvas(t);
  const stadium = buildStadium();
  t.after(() => disposeGroup(stadium));

  // The posts' paint identifies their vertices in the merged metal mesh.
  const [red, green, blue] = new Color("#6a6f78").toArray().map(Math.fround);
  const sides = new Set<number>();
  let minY = Infinity;
  let maxY = -Infinity;
  for (const mesh of stadium.children) {
    if (!isMesh(mesh)) continue;
    const color = mesh.geometry.getAttribute("color");
    if (!color) continue;
    const position = mesh.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      if (
        color.getX(i) !== red ||
        color.getY(i) !== green ||
        color.getZ(i) !== blue
      )
        continue;
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      sides.add(Math.sign(x));
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      assert.ok(Math.abs(z - SCOREBOARD_Z) < 0.16);
      for (const bank of BANKS) {
        const dx = x - bank.at[0];
        const dz = z - bank.at[1];
        const cos = Math.cos(bank.yaw);
        const sin = Math.sin(bank.yaw);
        const along = dx * cos - dz * sin;
        const back = -dx * sin - dz * cos;
        assert.ok(
          Math.abs(along) > bank.length / 2 ||
            back < 0 ||
            back > bank.rows * 0.9,
        );
      }
    }
  }

  assert.deepEqual(sides, new Set([-1, 1]));
  assert.equal(minY, 0);
  assert.equal(maxY, SCOREBOARD_Y);
});
