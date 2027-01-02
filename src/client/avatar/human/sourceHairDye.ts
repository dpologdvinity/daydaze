// Recolors original hair textures at render time while keeping their pixels intact.
// The "source" hair is the glTF hair as authored (materials named
// `hair_original_*`); `HumanDoll.tsx` clones its materials per doll and dyes the
// clone, so the cached model is never touched.
import {
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderChunk,
  type Material,
} from "three";
import { hairDye } from "./hairDye.ts";

/** Clone a source-backed glTF hair material (a standard or unlit basic one named
 * `hair_original_*`) and dye the clone to `color`. Returns null for any other
 * material, or an array, so the caller keeps its own handling. A `_tie`
 * keeps its own material and uses `tieColor` independently of the hair.
 * A source material with a fixed-color tag retains its authored underlay. */
export function cloneSourceHairMaterial(
  material: Material | Material[],
  color: string,
  tieColor?: string,
) {
  if (
    !(
      material instanceof MeshStandardMaterial ||
      material instanceof MeshBasicMaterial
    ) ||
    !material.name.startsWith("hair_original_")
  )
    return null;
  const clone = material.clone();
  // The bow retains its own source finish and ignores the hair dye.
  if (material.name.endsWith("_tie")) {
    if (tieColor) clone.color.set(tieColor);
  } else {
    dyeSourceHair(
      clone,
      material.userData.hair_source_fixed_color === true ? "original" : color,
    );
  }
  return clone;
}

/** Mutates `material` in place: keeps its maps, sets anisotropic filtering and
 * the alpha-to-coverage setup, and (unless `color` is "original") tints it so
 * the strand shading is the texture's luminance relative to its mean, times the
 * dye. Call it on a clone, never on the cached material. */
export function dyeSourceHair(
  material: MeshStandardMaterial | MeshBasicMaterial,
  color: string,
) {
  // 8x anisotropic filtering keeps thin strand cards sharp at grazing angles.
  if (material.map) material.map.anisotropy = 8;
  // MakeHuman's alpha-to-coverage cards keep their soft edge without sorting
  // every overlapping lock. Imported glTF materials keep their own alpha mode.
  const coverage: unknown = material.userData.hair_source_coverage;
  if (coverage === true) {
    material.transparent = false;
    material.depthWrite = true;
    material.alphaTest = 0.3;
    material.alphaToCoverage = true;
  }
  if (color === "original") return;
  const sourceLuminance: unknown = material.userData.hair_source_luminance;
  // Mean luminance of the source texture (precomputed in the asset pipeline).
  // Dividing by it re-centers the strand shading around the chosen dye color;
  // the 0.001 floor avoids dividing by zero, and 1 is the no-data fallback.
  const mean =
    typeof sourceLuminance === "number" && Number.isFinite(sourceLuminance)
      ? Math.max(sourceLuminance, 0.001)
      : 1;
  material.color.copy(hairDye(color));
  material.onBeforeCompile = (shader) => {
    shader.uniforms.hairSourceMean = { value: mean };
    shader.fragmentShader = `uniform float hairSourceMean;\n${shader.fragmentShader}`;
    const mapChunk = ShaderChunk.map_fragment.replace(
      "diffuseColor *= sampledDiffuseColor;",
      `float hairLuminance = dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
       sampledDiffuseColor.rgb = vec3(hairLuminance / hairSourceMean);
       diffuseColor *= sampledDiffuseColor;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      mapChunk,
    );
  };
  material.customProgramCacheKey = () => "source-hair-dye";
}
