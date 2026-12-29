// The interior fill (#667): how a walk-in room is lit inside the city
// without a real light of its own. Every lit material of an embedded room
// (and the empty shells) gets a copy that adds `INTERIOR_FILL x albedo` to
// its emitted light, so its own colors, textures and vertex colors glow
// evenly, as under a room's ceiling lights. One shared uniform carries the
// level, which follows the city's hour: a little by day, when the sky
// through the glass does the work, and a warm glow after dark, so a shop
// front reads lit from the sidewalk. The city keeps its four-light cap.
import * as THREE from "three";

/** The fill by day and after dark, as a share of each surface's albedo (it
 * can exceed 1 at night: the glow outshines a plain lit surface). */
export const DAY_FILL = 0.08;
export const NIGHT_FILL = 1.05;
/** The fill's color: warm, like shop ceiling lights. */
export const WARM = new THREE.Color("#ffd9ad");

/** The one uniform every filled room material reads. */
export const INTERIOR_FILL: THREE.IUniform<THREE.Color> = {
  value: new THREE.Color(0, 0, 0),
};
/** The player's own: the interior fill while she stands inside a walk-in
 * venue, black on the street (WalkInInteriors sets it each frame). */
export const PLAYER_FILL: THREE.IUniform<THREE.Color> = {
  value: new THREE.Color(0, 0, 0),
};

/** The fill level for the city's `neon` (0 by day, 1 at night; clamped), a
 * straight blend from `DAY_FILL` to `NIGHT_FILL`. */
export function interiorFillAt(neon: number): number {
  const t = Math.min(1, Math.max(0, neon));
  return DAY_FILL + (NIGHT_FILL - DAY_FILL) * t;
}

/** Sets the shared fill for the hour (its `neon`). */
export function setInteriorFill(neon: number): void {
  INTERIOR_FILL.value.copy(WARM).multiplyScalar(interiorFillAt(neon));
}

/**
 * Adds the fill to a lit material's fragment shader: declares the uniform,
 * binds it to `fill`, and adds `fill * albedo` to the emitted light right after
 * the emissive map. A shader without that include is left unchanged except for
 * the (then unused) uniform.
 */
export function addFill(
  shader: {
    uniforms: Record<string, THREE.IUniform>;
    fragmentShader: string;
  },
  fill: THREE.IUniform<THREE.Color> = INTERIOR_FILL,
): void {
  shader.uniforms.interiorFill = fill;
  shader.fragmentShader =
    "uniform vec3 interiorFill;\n" +
    shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += interiorFill * diffuseColor.rgb;",
    );
}

/** The material kinds the fill can patch (they have the emissive chunk). */
type Lit =
  | THREE.MeshStandardMaterial
  | THREE.MeshLambertMaterial
  | THREE.MeshPhongMaterial
  | THREE.MeshToonMaterial;

function isLit(m: THREE.Material): m is Lit {
  return (
    m instanceof THREE.MeshStandardMaterial ||
    m instanceof THREE.MeshLambertMaterial ||
    m instanceof THREE.MeshPhongMaterial ||
    m instanceof THREE.MeshToonMaterial
  );
}

/**
 * A filled copy of `m`, or null for a material to leave alone: unlit ones
 * (basic, shader), and lamps and signs, which glow on their own and may
 * be animated through the original. The copy runs the original's own
 * shader patch first (box mapping, garments), then adds `fill`. Copies
 * bound to different fills share one shader program.
 */
export function filled<M extends THREE.Material>(
  m: M,
  fill: THREE.IUniform<THREE.Color> = INTERIOR_FILL,
): M | null {
  if (!isLit(m)) return null;
  if (m.emissiveMap || m.emissive.getHex() !== 0) return null;
  const copy = m.clone();
  copy.onBeforeCompile = (shader, renderer) => {
    m.onBeforeCompile(shader, renderer);
    addFill(shader, fill);
  };
  copy.customProgramCacheKey = () =>
    `${m.customProgramCacheKey()}|interior-fill`;
  return copy;
}

/** How strongly a lit shop's light falls out onto the sidewalk: none by day,
 * rising through dusk to 0.7 at full night (`neon` clamped to 0..1). */
export function spillAt(neon: number): number {
  return 0.7 * Math.min(1, Math.max(0, neon));
}

/**
 * A storefront pane's shader: a faint sheen of the sky's horizon color
 * that grows toward grazing angles (a Fresnel term), so by day the glass
 * reads as glass, not a hole; after dark the sky goes dark and the pane
 * takes a little of the interior fill instead, as lit glass does.
 */
export function addGlass(
  shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string },
  sky: THREE.IUniform<THREE.Color>,
): void {
  shader.uniforms.glassSky = sky;
  shader.uniforms.interiorFill = INTERIOR_FILL;
  shader.fragmentShader =
    "uniform vec3 glassSky;\nuniform vec3 interiorFill;\n" +
    shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      [
        "float facing = abs(dot(normalize(vViewPosition), normal));",
        "float sheen = 0.18 + 0.7 * pow(1.0 - facing, 4.0);",
        "outgoingLight += glassSky * sheen + interiorFill * 0.12;",
        "diffuseColor.a = clamp(diffuseColor.a + sheen * 0.35, 0.0, 0.85);",
        "#include <opaque_fragment>",
      ].join("\n\t"),
    );
}
