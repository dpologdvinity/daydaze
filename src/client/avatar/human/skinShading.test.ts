// The doll's skin and lash shader patches find their anchors in three's own
// shaders, so a three upgrade that moves them fails here, not silently in game.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  addGarmentCover,
  addLashCoverage,
  addSkinScatter,
  addTuck,
} from "./skinShading.ts";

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

/** Asserts every snippet is in the shader, in this order. */
function inOrder(shader: string, ...snippets: string[]) {
  let last = -1;
  for (const snippet of snippets) {
    const at = shader.indexOf(snippet, last + 1);
    assert.ok(at > last, `${snippet} missing or out of order`);
    last = at;
  }
}

const TUCK_LINE = "vGarmentCoverA = texelFetch( uTuck";

test("a cover mask never moves a vertex", () => {
  assert.doesNotMatch(addTuck(standardVertex), /transformed \+=/);
});

test("the tuck is added after begin_vertex, before morphs and skinning", () => {
  inOrder(
    addTuck(standardVertex),
    "uniform highp sampler2D uTuck;",
    "uniform int uTuckBase;",
    "void main()",
    "#include <begin_vertex>",
    TUCK_LINE,
    "#include <morphtarget_vertex>",
    "#include <skinning_vertex>",
  );
});

test("the shadow passes' depth and distance shaders take the tuck too", () => {
  for (const lib of [THREE.ShaderLib.depth, THREE.ShaderLib.distance])
    inOrder(
      addTuck(lib.vertexShader),
      "uniform highp sampler2D uTuck;",
      "void main()",
      "#include <begin_vertex>",
      TUCK_LINE,
      "#include <morphtarget_vertex>",
    );
});

test("a shader without the anchor is refused, not passed through", () => {
  assert.throws(() => addSkinScatter("void main() {}"));
  assert.throws(() => addLashCoverage("void main() {}"));
  assert.throws(() => addTuck("void main() {}"));
});

test("cover masks discard fully covered skin in color and shadow passes", () => {
  for (const lib of [
    THREE.ShaderLib.standard,
    THREE.ShaderLib.depth,
    THREE.ShaderLib.distance,
  ]) {
    assert.match(addTuck(lib.vertexShader), /vGarmentCoverB = texelFetch/);
    assert.match(
      addGarmentCover(lib.fragmentShader),
      /if \( any\( greaterThan\( vGarmentCoverA, vec4\( 0\.999 \) \) \) \|\| any\( greaterThan\( vGarmentCoverB/,
    );
  }
});
