// Tests for the stadium trim in stands.ts: the bank-to-world mapping, and that
// a bank's barrier, back wall and (optional) canopy and a floodlight tower add
// geometry to a Kit. A fake 2D canvas context stands in for the browser's.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import * as THREE from "three";
import { stubCanvas2d } from "../../test-canvas.ts";
import { installDom } from "../../test-dom.ts";
import { Kit } from "../shops/food/real/kit.ts";
import type { Bank } from "../shared/Stands.tsx";
import { place, standsTrim, tower } from "./stands.ts";

/** The height of a built kit's bounding box, in meters (a canopy or a mast raises it). */
function height(kit: Kit): number {
  return new THREE.Box3()
    .setFromObject(kit.build())
    .getSize(new THREE.Vector3()).y;
}

describe("stands trim", () => {
  let restore: () => void = () => {};
  before(() => {
    restore = installDom();
    const unstub = stubCanvas2d();
    const prior = restore;
    restore = () => {
      unstub();
      prior();
    };
  });
  after(() => restore());

  const bank: Bank = { at: [10, 20], yaw: 0, length: 30, rows: 8 };

  test("place maps along and back to world meters", () => {
    assert.deepEqual(place(bank, 3, 4), [13, 16]);
    const [x, z] = place({ ...bank, yaw: Math.PI / 2 }, 3, 4);
    assert.ok(Math.abs(x - 6) < 1e-9 && Math.abs(z - 17) < 1e-9);
  });

  test("a canopy adds geometry over the plain trim", () => {
    const plain = new Kit();
    standsTrim(plain, bank, { panel: "#223", trim: "#fff" }, "plain");
    const covered = new Kit();
    standsTrim(
      covered,
      bank,
      { panel: "#223", trim: "#fff", first: 4, canopyRows: 3 },
      "covered",
    );
    assert.ok(height(plain) > 0);
    assert.ok(height(covered) > height(plain));
  });

  test("a floodlight tower stands as tall as asked", () => {
    const kit = new Kit();
    tower(kit, 0, 0, 20, 10, 10, new THREE.Color(2, 2, 2));
    assert.ok(height(kit) >= 20);
  });
});
