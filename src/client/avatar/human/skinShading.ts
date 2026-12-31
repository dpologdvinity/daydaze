/**
 * Shader patches for the doll's skin and lashes, applied in each material's
 * `onBeforeCompile` (HumanDoll.tsx): skin scatter, lash coverage, and the
 * garment cover mask (tuck) pair. Each refuses a shader that lacks its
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

/** Returns `shader` with `before` and `after` placed around the first
 * occurrence of `anchor` (the anchor stays); throws when it is missing. */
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

/** The worn garments' cover masks (tucks.ts `TuckField`): two texels (eight
 * garment channels) per vertex, the body shown starting at vertex
 * `uTuckBase`. Read as `vGarmentCoverA` and `vGarmentCoverB`, one channel per
 * garment so each interpolates alone; no vertex moves (clothes fit the body,
 * #1182). */
const TUCK_PARS = `uniform highp sampler2D uTuck;
uniform int uTuckBase;
varying vec4 vGarmentCoverA;
varying vec4 vGarmentCoverB;
`;
const TUCK = `
{
  int tuckTexel = ( gl_VertexID + uTuckBase ) * 2;
  int tuckWidth = textureSize( uTuck, 0 ).x;
  vGarmentCoverA = texelFetch( uTuck, ivec2( tuckTexel % tuckWidth, tuckTexel / tuckWidth ), 0 );
  tuckTexel += 1;
  vGarmentCoverB = texelFetch( uTuck, ivec2( tuckTexel % tuckWidth, tuckTexel / tuckWidth ), 0 );
}
`;

/** Adds the worn cover masks to a standard material's vertex shader. Reads the
 * mask with `gl_VertexID` and `texelFetch`, so it needs WebGL 2. */
export function addTuck(vertexShader: string): string {
  return insert(
    insert(vertexShader, "#include <common>", TUCK_PARS),
    "#include <begin_vertex>",
    "",
    TUCK,
  );
}

/** Hide a fragment only when one garment covers all three of its skin vertices
 * (that garment's interpolated mask is above 0.999, so it is 1 at every corner). */
export function addGarmentCover(fragmentShader: string): string {
  return insert(
    fragmentShader,
    "void main() {",
    "varying vec4 vGarmentCoverA;\nvarying vec4 vGarmentCoverB;\n",
    "\nif ( any( greaterThan( vGarmentCoverA, vec4( 0.999 ) ) ) || any( greaterThan( vGarmentCoverB, vec4( 0.999 ) ) ) ) discard;",
  );
}
