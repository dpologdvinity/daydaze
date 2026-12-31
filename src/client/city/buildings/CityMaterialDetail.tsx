// Realistic-tier-only surface detail for the city's instanced materials,
// loaded on demand (it is the default export of its own chunk, mounted by
// CityScene when the quality tier asks for it): AO and normal/roughness scans
// per surface kind, worn and cracked asphalt, sidewalk cracks and stains, and
// wall runoff streaks. It patches the shared materials' shaders once (guarded
// by `patched`) and toggles them with the `detailActive` uniform, so unmounting
// restores the plain look without recompiling.
import { useThree } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import * as THREE from "three";
import type { KindMeshes } from "../meshes.ts";
import { EL_MATERIALS } from "../traffic/ElLine.tsx";
import { groundDetailMaps, groundOcclusion } from "../worldTexture.ts";

// Realistic-tier surface scans: [material kind in `KindMeshes`, scan folder name] pairs, which get an AO map.
const SCANS: readonly (readonly [keyof KindMeshes, string])[] = [
  ["road", "asphalt_02"],
  ["sidewalk", "concrete_pavement_02"],
  ["ground", "coast_sand_01"],
  ["planks", "wood_floor_deck"],
  ["brick", "brick_wall_02"],
  ["stucco", "painted_plaster_wall"],
  ["concrete", "concrete_wall_008"],
  ["siding", "corrugated_iron"],
  ["roof", "bitumen"],
  ["roofGravel", "tarred_gravel"],
  ["roofSkin", "white_plaster_02"],
  ["ledge", "concrete_wall_008"],
  ["pole", "metal_plate"],
  ["palmTrunk", "palm_bark"],
  ["treeTrunk", "palm_bark"],
  ["treeCanopy", "leafy_grass"],
  ["furniture", "painted_metal_shutter"],
];

// Wall kinds that get the leak and water-stain weathering pass.
const WALL_WEATHER_KINDS: readonly (keyof KindMeshes)[] = [
  "brick",
  "stucco",
  "concrete",
];

// Shared uniforms (one set for every patched material) so a texture arriving
// late updates all materials without recompiling them.
const detailUniforms: Record<
  | "uRoadWear"
  | "uRoadDamage"
  | "uSidewalkDamage"
  | "uSidewalkLeak"
  | "uWallLeaking",
  { value: THREE.Texture | null }
> = {
  uRoadWear: { value: null },
  uRoadDamage: { value: null },
  uSidewalkDamage: { value: null },
  uSidewalkLeak: { value: null },
  uWallLeaking: { value: null },
};

// 1 once the detail textures are loaded and the quality tier wants them.
const detailActive = { value: 0 };
// Materials already patched with the detail shader, so each is patched once.
const patched = new WeakSet<THREE.Material>();

// Loads a tiling texture; `srgb` is true for color maps (and the damage atlas,
// whose rgb is blended in as color), false for pure data maps (the leak mask).
// `onLoad` fires when it is ready.
function loadRepeatTexture(path: string, srgb: boolean, onLoad: () => void) {
  const texture = new THREE.TextureLoader().load(path, onLoad);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Attach a Realistic-tier shader patch once per singleton material; toggling the
 * tier flips `detailActive` instead of removing the hook so cached WebGL
 * programs never lose or bind stale uniform objects.
 */
function patchMaterial(
  material: THREE.Material | THREE.Material[],
  tag: string,
  patch: (
    shader: THREE.WebGLProgramParametersWithUniforms,
    renderer: THREE.WebGLRenderer,
  ) => void,
) {
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  if (patched.has(material)) return;
  patched.add(material);
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.uDetailActive = detailActive;
    patch(shader, renderer);
  };
  material.customProgramCacheKey = () => `${cacheKey.call(material)}|${tag}`;
  material.needsUpdate = true;
}

