// Tests for the Water Park's shared materials and textures (materials.ts):
// the per-color toon cache, candy stripes, and the lazily built, shared caustic
// and ripple textures (drawn on a fake 2D canvas).
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import * as THREE from "three";
import { stubCanvas2d } from "../../../test-canvas.ts";
import { installDom } from "../../../test-dom.ts";

describe("waterpark materials", () => {
  let restore: () => void = () => {};
  let mod: typeof import("./materials.ts");
  before(async () => {
    restore = installDom();
    const unstub = stubCanvas2d({
      createImageData: (w: number, h: number) => ({
        data: new Uint8ClampedArray(w * h * 4),
        width: w,
        height: h,
      }),
    });
    const prior = restore;
    restore = () => {
      unstub();
      prior();
    };
    mod = await import("./materials.ts");
  });
  after(() => restore());

  test("toon materials are shared per color", () => {
    const a = mod.toon("#ff0000");
    assert.equal(mod.toon("#ff0000"), a);
    assert.notEqual(mod.toon("#00ff00"), a);
    assert.ok(mod.PROPS.vertexColors);
  });

  test("stripes tile once per repeat across one stripe per color", () => {
    const t = mod.stripes(mod.SUNSET_FLAG, 3);
    assert.deepEqual(t.repeat.toArray(), [3, 1]);
    assert.equal(mod.stripes(["#fff", "#000"]).image.width, 128);
  });

  test("the caustic and ripple textures are built once and tile", () => {
    const caustic = mod.causticTex();
    assert.equal(mod.causticTex(), caustic);
    assert.equal(caustic.wrapS, THREE.RepeatWrapping);
    const ripple = mod.rippleTex();
    assert.equal(mod.rippleTex(), ripple);
  });
});
