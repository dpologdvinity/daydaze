// Recolors original hair textures at render time while keeping their pixels intact.
import { ShaderChunk, type MeshStandardMaterial } from "three";

/** Preserve source material maps and shade the selected color by source luminance. */
export function dyeSourceHair(material: MeshStandardMaterial, color: string) {
  const sourceLuminance: unknown = material.userData.hair_source_luminance;
  const mean =
    typeof sourceLuminance === "number" && Number.isFinite(sourceLuminance)
      ? Math.max(sourceLuminance, 0.01)
      : 1;
  material.color.set(color);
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