/** Blend worn asphalt and cracked damage bands across city roads. */
function applyRoadWear(road: THREE.Material | THREE.Material[]) {
  patchMaterial(road, "road-wear-v2", (shader) => {
    shader.uniforms.uRoadWear = detailUniforms.uRoadWear;
    shader.uniforms.uRoadDamage = detailUniforms.uRoadDamage;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform float uDetailActive;\nuniform sampler2D uRoadWear;\nuniform sampler2D uRoadDamage;\nvoid main() {\nfloat wornPatch = 0.0;\nfloat roadCrack = 0.0;",
      )
      .replace(
        "diffuseColor.rgb *= groundMul;",
        [
          "if (uDetailActive > 0.5) {",
          "  wornPatch = smoothstep(0.55, 0.76, boxNoise(vWorldXZ * 0.19));",
          "  vec3 wornColor = texture2D(uRoadWear, vWorldXZ * 0.5).rgb;",
          "  diffuseColor.rgb = mix(diffuseColor.rgb, wornColor, wornPatch * 0.65);",
          "  float crackMask = smoothstep(0.58, 0.78, boxNoise(vWorldXZ * 0.14 + 3.1));",
          "  float crackBand = floor(boxNoise(vWorldXZ * 0.07) * 4.0) * 0.25;",
          "  vec2 crackUv = vec2(fract(vWorldXZ.x * 0.18 + vWorldXZ.y * 0.06), crackBand + clamp(fract(vWorldXZ.y * 0.22), 0.04, 0.96) * 0.25);",
          "  vec4 crackTex = texture2D(uRoadDamage, crackUv);",
          "  roadCrack = crackTex.a * crackMask * 0.68;",
          "  diffuseColor.rgb = mix(diffuseColor.rgb, crackTex.rgb * 0.42, roadCrack);",
          "}",
          "diffuseColor.rgb *= groundMul;",
        ].join("\n"),
      )
      .replace(
        "float puddle = 0.0;",
        "if (uDetailActive > 0.5) roughnessFactor = mix(roughnessFactor, 0.9, clamp(roadCrack + wornPatch * 0.25, 0.0, 1.0));\nfloat puddle = 0.0;",
      );
  });
}

/** Add subtle pavement cracks and stains to sidewalks on the Realistic tier. */
function applySidewalkWear(sidewalk: THREE.Material | THREE.Material[]) {
  patchMaterial(sidewalk, "sidewalk-wear-v1", (shader) => {
    shader.uniforms.uSidewalkDamage = detailUniforms.uSidewalkDamage;
    shader.uniforms.uSidewalkLeak = detailUniforms.uSidewalkLeak;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform float uDetailActive;\nuniform sampler2D uSidewalkDamage;\nuniform sampler2D uSidewalkLeak;\nvoid main() {\nfloat pavementCrack = 0.0;\nfloat pavementStain = 0.0;",
      )
      .replace(
        "diffuseColor.rgb *= groundMul;",
        [
          "if (uDetailActive > 0.5) {",
          "  float slabCrackMask = smoothstep(0.68, 0.84, boxNoise(vWorldXZ * 0.21 + 5.7));",
          "  vec2 slabUv = vec2(fract(vWorldXZ.x * 0.25 + vWorldXZ.y * 0.09), 0.25 + clamp(fract(vWorldXZ.y * 0.25), 0.05, 0.95) * 0.25);",
          "  vec4 slabCrack = texture2D(uSidewalkDamage, slabUv);",
          "  pavementCrack = slabCrack.a * slabCrackMask * 0.32;",
          "  float stainSample = texture2D(uSidewalkLeak, vWorldXZ * 0.16).r;",
          "  pavementStain = (1.0 - smoothstep(0.38, 0.95, stainSample)) * 0.22;",
          "  diffuseColor.rgb = mix(diffuseColor.rgb, slabCrack.rgb * 0.55, pavementCrack);",
          "  diffuseColor.rgb *= 1.0 - pavementStain;",
          "}",
          "diffuseColor.rgb *= groundMul;",
        ].join("\n"),
      )
      .replace(
        "float puddle = 0.0;",
        "if (uDetailActive > 0.5) roughnessFactor = clamp(roughnessFactor + pavementCrack * 0.15 + pavementStain * 0.2, 0.05, 1.0);\nfloat puddle = 0.0;",
      );
  });
}

/** Add scanned runoff streaks to box-mapped weathered building and pier walls. */
function applyWallWeather(material: THREE.Material | THREE.Material[]) {
  patchMaterial(material, "wall-leaking-v1", (shader) => {
    shader.uniforms.uWallLeaking = detailUniforms.uWallLeaking;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform float uDetailActive;\nuniform sampler2D uWallLeaking;\nvoid main() {\nfloat wallLeak = 1.0;",
      )
      .replace(
        "diffuseColor *= sampledDiffuseColor;",
        [
          "if (uDetailActive > 0.5) {",
          "  float wallLeakSample = texture2D(uWallLeaking, vec2((vBoxP.x + vBoxP.z) * 0.14, vBoxP.y * 0.11)).r;",
          "  wallLeak = smoothstep(0.32, 0.96, wallLeakSample);",
          "  sampledDiffuseColor.rgb *= mix(0.76, 1.0, wallLeak);",
          "}",
          "diffuseColor *= sampledDiffuseColor;",
        ].join("\n"),
      )
      .replace(
        "roughnessFactor = clamp(roughnessFactor + boxGrime * 0.16, 0.05, 1.0);",
        "roughnessFactor = clamp(roughnessFactor + boxGrime * 0.16 + (1.0 - wallLeak) * 0.14 * uDetailActive, 0.05, 1.0);",
      );
  });
}

