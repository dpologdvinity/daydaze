/**
 * Shader patches for the doll's skin and lashes, applied in each material's
 * `onBeforeCompile` (HumanDoll.tsx). Both refuse a shader that lacks their
 * anchor, so a three upgrade that moves a chunk breaks the test
 * (skinShading.test.ts) instead of quietly dropping the effect.
 */

/**
 * Light that enters skin scatters under it and leaves past the shadow line,
 * red farthest: without it the terminator is a hard gray edge and the face
 * reads as wax. Wraps three's direct light: after its own lighting, each
 * light adds the wrapped Lambert minus the plain one, per channel. Costs a
 * few ALU per light and no pass, texture or draw call.
 */
const SCATTER = `
// how far past the terminator each channel wraps (red scatters deepest)
const vec3 SKIN_WRAP = vec3(0.32, 0.15, 0.1);
void RE_Direct_Skin( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float nl = dot( geometryNormal, directLight.direction );
  vec3 wrapped = saturate( ( nl + SKIN_WRAP ) / ( 1.0 + SKIN_WRAP ) );
  reflectedLight.directDiffuse += ( wrapped - saturate( nl ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`;

/** Thin alpha-tested strands fade out in the mips, where texels average
 * with the gaps around them: the lashes broke into dots. Scaling alpha up a
 * quarter per mip level keeps their coverage (Ben Golus, "Anti-aliased Alpha
 * Test", 2017). */
const COVERAGE = `
#ifdef USE_MAP
vec2 lashTexel = vMapUv * vec2( textureSize( map, 0 ) );
float lashMip = max( 0.0, 0.5 * log2( max( dot( dFdx( lashTexel ), dFdx( lashTexel ) ), dot( dFdy( lashTexel ), dFdy( lashTexel ) ) ) ) );
diffuseColor.a *= 1.0 + lashMip * 0.25;
#endif
`;

function insert(shader: string, anchor: string, before: string, after = "") {
  if (!shader.includes(anchor))
    throw new Error(`skinShading: no ${anchor} in the shader`);
  return shader.replace(anchor, `${before}${anchor}${after}`);
}

/** Adds subsurface scatter to a standard material's fragment shader. */
export function addSkinScatter(fragmentShader: string): string {
  return insert(
    fragmentShader,
    "#include <lights_physical_pars_fragment>",
    "",
    SCATTER,
  );
}

/** Keeps an alpha-tested strand texture's coverage across its mips. */
export function addLashCoverage(fragmentShader: string): string {
  return insert(fragmentShader, "#include <alphatest_fragment>", COVERAGE);
}

/** A garment's tuck marks the body skin it covers (tucks.ts): a vertex whose
 * summed tuck offset is at least this long (meters) is hidden. The keys hold
 * the old sink depth: 3 cm for skin the garment hides, up to 8 mm for skin
 * at the cloth, fading to zero over the centimeter past its edge (so skin
 * right past a hem that touches the body still carries a few mm). This is
 * above the 2 mm quantization noise and below the sink at the cloth.
 * shortcut: a depth threshold, not a true cover mask; replace when the
 * bodies export a covered set (#1100). */
export const TUCK_HIDE = 0.004;

/* The body never moves to fit a garment: the garment is fitted to the
 * body in Blender, and the skin it covers is dropped in the fragment
 * shader. The vertex shader reads the vertex's summed tuck from the
 * texture (texel gl_VertexID + uTuckBase, the body shown) and flags it. */
const TUCK_PARS = `uniform highp sampler2D uTuck;
uniform int uTuckBase;
uniform float uTuckHide;
varying float vTuckHide;
`;
const TUCK = `
{
  int tuckTexel = gl_VertexID + uTuckBase;
  int tuckWidth = textureSize( uTuck, 0 ).x;
  vTuckHide = step( uTuckHide, length( texelFetch( uTuck, ivec2( tuckTexel % tuckWidth, tuckTexel / tuckWidth ), 0 ).xyz ) );
}
`;
const TUCK_HIDE_PARS = `varying float vTuckHide;
`;
const TUCK_HIDE_FRAG = `
if ( vTuckHide > 0.5 ) discard;`;

/** Flags the skin the worn garments cover in a material's vertex shader. */
export function addTuck(vertexShader: string): string {
  return insert(
    insert(vertexShader, "#include <common>", TUCK_PARS),
    "#include <begin_vertex>",
    "",
    TUCK,
  );
}

/** Drops that skin in the matching fragment shader (color, depth, distance). */
export function addTuckHide(fragmentShader: string): string {
  return insert(
    insert(fragmentShader, "void main() {", TUCK_HIDE_PARS),
    "void main() {",
    "",
    TUCK_HIDE_FRAG,
  );
}
