// A stock car from the Quaternius Realistic Car Pack, part of
// `activities/speedway`: the glTF model repainted with a canvas livery texture
// (numbers, racing stripes, sponsor logos from `stockCarArt.ts`). The car is
// drawn facing +z (yaw 0), which is the physics' heading. The livery assumes
// the model's UVs follow the atlas layout of `stockCarPaint` (hood and roof
// in the top half, doors in the bottom). The racing scene (`../Speedway.tsx`)
// owns the group through `ref` and shows it with `visible`.

import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo, type Ref } from "react";
import * as THREE from "three";
import { useCanvasTexture } from "./canvasTextures.ts";
import {
  STOCK_LIVERIES,
  stockCarPaint,
  type StockLivery,
} from "./stockCarArt.ts";

/** The four stock-car bodies; liveries are cycled over them by `index`. */
const CAR_MODELS = [
  "/models/speedway/stock-car-1.glb",
  "/models/speedway/stock-car-2.glb",
  "/models/speedway/stock-car-3.glb",
  "/models/speedway/stock-car-4.glb",
];

// Preload all 4 stock car models
for (const url of CAR_MODELS) {
  useGLTF.preload(url);
}

/**
 * A stock car body painted in a livery. `index` picks the body (modulo 4) and,
 * unless `livery` is given, the livery (modulo 6). Hidden unless `visible`.
 * The repaint material is built once per livery and disposed on unmount. The
 * texture key names the livery's number, primary color and sponsor but not its
 * `secondary` or `numberColor`, so two liveries differing only in those would
 * share a texture for the same `index`.
 */
export function StockCarMesh({
  index,
  livery,
  ref,
  visible = false,
}: {
  index: number;
  livery?: StockLivery;
  ref?: Ref<THREE.Group>;
  visible?: boolean;
}) {
  const modelUrl = CAR_MODELS[index % CAR_MODELS.length];
  const { scene } = useGLTF(modelUrl);
  const liv = livery ?? STOCK_LIVERIES[index % STOCK_LIVERIES.length];

  const texture = useCanvasTexture(
    `stock-car:${index}:${liv.number}:${liv.primary}:${liv.secondary}:${liv.numberColor}:${liv.sponsor}`,
    512,
    512,
    stockCarPaint(liv),
  );

  const material = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.35,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
  }, [texture]);

  useEffect(() => () => material.dispose(), [material]);

  // One mesh per source mesh, sharing the cached glTF's geometry (not cloned)
  // under the livery material. Node transforms inside the file are not
  // carried over, so the meshes are expected to sit at the model origin.
  const carObject = useMemo(() => {
    const root = new THREE.Group();
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const copy = new THREE.Mesh(child.geometry, material);
        copy.castShadow = false;
        copy.receiveShadow = false;
        root.add(copy);
      }
    });
    return root;
  }, [scene, material]);

  return (
    <group ref={ref ?? null} visible={visible}>
      <primitive object={carObject} />
    </group>
  );
}
