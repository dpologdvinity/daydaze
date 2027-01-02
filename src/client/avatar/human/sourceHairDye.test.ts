// Source hair can display the original material or recolor its authored
// diffuse while keeping its coverage and surface maps.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderLib,
  Texture,
} from "three";
import {
  cloneSourceHairMaterial,
  sourceHairColor,
  dyeSourceHair,
} from "./sourceHairDye.ts";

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

test("unlit source hair retains its material and texture in original and dyed colors", () => {
  const map = new Texture();
  map.rotation = Math.PI / 2;
  const authored = new MeshBasicMaterial({
    name: "hair_original_coily-crop",
    map,
    color: "#ad5229",
    alphaTest: 0.45,
  });
  authored.userData.hair_source_luminance = 0.08;

  const original = cloneSourceHairMaterial(authored, "original");
  const dyed = cloneSourceHairMaterial(authored, "#f1d78f");
  assert.ok(original instanceof MeshBasicMaterial);
  assert.ok(dyed instanceof MeshBasicMaterial);
  assert.notEqual(original, authored);
  assert.notEqual(dyed, authored);
  assert.equal(original.color.getHexString(), "ad5229");
  assert.equal(dyed.color.getHexString(), "f1d78f");
  assert.equal(authored.color.getHexString(), "ad5229");
  for (const material of [original, dyed]) {
    assert.equal(material.map, map);
    assert.equal(material.map.rotation, Math.PI / 2);
    assert.equal(material.alphaTest, 0.45);
    assert.equal(material.transparent, false);
  }
  const shader = {
    uniforms: {},
    fragmentShader: ShaderLib.basic.fragmentShader,
  };
  Reflect.apply(dyed.onBeforeCompile, dyed, [shader, undefined]);
  assert.deepEqual(shader.uniforms, { hairSourceMean: { value: 0.08 } });
  assert.match(shader.fragmentShader, /hairLuminance \/ hairSourceMean/);
  assert.equal(
    cloneSourceHairMaterial(new MeshBasicMaterial(), "original"),
    null,
  );
});

test("a bow is tinted independently without replacing its authored material", () => {
  const normalMap = new Texture();
  const map = new Texture();
  const bow = new MeshStandardMaterial({
    name: "hair_original_bow-braids_0_tie",
    color: "#d15463",
    map,
    normalMap,
    roughness: 0.37,
    metalness: 0.2,
  });
  const original = cloneSourceHairMaterial(bow, "#111111");
  assert.ok(original instanceof MeshStandardMaterial);
  assert.equal(original.color.getHexString(), "d15463");
  const colored = cloneSourceHairMaterial(bow, "#111111", "#12ab34");
  assert.ok(colored instanceof MeshStandardMaterial);
  assert.notEqual(colored, bow);
  assert.equal(colored.color.getHexString(), "12ab34");
  assert.equal(colored.map, map);
  assert.equal(colored.normalMap, normalMap);
  assert.equal(colored.roughness, 0.37);
  assert.equal(colored.metalness, 0.2);
  assert.equal(bow.color.getHexString(), "d15463");
  const hair = new MeshStandardMaterial({ name: "hair_original_bow-braids_1" });
  const dyed = cloneSourceHairMaterial(hair, "#112233", "#12ab34");
  assert.ok(dyed instanceof MeshStandardMaterial);
  assert.equal(dyed.color.getHexString(), "112233");
});

test("generated roots sample the authored hair, never the independently dyed tie", () => {
  const tie = new MeshStandardMaterial({
    name: "hair_original_high-pony_0_tie",
  });
  tie.userData.hair_source_color = "#963f74";
  const hair = new MeshStandardMaterial({ name: "hair_original_high-pony_1" });
  hair.userData.hair_source_color = "#312c27";
  const invalid = new MeshBasicMaterial({ name: "hair_original_invalid" });
  invalid.userData.hair_source_color = "oops";
  const generated = new MeshStandardMaterial({
    name: "hair_high-pony_roots_cap",
  });
  generated.userData.hair_source_color = "#123abc";
  assert.equal(sourceHairColor([tie, generated, invalid, hair]), "#312c27");
  assert.equal(sourceHairColor([tie, generated, invalid, [hair]]), undefined);
});
