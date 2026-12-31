// Regression for #1927: the side-wall shelves and pots must stay clear of the
// chalkboards on the back wall (z 3.72+), so no shelf-brown vertex at shelf
// height may pass |z| = 3.5.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Color } from "three";
import { installFakeCanvas } from "../../../testing/fakeCanvas.test.ts";
import { isMesh } from "../../../world/guards.ts";
import { disposeGroup } from "../food/real/kit.ts";

// Imported dynamically: shared/details.ts paints a canvas at module load.
test("side shelves end before the chalkboards", async (t) => {
  installFakeCanvas(t);
  // TextureLoader (ground maps) makes an <img> that never loads; stub it.
  Object.assign(document, {
    createElementNS: () => ({
      addEventListener() {},
      removeEventListener() {},
      set src(_: string) {},
    }),
  });
  const { buildFlorist } = await import("./build.ts");
  const florist = buildFlorist();
  t.after(() => disposeGroup(florist));
  const [r, g, b] = new Color("#8a6a48").toArray().map(Math.fround);
  let maxZ = -Infinity;
  let seen = 0;
  for (const mesh of florist.children) {
    if (!isMesh(mesh)) continue;
    const color = mesh.geometry.getAttribute("color");
    if (!color) continue;
    const pos = mesh.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      if (color.getX(i) !== r || color.getY(i) !== g || color.getZ(i) !== b)
        continue;
      if (Math.abs(pos.getY(i) - 1.8) > 0.03) continue;
      seen++;
      maxZ = Math.max(maxZ, Math.abs(pos.getZ(i)));
    }
  }
  assert.ok(seen > 0, "found the shelf vertices");
  assert.ok(maxZ <= 3.5 + 1e-6, `shelf reaches z ${maxZ}`);
});
