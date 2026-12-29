// Tests for the tiling texture helpers in worldTexture.ts: the map loaders,
// the shared caches, and the shader patches that world-map and box-map a
// material (run against three's own template shaders, with jsdom standing in
// for the browser's image loader).
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import * as THREE from "three";
import { installDom } from "../test-dom.ts";
import { compileShader } from "../test-shader.ts";

describe("worldTexture", () => {
  let restore: () => void = () => {};
  let wt: typeof import("./worldTexture.ts");
  before(async () => {
    restore = installDom();
    wt = await import("./worldTexture.ts");
  });
  after(() => restore());

  /** Runs `material.onBeforeCompile` over three's standard-material shaders. */
  const compile = (material: THREE.Material) =>
    compileShader(material, THREE.ShaderLib.standard);

  test("groundMaps loads a color, normal and roughness map", () => {
    const maps = wt.groundMaps("asphalt");
    assert.equal(maps.map.colorSpace, THREE.SRGBColorSpace);
    assert.equal(maps.normalMap.wrapS, THREE.RepeatWrapping);
    assert.equal(maps.roughnessMap.anisotropy, 8);
    assert.ok(wt.groundMaps("asphalt", { full: true }).normalMap);
    assert.ok(wt.groundOcclusion("asphalt"));
    assert.ok(wt.groundDetailMaps("asphalt", true, () => {}).roughnessMap);
  });

  test("tiledMaps repeats the set over the plane and is shared", () => {
    const a = wt.tiledMaps("asphalt", 10, 4, 0.5);
    assert.deepEqual(a.map.repeat.toArray(), [5, 2]);
    assert.equal(wt.tiledMaps("asphalt", 10, 4, 0.5), a);
  });

  test("worldMapped samples the maps by world position", () => {
    const plain = wt.worldMapped(new THREE.MeshStandardMaterial(), 0.5);
    const shader = compile(plain);
    assert.equal(shader.uniforms.uWorldScale.value, 0.5);
    assert.match(shader.vertexShader, /vWorldXZ = /);
    assert.match(shader.fragmentShader, /uWorldScale/);
    assert.match(shader.fragmentShader, /groundMul/);
    assert.match(plain.customProgramCacheKey(), /world0.5m0$/);

    const turned = wt.worldMapped(
      new THREE.MeshStandardMaterial(),
      2,
      true,
      0.4,
      true,
    );
    const anti = compile(turned);
    assert.match(anti.fragmentShader, /textureGrad/);
    assert.match(anti.fragmentShader, /vWorldXZ\.yx/);
    assert.match(turned.customProgramCacheKey(), /world2tm0.4a$/);
  });

  test("boxMapped samples by the face's plane and can weather", () => {
    const maps = wt.groundMaps("brick");
    const m = new THREE.MeshStandardMaterial({ map: maps.map.clone() });
    wt.boxMapped(m, 3);
    assert.deepEqual(m.map?.repeat.toArray(), [3, 3]);
    const shader = compile(m);
    assert.match(shader.vertexShader, /vBoxP = boxP/);
    assert.match(shader.fragmentShader, /bColA/);
    assert.equal(m.customProgramCacheKey(), "box");
    assert.equal(m.defines?.BOX_WEATHER, undefined);

    const weathered = wt.boxMapped(new THREE.MeshStandardMaterial(), 1, {
      weather: true,
    });
    assert.equal(weathered.defines?.BOX_WEATHER, "");
    assert.equal(weathered.customProgramCacheKey(), "box-weather");
    assert.match(compile(weathered).fragmentShader, /boxGrime/);
  });

  test("surface returns one shared material per set of arguments", () => {
    const a = wt.surface("concrete", { scale: 2, color: "#ccc" });
    assert.equal(wt.surface("concrete", { scale: 2, color: "#ccc" }), a);
    assert.notEqual(wt.surface("concrete", { scale: 3, color: "#ccc" }), a);
    assert.equal(wt.surface("concrete").roughness, 1);
  });
});
