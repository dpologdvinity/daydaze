// Loads one day or night panorama for the city lighting and reflective glass.
import { Environment, useEnvironment } from "@react-three/drei";
import { useEffect, useLayoutEffect } from "react";
import * as THREE from "three";
import { hdriDayIntensity } from "../../game/city/daylight.ts";
import type { KindMeshes } from "./meshes.ts";

function Glass({
  meshes,
  envMap,
  night,
}: {
  meshes: KindMeshes;
  envMap: THREE.Texture;
  night: boolean;
}) {
  useLayoutEffect(() => {
    const curtain = meshes.curtain.material;
    if (!(curtain instanceof THREE.MeshStandardMaterial)) return;

    const baked = meshes.glass.material;
    const { envMap: bakedEnv, envMapIntensity: bakedIntensity } = curtain;
    const glass = new THREE.MeshPhysicalMaterial({
      color: "#9ab6cf",
      roughness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMap,
      envMapIntensity: night ? 1.2 : 0.35,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    meshes.glass.material = glass;
    curtain.envMap = envMap;
    curtain.envMapIntensity = night ? 1.2 : 0.45;
    curtain.needsUpdate = true;
    return () => {
      meshes.glass.material = baked;
      glass.dispose();
      curtain.envMap = bakedEnv;
      curtain.envMapIntensity = bakedIntensity;
      curtain.needsUpdate = true;
    };
  }, [envMap, meshes, night]);

  return null;
}

export default function CityHdri({
  night,
  sun,
  glass,
  onReady,
}: {
  night: boolean;
  /** Daylight.sun: by day the panorama's light follows it (hdriDayIntensity). */
  sun: number;
  glass: KindMeshes | undefined;
  /** True once the panorama is loaded and lighting the scene, false when it unmounts. */
  onReady: (ready: boolean) => void;
}) {
  const envMap = useEnvironment({
    files: night
      ? "/hdri/cobblestone_street_night.hdr"
      : "/hdri/wide_street_01.hdr",
  });
  useEffect(() => () => envMap.dispose(), [envMap]);
  useEffect(() => {
    onReady(true);
    return () => onReady(false);
  }, [onReady]);
  return (
    <>
      <Environment
        map={envMap}
        environmentIntensity={night ? 0.5 : hdriDayIntensity(sun)}
      />
      {glass && <Glass meshes={glass} envMap={envMap} night={night} />}
    </>
  );
}
