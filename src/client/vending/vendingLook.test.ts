// Tests for the vending machine paint (vendingLook.ts): the shader patch paints
// near-white texels from a uniform tint or from the instance color.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { compileShader } from "../test-shader.ts";
import { paintVending } from "./vendingLook.ts";

/** Runs a material's `onBeforeCompile` over three's standard shaders. */
const compile = (material: THREE.Material) =>
  compileShader(material, THREE.ShaderLib.standard);

test("a uniform tint paints through a shared color the caller can change", () => {
  const tint = new THREE.Color("#ff0000");
  const m = new THREE.MeshStandardMaterial();
  paintVending(m, tint);
  const shader = compile(m);
  assert.equal(shader.uniforms.uPaint.value, tint);
  assert.match(shader.fragmentShader, /vec3 paint = uPaint;/);
  assert.equal(m.customProgramCacheKey(), "vending-uniform");
});

test("with no tint, instanced machines take the instance color", () => {
  const m = new THREE.MeshStandardMaterial();
  paintVending(m, null);
  const shader = compile(m);
  const paint = shader.uniforms.uPaint.value;
  assert.ok(paint instanceof THREE.Color);
  assert.deepEqual(paint.toArray(), [1, 1, 1]);
  assert.match(shader.fragmentShader, /vColor\.rgb/);
  assert.equal(m.customProgramCacheKey(), "vending");
});
