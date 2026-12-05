// Facade detail on the dream city's flat-faced bodies: real doors, window
// frames, shop fronts and cornices from the Downtown City MegaKit
// (art/city/facade_bays.py, public/models/city-dream/facade.glb), hung where
// src/game/city/facade.ts puts them. Every variant is two instanced meshes,
// its frame (white vertex colors times the district's trim tint) and its
// glass (sky by day, warm light at night), all sharing two materials. The low
// tier draws none of it and never fetches the file; the others draw the bays
// within BAY_RANGE of the player (cityFurniture says where she stands).
import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import {
  BAY_VARIANTS,
  TRIMS,
  baysWithin,
  type BayVariant,
} from "../../game/city/facade.ts";
import { useQuality } from "../world/quality.ts";
import { bakedGeometry } from "../world/bakedGeometry.ts";
import { isMesh } from "../world/guards.ts";
import { cityFurniture } from "./CityFurniture.tsx";
import { useDaylight } from "./daylight.ts";
import { disposeInstanced } from "./dispose.ts";
import { boxMapped, groundMaps } from "./worldTexture.ts";

const URL = "/models/city-dream/facade.glb";
/** The most bays of one variant in view at once (facade.test.ts holds the city to it). */
const CAPACITY = 256;
/** Glass by day: a dark sky-teal; at night it takes the warm interior light. */
const GLASS = "#3b6f7c";
const GLASS_LIT = "#ffb464";

/** A variant's meshes: cornices and shutters have no glass, some trims no frame. */
type Parts = { frame?: THREE.InstancedMesh; glass?: THREE.InstancedMesh };

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const TINTS = TRIMS.map((hex) => new THREE.Color(hex));

const meshesOf = (parts: Parts): THREE.InstancedMesh[] =>
  [parts.frame, parts.glass].filter((x) => x !== undefined);

/** One variant's frame and glass meshes, from its node in the file. */
function partsOf(
  scene: THREE.Object3D,
  variant: BayVariant,
  frame: THREE.Material,
  glass: THREE.Material,
): Parts {
  const node = scene.getObjectByName(variant);
  if (!node) throw new Error(`facade.glb has no ${variant}`);
  const found: Partial<Record<"frame" | "glass", THREE.InstancedMesh>> = {};
  node.traverse((o) => {
    if (!isMesh(o)) return;
    const slot = Array.isArray(o.material) ? o.material[0] : o.material;
    if (slot?.name !== "frame" && slot?.name !== "glass") return;
    const mesh = new THREE.InstancedMesh(
      bakedGeometry(o),
      slot.name === "frame" ? frame : glass,
      CAPACITY,
    );
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.name = `facade-${variant}-${slot.name}`;
    found[slot.name] = mesh;
  });
  if (!found.frame && !found.glass)
    throw new Error(`facade.glb's ${variant} has no frame or glass`);
  return found;
}

function FacadeModels(): JSX.Element {
  const gltf = useGLTF(URL);
  const { at, overview } = cityFurniture.use();
  const { neon } = useDaylight();
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const materials = useMemo(
    () => ({
      frame: boxMapped(
        new THREE.MeshStandardMaterial({
          ...groundMaps("concrete_wall_008", { full: true }),
          vertexColors: true,
          roughness: 0.8,
          metalness: 0.04,
        }),
        0.5,
        { weather: true },
      ),
      glass: new THREE.MeshStandardMaterial({
        color: GLASS,
        roughness: 0.14,
        metalness: 0.45,
        emissive: GLASS_LIT,
        emissiveIntensity: 0,
      }),
    }),
    [],
  );
  const parts = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    return new Map(
      BAY_VARIANTS.map((v) => [
        v,
        partsOf(gltf.scene, v, materials.frame, materials.glass),
      ]),
    );
  }, [gltf, materials]);
  useEffect(
    () => () => {
      disposeInstanced(
        [...parts.values()].flatMap((x) => meshesOf(x)),
        false,
      );
      materials.frame.map?.dispose();
      materials.frame.normalMap?.dispose();
      materials.frame.roughnessMap?.dispose();
      materials.frame.dispose();
      materials.glass.dispose();
      delete canvas.dataset.facade;
    },
    [parts, materials, canvas],
  );
  // dim with the night like the rest of the city, and light the glass
  useEffect(() => {
    const k = 1 - 0.55 * neon;
    materials.frame.color.setScalar(k);
    materials.glass.color.set(GLASS).multiplyScalar(k);
    materials.glass.emissiveIntensity = 0.85 * neon;
    invalidate();
  }, [materials, neon, invalidate]);
  useEffect(() => {
    const counts = new Map<BayVariant, number>();
    for (const bay of baysWithin(at, overview)) {
      const mesh = parts.get(bay.variant);
      const i = counts.get(bay.variant) ?? 0;
      if (!mesh || i >= CAPACITY) continue;
      q.setFromAxisAngle(up, bay.yaw);
      p.set(bay.x, bay.y, bay.z);
      s.set(bay.scaleX, bay.scaleY, 1);
      m.compose(p, q, s);
      mesh.frame?.setMatrixAt(i, m);
      mesh.frame?.setColorAt(i, TINTS[bay.trim]);
      mesh.glass?.setMatrixAt(i, m);
      counts.set(bay.variant, i + 1);
    }
    let total = 0;
    for (const [variant, mesh] of parts) {
      const n = counts.get(variant) ?? 0;
      total += n;
      for (const part of meshesOf(mesh)) {
        part.count = n;
        part.instanceMatrix.needsUpdate = true;
        if (part.instanceColor) part.instanceColor.needsUpdate = true;
      }
    }
    // read by the screenshot script and tests: the bays are in and placed
    canvas.dataset.facade = "ready";
    canvas.dataset.facadeBays = String(total);
    invalidate();
  }, [parts, at, overview, canvas, invalidate]);
  return (
    <>
      {[...parts.values()]
        .flatMap((x) => meshesOf(x))
        .map((mesh) => (
          <primitive key={mesh.uuid} object={mesh} />
        ))}
    </>
  );
}

/** The facade detail; the low tier renders nothing and fetches nothing. */
export function FacadeDetail(): JSX.Element | null {
  if (useQuality() === "low") return null;
  return (
    <Suspense fallback={null}>
      <FacadeModels />
    </Suspense>
  );
}
