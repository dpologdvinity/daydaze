// The blacklight shader patch lands after the emissive map and declares its
// uniform; a shader with no emissive chunk is left alone.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { injectBlacklight, patchBlacklight, uvGlow } from "./blacklight.ts";

const FRAG = "void main() {\n#include <emissivemap_fragment>\n}";

test("the blacklight chunk lands after the emissive map and declares its uniform", () => {
  const out = injectBlacklight(FRAG);
  assert.match(out, /uniform float uUvGlow;\nvoid main\(\)/);
  assert.ok(
    out.indexOf("totalEmissiveRadiance +=") >
      out.indexOf("#include <emissivemap_fragment>"),
  );
});

test("a shader with no emissive chunk is left alone", () => {
  assert.equal(injectBlacklight("void main() {}"), "void main() {}");
});

/** Runs a material's compile hook over a stub shader and returns the shader. */
function compile(m: THREE.Material) {
  const shader = { uniforms: {}, fragmentShader: FRAG, vertexShader: "" };
  Reflect.apply(m.onBeforeCompile, m, [shader, undefined]);
  return shader;
}

test("a lit material is patched: shared glow uniform, new program key, recompile", () => {
  const m = new THREE.MeshStandardMaterial();
  const key = m.customProgramCacheKey();
  const version = m.version;
  patchBlacklight(m);
  assert.equal(m.customProgramCacheKey(), `${key}|uv`);
  assert.ok(m.version > version, "flagged for a fresh program");
  const shader = compile(m);
  assert.equal(Reflect.get(shader.uniforms, "uUvGlow"), uvGlow);
  assert.match(shader.fragmentShader, /uniform float uUvGlow;/);
});

test("patching twice changes nothing more, and an earlier hook still runs first", () => {
  const m = new THREE.MeshLambertMaterial();
  const order: string[] = [];
  m.onBeforeCompile = () => order.push("box mapping");
  m.customProgramCacheKey = () => "box";
  patchBlacklight(m);
  patchBlacklight(m);
  assert.equal(m.customProgramCacheKey(), "box|uv");
  compile(m);
  assert.deepEqual(order, ["box mapping"]);
});

test("every lit kind is patched and unlit materials are left alone", () => {
  for (const m of [
    new THREE.MeshToonMaterial(),
    new THREE.MeshPhongMaterial(),
    new THREE.MeshLambertMaterial(),
  ]) {
    patchBlacklight(m);
    assert.match(m.customProgramCacheKey(), /\|uv$/);
  }
  const basic = new THREE.MeshBasicMaterial();
  const version = basic.version;
  const key = basic.customProgramCacheKey();
  patchBlacklight(basic);
  assert.equal(basic.customProgramCacheKey(), key);
  assert.equal(basic.version, version);
});
