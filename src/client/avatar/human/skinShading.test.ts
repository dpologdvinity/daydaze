// The doll's skin and lash shader patches find their anchors in three's own
// shaders, so a three upgrade that moves them fails here, not silently in game.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  addLashCoverage,
  addSkinScatter,
  addTuck,
  addTuckHide,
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

const TUCK_LINE = "vTuckHide = step( uTuckHide, length( texelFetch( uTuck";

test("the tuck flags covered skin after begin_vertex, before morphs and skinning", () => {
  const out = addTuck(standardVertex);
  inOrder(
    out,
    "uniform highp sampler2D uTuck;",
    "uniform int uTuckBase;",
    "varying float vTuckHide;",
    "void main()",
    "#include <begin_vertex>",
    TUCK_LINE,
    "#include <morphtarget_vertex>",
    "#include <skinning_vertex>",
  );
  // the body itself never moves for a garment: the cloth fits the body
  assert.doesNotMatch(out, /transformed \+= texelFetch/);
});

test("the fragment shader drops the skin a worn garment covers", () => {
  inOrder(
    addTuckHide(standard),
    "varying float vTuckHide;",
    "void main() {",
    "if ( vTuckHide > 0.5 ) discard;",
  );
});

test("the shadow passes' depth and distance shaders hide the tuck too", () => {
  for (const lib of [THREE.ShaderLib.depth, THREE.ShaderLib.distance]) {
    inOrder(
      addTuck(lib.vertexShader),
      "uniform highp sampler2D uTuck;",
      "void main()",
      "#include <begin_vertex>",
      TUCK_LINE,
      "#include <morphtarget_vertex>",
    );
    inOrder(addTuckHide(lib.fragmentShader), "void main() {", "discard;");
  }
});

test("a shader without the anchor is refused, not passed through", () => {
  assert.throws(() => addSkinScatter("void main() {}"));
  assert.throws(() => addLashCoverage("void main() {}"));
  assert.throws(() => addTuck("void main() {}"));
  assert.throws(() => addTuckHide("vec4 x;"));
});
