// The awning shape: a sloped sheet with a valance and two side panels, whose
// texture coordinates read in meters once baked.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { awningGeometry, awningMaterial, awningNight } from "./awning.ts";
import { bakeShapes } from "../bake.ts";

test("the sheet falls about 25 degrees to a front edge with a short valance", () => {
  const g = awningGeometry();
  const pos = g.getAttribute("position");
  assert.ok(pos instanceof THREE.BufferAttribute);
  const box = new THREE.Box3().setFromBufferAttribute(pos);
  // unit width across and unit depth out from the wall edge at y 0
  assert.equal(box.min.x, -0.5);
  assert.equal(box.max.x, 0.5);
  assert.equal(box.min.z, 0);
  assert.equal(box.max.z, 1);
  assert.equal(box.max.y, 0);
  // the sheet's front edge is the second corner; its drop over 1 m out is the slope
  const drop = -pos.getY(1);
  assert.ok(Math.abs(Math.atan(drop) - (25 * Math.PI) / 180) < 1e-6);
  // the valance hangs about 0.18 of the depth below it
  assert.ok(Math.abs(-box.min.y - drop - 0.18) < 1e-6);
});

test("every face has a unit normal and the sheet faces up and out", () => {
  const g = awningGeometry();
  const nor = g.getAttribute("normal");
  for (let i = 0; i < nor.count; i++)
    assert.ok(
      Math.abs(new THREE.Vector3().fromBufferAttribute(nor, i).length() - 1) <
        1e-6,
    );
  assert.ok(nor.getY(0) > 0 && nor.getZ(0) > 0);
  // the valance faces straight out, the side panels sideways
  assert.deepEqual([nor.getX(4), nor.getY(4), nor.getZ(4)], [0, 0, 1]);
  assert.equal(nor.getX(8), 1);
  assert.equal(nor.getX(12), -1);
});

test("a baked awning's uv runs in meters across and down its slope", () => {
  const g = awningGeometry();
  const baked = bakeShapes(new THREE.BufferGeometry(), g, 1, (_i, m) =>
    // 4 m wide, 2 m deep (sy = sz = depth)
    m.makeScale(4, 2, 2),
  );
  const uv = baked.getAttribute("uv");
  // the sheet's front-left corner: half the width left of center, a slope's length down
  assert.equal(uv.getX(1), -2);
  assert.ok(Math.abs(uv.getY(1) - 2 / Math.cos((25 * Math.PI) / 180)) < 1e-6);
});

/** Runs the material's shader patch over a stub with the chunks it targets. */
function patched(m: THREE.MeshStandardMaterial) {
  const shader = {
    vertexShader: "void main() {\n#include <begin_vertex>\n}",
    fragmentShader:
      "void main() {\n#include <color_fragment>\n#include <emissivemap_fragment>\n}",
  };
  // the patch assigns into a plain uniforms record
  const record: Record<string, { value: number }> = {};
  const live = { ...shader, uniforms: record };
  Reflect.apply(m.onBeforeCompile, m, [live, undefined]);
  return live;
}

test("the awning material is lit, double sided cloth colored per instance", () => {
  const m = awningMaterial();
  assert.equal(m.side, THREE.DoubleSide);
  assert.equal(m.vertexColors, true);
  assert.equal(m.roughness, 0.92);
  assert.equal(m.customProgramCacheKey(), "awning");
  assert.ok(m.bumpMap);
});

test("the weave bump is a tiling 16 px map where warp and weft differ", () => {
  const t = awningMaterial().bumpMap;
  assert.ok(t instanceof THREE.DataTexture);
  assert.equal(t.image.width, 16);
  assert.equal(t.wrapS, THREE.RepeatWrapping);
  assert.deepEqual(t.repeat.toArray(), [25, 25]);
  const data = t.image.data;
  assert.ok(data);
  assert.equal(data.length, 16 * 16 * 4);
  // every pixel is opaque grey
  for (let i = 0; i < data.length; i += 4) {
    assert.equal(data[i + 3], 255);
    assert.equal(data[i], data[i + 1]);
    assert.equal(data[i], data[i + 2]);
  }
  // the first block has the warp thread over, the next the weft: darker
  assert.ok(data[0] !== data[(0 * 16 + 4) * 4]);
});

test("the shader patch adds stripes, the night glow uniform and the origin attribute", () => {
  const shader = patched(awningMaterial());
  assert.match(shader.vertexShader, /attribute vec3 aOrigin;/);
  assert.match(shader.vertexShader, /vAwStriped = step\(/);
  assert.match(shader.fragmentShader, /uniform float uAwningNight;/);
  assert.match(shader.fragmentShader, /vec3\(0\.93, 0\.87, 0\.74\)/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance \+= /);
  // the chunks it extends are kept, not replaced
  assert.match(shader.vertexShader, /#include <begin_vertex>/);
  assert.match(shader.fragmentShader, /#include <emissivemap_fragment>/);
});

test("awningNight drives one shared uniform across materials", () => {
  const a = patched(awningMaterial());
  const b = patched(awningMaterial());
  assert.equal(a.uniforms.uAwningNight, b.uniforms.uAwningNight);
  awningNight(0.75);
  assert.equal(a.uniforms.uAwningNight?.value, 0.75);
  assert.equal(b.uniforms.uAwningNight?.value, 0.75);
  awningNight(0);
});
