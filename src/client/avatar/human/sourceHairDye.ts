// Recolors original hair textures at render time while keeping their pixels intact.
import {
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderChunk,
  type Material,
} from "three";
import { hairDye } from "./hairDye.ts";

/** Clone a source-backed glTF hair material, including authored unlit materials. */
export function cloneSourceHairMaterial(
  material: Material | Material[],
  color: string,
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
  dyeSourceHair(clone, color);
  return clone;
}

/** Preserve source material maps and shade the selected color by source luminance. */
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
