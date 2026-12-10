// Loads one day or night panorama for the city lighting and reflective glass.
import { Environment, useEnvironment } from "@react-three/drei";
import { useEffect, useLayoutEffect } from "react";
import * as THREE from "three";
import { hdriDayIntensity } from "../../game/city/daylight.ts";
import type { KindMeshes } from "./meshes.ts";

/** Turns the panorama so its sun sits where the day cycle puts the shadows. */
const SKY_YAW = 2.4;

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
  backdrop,
  glass,
  onReady,
}: {
  night: boolean;
  /** Daylight.sun: by day the panorama's light follows it (hdriDayIntensity). */
  sun: number;
  /** Show the panorama as the sky too (full daylight only). */
  backdrop: boolean;
  glass: KindMeshes | undefined;
  /** True once the panorama is loaded and lighting the scene, false when it unmounts. */
  onReady: (ready: boolean) => void;
}) {
  // by day a real partly cloudy sky lights the city and is its backdrop
  const envMap = useEnvironment({
    files: night
      ? "/hdri/cobblestone_street_night.hdr"
      : "/hdri/kloofendal_48d_partly_cloudy_puresky.hdr",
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
        background={!night && backdrop}
        backgroundIntensity={0.9}
        backgroundRotation={[0, SKY_YAW, 0]}
        environmentRotation={[0, SKY_YAW, 0]}
      />
      {glass && <Glass meshes={glass} envMap={envMap} night={night} />}
    </>
  );
}
