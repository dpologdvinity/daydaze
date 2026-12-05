// Realistic-only surface scans and asphalt wear.
import { useThree } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import * as THREE from "three";
import type { KindMeshes } from "./meshes.ts";
import { EL_MATERIALS } from "./ElLine.tsx";
import { groundDetailMaps, groundOcclusion } from "./worldTexture.ts";

const SCANS: readonly (readonly [keyof KindMeshes, string])[] = [
  ["road", "asphalt_02"],
  ["sidewalk", "concrete_pavement"],
  ["planks", "wood_floor_deck"],
  ["brick", "brick_wall_02"],
  ["stucco", "painted_plaster_wall"],
  ["concrete", "concrete_wall_008"],
  ["siding", "corrugated_iron"],
  ["ledge", "concrete_wall_008"],
];

const DETAIL_MAPS: readonly (readonly [keyof KindMeshes, string])[] = [
  ["pole", "metal_plate"],
  ["palmTrunk", "palm_bark"],
  ["furniture", "painted_metal_shutter"],
];

const WALL_WEATHER_KINDS: readonly (keyof KindMeshes)[] = [
  "brick",
  "stucco",
  "concrete",
];

function loadRepeatTexture(
  path: string,
  srgb: boolean,
  invalidate: () => void,
) {
  const texture = new THREE.TextureLoader().load(path, invalidate);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Patch a material's shader and return a cleanup callback restoring the prior state. */
function patchMaterial(
  material: THREE.Material | THREE.Material[],
  tag: string,
  patch: (
    shader: THREE.WebGLProgramParametersWithUniforms,
    renderer: THREE.WebGLRenderer,
  ) => void,
): (() => void) | undefined {
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    patch(shader, renderer);
  };
  material.customProgramCacheKey = () => `${cacheKey.call(material)}|${tag}`;
  material.needsUpdate = true;
  return () => {
    material.onBeforeCompile = compile;
    material.customProgramCacheKey = cacheKey;
    material.needsUpdate = true;
  };
}

/** Blend worn asphalt and cracked damage bands across city roads. */
function applyRoadWear(
  road: THREE.Material | THREE.Material[],
  wear: THREE.Texture,
  damage: THREE.Texture,
) {
  return patchMaterial(road, "road-wear-v2", (shader) => {
    shader.uniforms.uRoadWear = { value: wear };
    shader.uniforms.uRoadDamage = { value: damage };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform sampler2D uRoadWear;\nuniform sampler2D uRoadDamage;\nvoid main() {",
      )
      .replace(
        "diffuseColor.rgb *= groundMul;",
        [
          "float wornPatch = smoothstep(0.55, 0.76, boxNoise(vWorldXZ * 0.19));",
          "vec3 wornColor = texture2D(uRoadWear, vWorldXZ * 0.5).rgb;",
          "diffuseColor.rgb = mix(diffuseColor.rgb, wornColor, wornPatch * 0.65);",
          "float crackMask = smoothstep(0.58, 0.78, boxNoise(vWorldXZ * 0.14 + 3.1));",
          "float crackBand = floor(boxNoise(vWorldXZ * 0.07) * 4.0) * 0.25;",
          "vec2 crackUv = vec2(fract(vWorldXZ.x * 0.18 + vWorldXZ.y * 0.06), crackBand + clamp(fract(vWorldXZ.y * 0.22), 0.04, 0.96) * 0.25);",
          "vec4 crackTex = texture2D(uRoadDamage, crackUv);",
          "float roadCrack = crackTex.a * crackMask * 0.68;",
          "diffuseColor.rgb = mix(diffuseColor.rgb, crackTex.rgb * 0.42, roadCrack);",
          "diffuseColor.rgb *= groundMul;",
        ].join("\n"),
      )
      .replace(
        "float puddle = 0.0;",
        "roughnessFactor = mix(roughnessFactor, 0.9, clamp(roadCrack + wornPatch * 0.25, 0.0, 1.0));\nfloat puddle = 0.0;",
      );
  });
}