/**
 * Applies the detail to `meshes` (the plan's per-kind instanced meshes),
 * `ground` and the El's materials while mounted, and undoes it on unmount.
 * Renders nothing.
 */
export default function CityMaterialDetail({
  meshes,
  ground,
}: {
  meshes: KindMeshes;
  ground: THREE.MeshStandardMaterial;
}) {
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    let active = true;
    const onLoad = () => {
      if (active) invalidate();
    };
    const maps = new Map<string, THREE.Texture>();
    const restore: (() => void)[] = [];
    const restoreMaps = (material: THREE.MeshStandardMaterial, id: string) => {
      const { normalMap, roughnessMap } = material;
      // A visit that booted on Performance started with one-pixel stand-ins.
      // Bring the full scans back when the player changes the preset in game.
      if (
        normalMap instanceof THREE.DataTexture &&
        roughnessMap instanceof THREE.DataTexture
      ) {
        const detail = groundDetailMaps(id, true, onLoad);
        detail.normalMap.repeat.copy(normalMap.repeat);
        detail.roughnessMap.repeat.copy(roughnessMap.repeat);
        material.normalMap = detail.normalMap;
        material.roughnessMap = detail.roughnessMap;
        restore.push(() => {
          material.normalMap = normalMap;
          material.roughnessMap = roughnessMap;
          detail.normalMap.dispose();
          detail.roughnessMap.dispose();
        });
      }
    };
    const apply = (material: THREE.Material | THREE.Material[], id: string) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      let map = maps.get(id);
      if (!map) {
        map = groundOcclusion(id, onLoad);
        maps.set(id, map);
      }
      const { aoMap, aoMapIntensity } = material;
      material.aoMap = map;
      material.aoMapIntensity = 0.65;
      material.needsUpdate = true;
      restoreMaps(material, id);
      restore.push(() => {
        material.aoMap = aoMap;
        material.aoMapIntensity = aoMapIntensity;
        material.needsUpdate = true;
      });
    };
    for (const [kind, id] of SCANS) apply(meshes[kind].material, id);
    apply(ground, "concrete_pavement");
    apply(EL_MATERIALS.stone, "concrete_wall_008");
    apply(EL_MATERIALS.roof, "corrugated_iron");
    restoreMaps(EL_MATERIALS.steel, "metal_plate");
    restoreMaps(EL_MATERIALS.rail, "metal_plate");

    const wear = loadRepeatTexture(
      "/textures/worn_asphalt/diff.jpg",
      true,
      onLoad,
    );
    const damage = loadRepeatTexture(
      "/textures/asphalt_damage/diff.webp",
      true,
      onLoad,
    );
    const leaking = loadRepeatTexture(
      "/textures/wall_leaking/diff.webp",
      false,
      onLoad,
    );
    detailUniforms.uRoadWear.value = wear;
    detailUniforms.uRoadDamage.value = damage;
    detailUniforms.uSidewalkDamage.value = damage;
    detailUniforms.uSidewalkLeak.value = leaking;
    detailUniforms.uWallLeaking.value = leaking;
    detailActive.value = 1;

    applyRoadWear(meshes.road.material);
    applySidewalkWear(meshes.sidewalk.material);
    for (const kind of WALL_WEATHER_KINDS)
      applyWallWeather(meshes[kind].material);
    applyWallWeather(EL_MATERIALS.stone);

    return () => {
      active = false;
      detailActive.value = 0;
      detailUniforms.uRoadWear.value = null;
      detailUniforms.uRoadDamage.value = null;
      detailUniforms.uSidewalkDamage.value = null;
      detailUniforms.uSidewalkLeak.value = null;
      detailUniforms.uWallLeaking.value = null;
      for (const reset of restore) reset();
      for (const map of maps.values()) map.dispose();
      wear.dispose();
      damage.dispose();
      leaking.dispose();
    };
  }, [ground, meshes, invalidate]);

  return null;
}
