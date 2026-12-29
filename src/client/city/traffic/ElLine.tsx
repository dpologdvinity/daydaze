// The El you can see: the steel trestle over Main Avenue, each station's
// platform, roof and stairs (all boxes from src/game/city/traffic/el.ts merged into
// four meshes), and the train, three cars of Quaternius' Train Pack (CC0,
// built by art/city/el_train.py) that runs on the shared timetable.

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useDetail } from "../../world/quality.ts";
import {
  Component,
  useEffect,
  useMemo,
  useRef,
  type JSX,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ROAD_NODES } from "../../../game/city/layout.ts";
import {
  EL_DECK_Y,
  EL_Z,
  elBoxes,
  elTrainAt,
  type ElBox,
} from "../../../game/city/traffic/el.ts";
import { elClock } from "./elLayout.ts";
import { boxMapped, groundMaps } from "../worldTexture.ts";

// Public URLs of the train's end car and middle car.
const FRONT = "/models/el/train-front.glb";
const WAGON = "/models/el/train-wagon.glb";
/** Cars are 12 m long; the train is front, wagon, front turned about. */
const CAR = 12;

// The El's box materials, in draw order: one merged mesh per kind.
const KINDS = [
  "steel",
  "stone",
  "rail",
  "roof",
] as const satisfies readonly ElBox["kind"][];

/** Materials for the trestle, stone, rail and roof boxes (buildings/CityMaterialDetail.tsx swaps in richer maps on the realistic tier). */
export const EL_MATERIALS: Record<ElBox["kind"], THREE.MeshStandardMaterial> = {
  steel: boxMapped(
    new THREE.MeshStandardMaterial({
      ...groundMaps("metal_plate"),
      // the El is painted dark green steel, like the real ones
      color: "#3a4a3e",
      roughness: 0.58,
      metalness: 0.32,
      emissive: "#22302d",
      emissiveIntensity: 0.5,
    }),
    0.6,
    { weather: true },
  ),
  stone: boxMapped(
    new THREE.MeshStandardMaterial({
      ...groundMaps("concrete_wall_008"),
      color: "#9a948c",
      roughness: 0.88,
      emissive: "#2a2630",
      emissiveIntensity: 0.4,
    }),
    0.35,
    { weather: true },
  ),
  rail: boxMapped(
    new THREE.MeshStandardMaterial({
      ...groundMaps("metal_plate"),
      color: "#d4d8e0",
      roughness: 0.35,
      metalness: 0.45,
    }),
    1.0,
  ),
  roof: boxMapped(
    new THREE.MeshStandardMaterial({
      ...groundMaps("corrugated_iron"),
      color: "#3b3f3a",
      roughness: 0.65,
      metalness: 0.22,
      emissive: "#163a35",
      emissiveIntensity: 0.5,
    }),
    0.5,
    { weather: true },
  ),
};

/** The x of every north-south street crossing the El's avenue, where the columns must not stand. */
const CROSS = [
  ...new Set(
    ROAD_NODES.filter((n) => Math.abs(n.position[1]) === 192).map(
      (n) => n.position[0],
    ),
  ),
];

/** Boxes of one material merged into one geometry. */
function merged(boxes: readonly ElBox[]): THREE.BufferGeometry {
  const parts = boxes.map((b) => {
    const g = new THREE.BoxGeometry(b.sx, b.sy, b.sz);
    g.translate(b.x, b.y, b.z + EL_Z);
    return g;
  });
  const out = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!out) throw new Error("the El has no boxes");
  return out;
}

/** A car's geometry with plain float attributes (the file stores them quantized). */
function plain(
  source: THREE.BufferGeometry,
  node: THREE.Mesh,
): THREE.BufferGeometry {
  const copy = (name: string, size: number) => {
    const a = source.getAttribute(name);
    const f = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) {
      f[i * size] = a.getX(i);
      f[i * size + 1] = a.getY(i);
      if (size > 2) f[i * size + 2] = a.getZ(i);
    }
    return new THREE.BufferAttribute(f, size);
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", copy("position", 3));
  g.setAttribute("normal", copy("normal", 3));
  g.setAttribute("color", copy("color", 3));
  g.setIndex(source.getIndex());
  node.updateWorldMatrix(true, false);
  g.applyMatrix4(node.matrixWorld);
  return g;
}

// One vertex-colored material shared by every train car.
const CAR_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.45,
  metalness: 0.2,
  emissive: "#202838",
  emissiveIntensity: 0.5,
});

// The first mesh in a loaded model; throws if it has none.
function firstMesh(root: THREE.Object3D): THREE.Mesh {
  let found: THREE.Mesh | null = null;
  root.traverse((o) => {
    if (!found && o instanceof THREE.Mesh) found = o;
  });
  if (!found) throw new Error("the train car has no mesh");
  return found;
}

/** A train that fails to load (a missing file, a bad GLB) must not take the
 * city down with it: the scene carries on without the El. */
export class ElLineBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: Error) {
    console.warn("the El could not be drawn", error);
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The trestle, stations and train. The merged trestle geometry skips the
 * girder detail on the low tier; each frame only the train group moves, to the
 * position the shared timetable (`elClock`) puts it at.
 */
export function ElLine(): JSX.Element {
  const front = useGLTF(FRONT);
  const wagon = useGLTF(WAGON);
  const train = useRef<THREE.Group>(null);
  // the girder detail (flanges, stiffeners, brackets) is a few thousand
  // boxes the low tier's triangle budget cannot spare
  const detail = useDetail();
  const trestle = useMemo(() => {
    const boxes = elBoxes(CROSS, detail !== "low");
    return KINDS.map((kind) => ({
      kind,
      geometry: merged(boxes.filter((b) => b.kind === kind)),
    }));
  }, [detail]);
  const cars = useMemo(() => {
    const f = firstMesh(front.scene);
    const w = firstMesh(wagon.scene);
    return {
      front: plain(f.geometry, f),
      wagon: plain(w.geometry, w),
    };
  }, [front, wagon]);
  useEffect(
    () => () => {
      trestle.forEach((t) => t.geometry.dispose());
      cars.front.dispose();
      cars.wagon.dispose();
    },
    [trestle, cars],
  );
  useFrame(() => {
    const g = train.current;
    if (!g) return;
    const t = elTrainAt(elClock());
    g.position.set(t.x, EL_DECK_Y + 0.16, EL_Z);
  });
  return (
    <>
      {trestle.map(({ kind, geometry }) => (
        <mesh
          key={kind}
          geometry={geometry}
          material={EL_MATERIALS[kind]}
          frustumCulled={false}
        />
      ))}
      <group ref={train}>
        <mesh
          geometry={cars.front}
          material={CAR_MATERIAL}
          position-x={CAR}
          frustumCulled={false}
        />
        <mesh
          geometry={cars.wagon}
          material={CAR_MATERIAL}
          frustumCulled={false}
        />
        <mesh
          geometry={cars.front}
          material={CAR_MATERIAL}
          position-x={-CAR}
          rotation-y={Math.PI}
          frustumCulled={false}
        />
      </group>
    </>
  );
}

useGLTF.preload(FRONT);
useGLTF.preload(WAGON);
