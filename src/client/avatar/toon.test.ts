// Tests for the doll's toon, hair and outline materials (toon.ts): each patches
// three's template shader, so the tests run the patch over the real templates
// and check the injected uniforms and code.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { compileShader } from "../test-shader.ts";
import { hairTime, makeHair, makeOutline, makeToon } from "./toon.ts";

/** Runs a material's `onBeforeCompile` over a three shader template. */
const compile = (material: THREE.Material, template: THREE.ShaderLibShader) =>
  compileShader(material, template);

test("makeToon adds a rim and a gloss to the lit color", () => {
  const m = makeToon({ rim: "#ffffff", rimStrength: 0.5, gloss: 0.25 });
  const shader = compile(m, THREE.ShaderLib.toon);
  assert.match(shader.fragmentShader, /uniform vec3 uRim/);
  assert.match(shader.fragmentShader, /uGloss/);
  assert.equal(shader.uniforms.uGloss.value, 0.25);
  assert.equal(m.userData.uRim, shader.uniforms.uRim);
  assert.equal(m.customProgramCacheKey(), "doll-toon");
  // the rim color is scaled by its strength
  const rim = shader.uniforms.uRim.value;
  assert.ok(rim instanceof THREE.Color);
  assert.deepEqual(rim.toArray(), [0.5, 0.5, 0.5]);
});

test("makeToon has defaults", () => {
  const shader = compile(makeToon({}), THREE.ShaderLib.toon);
  assert.ok(shader.uniforms.uRim.value instanceof THREE.Color);
  assert.equal(shader.uniforms.uGloss.value, 0);
});

test("makeHair sways below the head and lights a highlight band", () => {
  const m = makeHair("#5a3a22");
  const shader = compile(m, THREE.ShaderLib.toon);
  assert.equal(shader.uniforms.uHairTime, hairTime);
  assert.ok(shader.uniforms.uShine.value instanceof THREE.Color);
  assert.match(shader.vertexShader, /attribute vec3 strandDir/);
  assert.match(shader.vertexShader, /float hang/);
  assert.match(shader.fragmentShader, /uniform vec3 uShine/);
  assert.equal(m.customProgramCacheKey(), "doll-hair");
});

test("makeOutline pushes vertices out, swaying only when asked", () => {
  const swaying = makeOutline(0.01, true);
  const still = makeOutline(0.02, false);
  const a = compile(swaying, THREE.ShaderLib.basic);
  const b = compile(still, THREE.ShaderLib.basic);
  assert.match(a.vertexShader, /float hang/);
  assert.doesNotMatch(b.vertexShader, /float hang/);
  assert.match(b.vertexShader, /normalize\(normal\) \* 0\.0200/);
  assert.equal(swaying.customProgramCacheKey(), "outline-0.01-true");
  assert.equal(still.side, THREE.BackSide);
});