/** Add subtle pavement cracks and stains to sidewalks on the Realistic tier. */
function applySidewalkWear(
  sidewalk: THREE.Material | THREE.Material[],
  damage: THREE.Texture,
  leaking: THREE.Texture,
) {
  return patchMaterial(sidewalk, "sidewalk-wear-v1", (shader) => {
    shader.uniforms.uSidewalkDamage = { value: damage };
    shader.uniforms.uSidewalkLeak = { value: leaking };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform sampler2D uSidewalkDamage;\nuniform sampler2D uSidewalkLeak;\nvoid main() {",
      )
      .replace(
        "diffuseColor.rgb *= groundMul;",
        [
          "float slabCrackMask = smoothstep(0.68, 0.84, boxNoise(vWorldXZ * 0.21 + 5.7));",
          "vec2 slabUv = vec2(fract(vWorldXZ.x * 0.25 + vWorldXZ.y * 0.09), 0.25 + clamp(fract(vWorldXZ.y * 0.25), 0.05, 0.95) * 0.25);",
          "vec4 slabCrack = texture2D(uSidewalkDamage, slabUv);",
          "float pavementCrack = slabCrack.a * slabCrackMask * 0.32;",
          "float stainSample = texture2D(uSidewalkLeak, vWorldXZ * 0.16).r;",
          "float pavementStain = (1.0 - smoothstep(0.38, 0.95, stainSample)) * 0.22;",
          "diffuseColor.rgb = mix(diffuseColor.rgb, slabCrack.rgb * 0.55, pavementCrack);",
          "diffuseColor.rgb *= 1.0 - pavementStain;",
          "diffuseColor.rgb *= groundMul;",
        ].join("\n"),
      )
      .replace(
        "float puddle = 0.0;",
        "roughnessFactor = clamp(roughnessFactor + pavementCrack * 0.15 + pavementStain * 0.2, 0.05, 1.0);\nfloat puddle = 0.0;",
      );
  });
}

/** Add scanned runoff streaks to box-mapped weathered building and pier walls. */
function applyWallWeather(
  material: THREE.Material | THREE.Material[],
  leaking: THREE.Texture,
) {
  return patchMaterial(material, "wall-leaking-v1", (shader) => {
    shader.uniforms.uWallLeaking = { value: leaking };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform sampler2D uWallLeaking;\nvoid main() {",
      )
      .replace(
        "diffuseColor *= sampledDiffuseColor;",
        [
          "float wallLeakSample = texture2D(uWallLeaking, vec2((vBoxP.x + vBoxP.z) * 0.14, vBoxP.y * 0.11)).r;",
          "float wallLeak = smoothstep(0.32, 0.96, wallLeakSample);",
          "sampledDiffuseColor.rgb *= mix(0.76, 1.0, wallLeak);",
          "diffuseColor *= sampledDiffuseColor;",
        ].join("\n"),
      )
      .replace(
        "roughnessFactor = clamp(roughnessFactor + boxGrime * 0.16, 0.05, 1.0);",
        "roughnessFactor = clamp(roughnessFactor + boxGrime * 0.16 + (1.0 - wallLeak) * 0.14, 0.05, 1.0);",
      );
  });
}

export default function CityMaterialDetail({
  meshes,
  ground,
}: {
  meshes: KindMeshes;
  ground: THREE.MeshStandardMaterial;
}) {
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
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
        const detail = groundDetailMaps(id, true, invalidate);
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
        map = groundOcclusion(id, invalidate);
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
    for (const [kind, id] of DETAIL_MAPS) {
      const m = meshes[kind].material;
      if (m instanceof THREE.MeshStandardMaterial) restoreMaps(m, id);
    }
    restoreMaps(EL_MATERIALS.steel, "metal_plate");
    restoreMaps(EL_MATERIALS.rail, "metal_plate");

    const wear = loadRepeatTexture(
      "/textures/worn_asphalt/diff.jpg",
      true,
      invalidate,
    );
    const damage = loadRepeatTexture(
      "/textures/asphalt_damage/diff.webp",
      true,
      invalidate,
    );
    const leaking = loadRepeatTexture(
      "/textures/wall_leaking/diff.webp",
      false,
      invalidate,
    );

    const patches = [
      applyRoadWear(meshes.road.material, wear, damage),
      applySidewalkWear(meshes.sidewalk.material, damage, leaking),
      ...WALL_WEATHER_KINDS.map((kind) =>
        applyWallWeather(meshes[kind].material, leaking),
      ),
      applyWallWeather(EL_MATERIALS.stone, leaking),
    ];
    return () => {
      for (const reset of patches) reset?.();
      for (const reset of restore) reset();
      for (const map of maps.values()) map.dispose();
      wear.dispose();
      damage.dispose();
      leaking.dispose();
    };
  }, [ground, meshes, invalidate]);

  return null;
}
