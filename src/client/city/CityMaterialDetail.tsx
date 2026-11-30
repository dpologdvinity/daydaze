// Realistic-only surface scans and asphalt wear.
import { useThree } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import * as THREE from "three";
import type { KindMeshes } from "./meshes.ts";
import { groundDetailMaps, groundOcclusion } from "./worldTexture.ts";

const SCANS: readonly (readonly [keyof KindMeshes, string])[] = [
  ["road", "asphalt_02"],
  ["sidewalk", "concrete_pavement"],
  ["planks", "wood_floor_deck"],
  ["brick", "brick_wall_02"],
  ["stucco", "painted_plaster_wall"],
  ["concrete", "concrete_wall_008"],
  ["siding", "corrugated_iron"],
];

/** Blend a second asphalt scan only into irregular patches on the road. */
function applyRoadWear(
  road: THREE.Material | THREE.Material[],
  invalidate: () => void,
) {
  if (!(road instanceof THREE.MeshStandardMaterial)) return;
  const wear = new THREE.TextureLoader().load(
    "/textures/worn_asphalt/diff.jpg",
    invalidate,
  );
  wear.wrapS = wear.wrapT = THREE.RepeatWrapping;
  wear.colorSpace = THREE.SRGBColorSpace;
  wear.anisotropy = 8;
  const compile = road.onBeforeCompile;
  const cacheKey = road.customProgramCacheKey;
  road.onBeforeCompile = (shader, renderer) => {
    compile.call(road, shader, renderer);
    shader.uniforms.uRoadWear = { value: wear };
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform sampler2D uRoadWear;\nvoid main() {")
      .replace(
        "diffuseColor.rgb *= groundMul;",
        [
          "float wornPatch = smoothstep(0.55, 0.76, boxNoise(vWorldXZ * 0.19));",
          "vec3 wornColor = texture2D(uRoadWear, vWorldXZ * 0.5).rgb;",
          "diffuseColor.rgb = mix(diffuseColor.rgb, wornColor, wornPatch * 0.65);",
          "diffuseColor.rgb *= groundMul;",
        ].join("\n"),
      );
  };
  road.customProgramCacheKey = () => `${cacheKey.call(road)}|road-wear`;
  road.needsUpdate = true;
  return () => {
    road.onBeforeCompile = compile;
    road.customProgramCacheKey = cacheKey;
    road.needsUpdate = true;
    wear.dispose();
  };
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
    const apply = (material: THREE.Material | THREE.Material[], id: string) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      let map = maps.get(id);
      if (!map) {
        map = groundOcclusion(id, invalidate);
        maps.set(id, map);
      }
      const { aoMap, aoMapIntensity, normalMap, roughnessMap } = material;
      material.aoMap = map;
      material.aoMapIntensity = 0.65;
      material.needsUpdate = true;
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
      restore.push(() => {
        material.aoMap = aoMap;
        material.aoMapIntensity = aoMapIntensity;
        material.needsUpdate = true;
      });
    };
    for (const [kind, id] of SCANS) apply(meshes[kind].material, id);
    apply(ground, "concrete_pavement");
    const restoreRoad = applyRoadWear(meshes.road.material, invalidate);
    return () => {
      restoreRoad?.();
      for (const reset of restore) reset();
      for (const map of maps.values()) map.dispose();
    };
  }, [ground, meshes, invalidate]);

  return null;
}
