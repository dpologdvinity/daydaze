// The doll's skin and lash shader patches find their anchors in three's own
// shaders, so a three upgrade that moves them fails here, not silently in game.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { addLashCoverage, addSkinScatter, addTuck } from "./skinShading.ts";

const standard = THREE.ShaderLib.standard.fragmentShader;
const standardVertex = THREE.ShaderLib.standard.vertexShader;

test("skin scatter wraps three's physical direct light", () => {
  const out = addSkinScatter(standard);
  assert.notEqual(out, standard);
  assert.match(out, /#define RE_Direct RE_Direct_Skin/);
  // the wrapper calls three's function with three's own signature
  assert.ok(
    THREE.ShaderChunk.lights_physical_pars_fragment.includes(
      "void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight )",
    ),
  );
  assert.ok(
    THREE.ShaderChunk.lights_physical_pars_fragment.includes(
      "#define RE_Direct\t\t\t\tRE_Direct_Physical",
    ),
  );
});

test("lash coverage scales alpha before the alpha test", () => {
  const out = addLashCoverage(standard);
  const scale = out.indexOf("lashMip");
  assert.ok(scale > 0);
  assert.ok(scale < out.indexOf("#include <alphatest_fragment>"));
});

test("the tuck is added after begin_vertex, before morphs and skinning", () => {
  const out = addTuck(standardVertex);
  const tuck = out.indexOf("transformed += texelFetch( uTuck");
  assert.ok(
    out.indexOf("uniform highp sampler2D uTuck;") < out.indexOf("void main()"),
  );
  assert.ok(tuck > out.indexOf("#include <begin_vertex>"));
  assert.ok(tuck < out.indexOf("#include <morphtarget_vertex>"));
  assert.ok(tuck < out.indexOf("#include <skinning_vertex>"));
});

test("the shadow passes' depth and distance shaders take the tuck too", () => {
  for (const lib of [THREE.ShaderLib.depth, THREE.ShaderLib.distance]) {
    const out = addTuck(lib.vertexShader);
    assert.ok(
      out.indexOf("transformed += texelFetch( uTuck") <
        out.indexOf("#include <morphtarget_vertex>"),
    );
  }
});

test("a shader without the anchor is refused, not passed through", () => {
  assert.throws(() => addSkinScatter("void main() {}"));
  assert.throws(() => addLashCoverage("void main() {}"));
  assert.throws(() => addTuck("void main() {}"));
});
