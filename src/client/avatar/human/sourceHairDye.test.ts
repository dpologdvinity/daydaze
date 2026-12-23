// Source hair can display the original material or recolor its authored
// diffuse while keeping its coverage and surface maps.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MeshStandardMaterial, Texture } from "three";
import { dyeSourceHair } from "./sourceHairDye.ts";

test("original hair keeps its base color, normal map and authored alpha mode", () => {
  const map = new Texture();
  const normalMap = new Texture();
  const material = new MeshStandardMaterial({
    map,
    normalMap,
    color: "#ad5229",
    transparent: true,
    roughness: 0.62,
  });
  const originalKey = material.customProgramCacheKey();
  dyeSourceHair(material, "original");
  assert.equal(material.map, map);
  assert.equal(material.normalMap, normalMap);
  assert.equal(material.color.getHexString(), "ad5229");
  assert.equal(material.roughness, 0.62);
  assert.equal(material.transparent, true);
  assert.equal(material.customProgramCacheKey(), originalKey);
  assert.equal(map.anisotropy, 8);
});

test("the dye shader preserves alpha and normal maps with the source mean", () => {
  const material = new MeshStandardMaterial({
    map: new Texture(),
    normalMap: new Texture(),
    transparent: true,
  });
  material.userData.hair_source_coverage = true;
  material.userData.hair_source_luminance = 0.08;
  const normal = material.normalMap;
  dyeSourceHair(material, "#f1d78f");
  assert.equal(material.color.getHexString(), "f1d78f");
  assert.equal(material.normalMap, normal);
  assert.equal(material.alphaToCoverage, true);
  assert.equal(material.alphaTest, 0.3);
  assert.equal(material.transparent, false);
  assert.equal(material.depthWrite, true);
  assert.equal(material.customProgramCacheKey(), "source-hair-dye");
  const shader = { uniforms: {}, fragmentShader: "#include <map_fragment>" };
  Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
  assert.deepEqual(shader.uniforms, { hairSourceMean: { value: 0.08 } });
  assert.match(
    shader.fragmentShader,
    /sampledDiffuseColor\.rgb = vec3\(hairLuminance \/ hairSourceMean\)/,
  );
  assert.match(shader.fragmentShader, /diffuseColor \*= sampledDiffuseColor/);
});

test("missing or invalid source luminance is safe, and very dark data has a floor", () => {
  for (const [source, expected] of [
    [undefined, 1],
    [NaN, 1],
    [0, 0.001],
  ] as const) {
    const material = new MeshStandardMaterial();
    material.userData.hair_source_luminance = source;
    dyeSourceHair(material, "#1b1014");
    const shader = { uniforms: {}, fragmentShader: "#include <map_fragment>" };
    Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
    assert.deepEqual(shader.uniforms, { hairSourceMean: { value: expected } });
  }
});
