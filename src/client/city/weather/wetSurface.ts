// Wet asphalt and planks catch elongated color from nearby planned signs.
// `wetSurface` patches a material's shader for rain (damp darkening, puddles,
// sheen, lightning glints and neon streaks); the shared uniforms below are set
// by CityScene (`setWetWeather`, `setWetLightning`, `setWetSigns`), so every
// wet material changes together. It must wrap a `worldMapped` material
// (worldTexture.ts), whose shader supplies `vWorldXZ` and `boxNoise`.
import { Color, Vector3, type MeshStandardMaterial } from "three";
import type { Light } from "../../../game/city/instanceTypes.ts";
import { POINT_LIGHTS } from "../../../game/city/tuning.ts";

// The nearest sign lights (as many as the high tier's real lights), mirrored
// into the shader as world positions and colors.
const positions = Array.from(
  { length: POINT_LIGHTS.high },
  () => new Vector3(),
);
const colors = positions.map(() => new Color(0));
const wetUniforms = {
  uWetness: { value: 0 },
  uWetNeon: { value: 0 },
  uWetStorm: { value: 0 },
  uWetLightning: { value: 0 },
  uWetSignCount: { value: 0 },
  uWetSigns: { value: positions },
  uWetSignColors: { value: colors },
};

/** Sets how wet the ground is (`rain` 0..1), how strongly neon streaks show (`neon` 0..1) and the storm level. */
export function setWetWeather(rain: number, neon: number, storm = 0): void {
  wetUniforms.uWetness.value = rain;
  wetUniforms.uWetNeon.value = neon;
  wetUniforms.uWetStorm.value = storm;
}

/** Sets the current lightning flash level (0..1) that glints on puddles. */
export function setWetLightning(flash: number): void {
  wetUniforms.uWetLightning.value = flash;
}

/** Copies the first few sign lights' positions and colors into the shader uniforms (no allocation). */
export function setWetSigns(signs: readonly Light[]): void {
  const count = Math.min(signs.length, positions.length);
  wetUniforms.uWetSignCount.value = count;
  for (let i = 0; i < count; i++) {
    const { x, y, z, color } = signs[i];
    positions[i].set(x, y, z);
    colors[i].set(color);
  }
}

/**
 * Per-material look: the noise level where puddles begin, how much damp ground
 * and puddles darken the color (0..1 fractions), the roughness each settles
 * to, and a multiplier on the sheen and neon streaks.
 */
export type WetOptions = {
  puddleThreshold?: number;
  dampDarken?: number;
  puddleDarken?: number;
  dampRoughness?: number;
  puddleRoughness?: number;
  neonGain?: number;
};

/** Add weather to a world-mapped material without another mesh or render pass. */
export function wetSurface(
  material: MeshStandardMaterial,
  options: WetOptions = {},
): MeshStandardMaterial {
  const {
    puddleThreshold = 0.55,
    dampDarken = 0.3,
    puddleDarken = 0.22,
    dampRoughness = 0.28,
    puddleRoughness = 0.045,
    neonGain = 1,
  } = options;
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    Object.assign(shader.uniforms, wetUniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        /* glsl */ `
uniform float uWetness;
uniform float uWetNeon;
uniform float uWetStorm;
uniform float uWetLightning;
uniform int uWetSignCount;
uniform vec3 uWetSigns[${POINT_LIGHTS.high}];
uniform vec3 uWetSignColors[${POINT_LIGHTS.high}];
void main() {`,
      )
      .replace(
        "#include <normal_fragment_begin>",
        /* glsl */ `
float puddle = 0.0;
if (uWetness > 0.0) {
  float puddleField = boxNoise(vWorldXZ * 0.16) * 0.65 + boxNoise(vWorldXZ * 0.43) * 0.35;
  puddle = smoothstep(${puddleThreshold.toFixed(3)} - 0.12 * uWetness, ${(puddleThreshold + 0.17).toFixed(3)} - 0.08 * uWetness, puddleField) * uWetness;
  diffuseColor.rgb *= 1.0 - ${dampDarken.toFixed(3)} * uWetness - ${puddleDarken.toFixed(3)} * puddle;
  roughnessFactor = mix(roughnessFactor, ${dampRoughness.toFixed(3)}, uWetness * 0.82);
  roughnessFactor = mix(roughnessFactor, ${puddleRoughness.toFixed(3)}, puddle);
}
#include <normal_fragment_begin>`,
      )
      .replace(
        "#include <lights_fragment_begin>",
        /* glsl */ `
#ifdef USE_NORMALMAP
normal = normalize(mix(normal, nonPerturbedNormal, puddle * 0.92));
#endif
#include <lights_fragment_begin>`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
#include <emissivemap_fragment>
if (uWetness > 0.0) {
  vec2 eye = cameraPosition.xz - vWorldXZ;
  float grazing = max(0.0, 1.0 - abs(cameraPosition.y) / max(length(vec3(eye, cameraPosition.y)), 0.01));
  float sheenBase = 0.025 + 0.045 * uWetStorm;
  float puddleSpec = grazing * grazing * (0.45 + 1.45 * puddle);
  vec3 skySheen = mix(vec3(0.025, 0.034, 0.048), vec3(0.075, 0.095, 0.135), puddle) * (0.45 + 0.55 * uWetStorm);
  totalEmissiveRadiance += (skySheen + vec3(sheenBase, sheenBase * 1.18, sheenBase * 1.42)) * puddleSpec * uWetness * (0.65 + 0.35 * ${neonGain.toFixed(3)});
  if (uWetLightning > 0.0) {
    totalEmissiveRadiance += vec3(0.24, 0.29, 0.40) * uWetLightning * puddleSpec * uWetness;
  }
  if (uWetNeon > 0.0) {
    for (int i = 0; i < ${POINT_LIGHTS.high}; i++) {
      if (i >= uWetSignCount) break;
      vec3 signPos = uWetSigns[i];
      vec2 toEye = cameraPosition.xz - signPos.xz;
      float distanceToEye = max(length(toEye), 0.01);
      vec2 direction = toEye / distanceToEye;
      vec2 offset = vWorldXZ - signPos.xz;
      float along = dot(offset, direction);
      float across = dot(offset, vec2(-direction.y, direction.x));
      float reach = min(distanceToEye * signPos.y / max(signPos.y + cameraPosition.y, 1.0), 23.0);
      float width = (0.48 + max(along, 0.0) * 0.047) * mix(1.0, 0.68, puddle);
      float streak = (1.0 - smoothstep(width * 0.22, width, abs(across)))
        * smoothstep(-0.3, 2.0, along)
        * (1.0 - smoothstep(reach * 0.42, max(2.1, reach), along));
      totalEmissiveRadiance += uWetSignColors[i] * streak * uWetNeon * uWetness * mix(0.65, 1.35, puddle) * ${neonGain.toFixed(3)};
    }
  }
}`,
      );
  };
  material.customProgramCacheKey = () =>
    `${key.call(material)}|wet:${puddleThreshold}:${dampDarken}:${puddleDarken}:${dampRoughness}:${puddleRoughness}:${neonGain}`;
  return material;
}
