// The city's undergrowth (src/game/city/growth.ts: the park, front lawns,
// tree pits, dune grass and the street's greenery, vegetation.ts) and the
// park's pond (park.ts): tufts of grass, ferns, hedge bushes, flower beds and
// the pond's rocks, drawn as instanced meshes from the Stylized Nature
// MegaKit's far-twin models (public/models/nature/*-lo.glb), only those near
// the player, and the pond's water. The furniture in the park (fountain, bandstand, boat, ducks,
// benches, blankets) goes through CityFurniture like the street's. Nothing
// here is allocated per frame.

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import {
  GROUND,
  PARK_FOUNTAIN,
  GROWTH_CAP,
  GROWTH_MODELS,
  GROWTH_NEAR_MODELS,
  GROWTH_RANGE,
  POND,
  SHRUB_NEAR,
  type Growth,
  type GrowthKind,
} from "../../game/city/park.ts";
import { ALL_GROWTH } from "../../game/city/growth.ts";
import { useQuality } from "../world/quality.ts";
import { cityFurniture, dimMeshes, partsOf } from "./CityFurniture.tsx";
import { useDaylight } from "./daylight.ts";
import { useReducedMotion } from "../motion.ts";
import { disposeInstanced } from "./dispose.ts";

const KINDS = Object.keys(GROWTH_MODELS).filter(
  (k): k is GrowthKind => k in GROWTH_MODELS,
);

/** One drawn model: a kind's far twin, or (high tier) a shrub's near twin. */
type Variant = { key: string; url: string };
const variant = (kind: GrowthKind, near: boolean): Variant | null => {
  const name = near ? GROWTH_NEAR_MODELS[kind] : GROWTH_MODELS[kind];
  return name
    ? { key: near ? `${kind}-near` : kind, url: `/models/nature/${name}.glb` }
    : null;
};
/** The models a tier loads: every kind's far twin, plus the shrubs' near twins on high. */
const variantsFor = (low: boolean): Variant[] =>
  KINDS.flatMap((k) => [
    variant(k, false),
    low ? null : variant(k, true),
  ]).filter((v): v is Variant => v !== null);

/** The kit's plants are sized for its 8 m trees; the undergrowth shrinks to a park's. The shrubs are already life size. */
const SCALE: Record<GrowthKind, number> = {
  grass: 0.3,
  wispy: 0.4,
  dune: 0.35,
  fern: 0.5,
  bush: 1,
  privet: 1,
  laurel: 1,
  juniper: 1,
  flowering: 1,
  rose: 1,
  flowers3: 0.4,
  flowers4: 0.4,
  rock: 0.45,
};

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

const GROWTH = ALL_GROWTH;

/** Growth within range with its distance, nearest first, so a full cap drops the far tufts. */
function nearby(
  growth: readonly Growth[],
  at: readonly [number, number],
  low: boolean,
): { g: Growth; d: number }[] {
  const near: { g: Growth; d: number }[] = [];
  for (const g of growth) {
    if (low && g.detail) continue;
    const d = Math.hypot(g.x - at[0], g.z - at[1]);
    if (d <= GROWTH_RANGE[g.kind][low ? 0 : 1]) near.push({ g, d });
  }
  return near.sort((a, b) => a.d - b.d);
}

function place(
  meshes: ReadonlyMap<string, THREE.InstancedMesh[]>,
  growth: readonly Growth[],
  at: readonly [number, number],
  low: boolean,
  overview: boolean,
) {
  const counts = new Map<string, number>();
  // pulled out to the overview the tufts near her are a few pixels: none drawn
  for (const { g, d } of overview ? [] : nearby(growth, at, low)) {
    const key =
      !low && d <= SHRUB_NEAR && g.kind in GROWTH_NEAR_MODELS
        ? `${g.kind}-near`
        : g.kind;
    const n = counts.get(key) ?? 0;
    if (n >= GROWTH_CAP[low ? "low" : "high"]) continue;
    q.setFromAxisAngle(up, g.yaw);
    p.set(g.x, g.y ?? GROUND, g.z);
    s.setScalar(g.scale * SCALE[g.kind]);
    m.compose(p, q, s);
    for (const mesh of meshes.get(key) ?? []) mesh.setMatrixAt(n, m);
    counts.set(key, n + 1);
  }
  for (const [key, parts] of meshes)
    for (const mesh of parts) {
      mesh.count = counts.get(key) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
}

const WATER = new THREE.Color("#3f94bd");

export function CityPark(): JSX.Element {
  const low = useQuality() === "low";
  const variants = useMemo(() => variantsFor(low), [low]);
  const gltfs = useGLTF(variants.map((v) => v.url));
  const meshes = useMemo(() => {
    const byKey = new Map<string, THREE.InstancedMesh[]>();
    variants.forEach((v, i) => {
      const gltf = gltfs[i];
      if (gltf) byKey.set(v.key, partsOf(gltf.scene, null, GROWTH_CAP.high));
    });
    return byKey;
  }, [gltfs, variants]);
  const { at, overview } = cityFurniture.use();
  useEffect(() => {
    place(meshes, GROWTH, at, low, overview);
  }, [meshes, at, low, overview]);
  const { neon } = useDaylight();
  const all = useMemo(() => [...meshes.values()].flat(), [meshes]);
  useEffect(() => () => disposeInstanced(all, true), [all]);
  useEffect(() => dimMeshes(all, 1 - 0.55 * neon), [all, neon]);
  const water = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: WATER,
        roughness: 0.12,
        metalness: 0.1,
        transparent: true,
        opacity: 0.9,
      }),
    [],
  );
  useEffect(() => {
    water.color.copy(WATER).multiplyScalar(1 - 0.6 * neon);
  }, [water, neon]);
  useEffect(() => () => water.dispose(), [water]);
  return (
    <>
      {all.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <FountainWater />
      <mesh
        position={[POND.x, GROUND + 0.01, POND.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={water}
      >
        <circleGeometry args={[POND.r, 28]} />
      </mesh>
    </>
  );
}

useGLTF.preload(variantsFor(true).map((v) => v.url));

// ---- the fountain's water and spray -------------------------------------
// The model (public/models/park/fountain.glb) is bare stone: its lower pool
// rim stands 0.38 m high and r 3 m, its upper bowl 1.0 m high and r 2.7 m,
// and the spout tops out at 2.3 m. Water discs fill both, and a few dozen
// droplets arc from the spout into the bowl.
const DROPS = 48;
const FLIGHT = 0.95;
const SPOUT_Y = 2.3;
const FOUNTAIN_WATER = new THREE.Color("#7cc4e6");

/** The fountain's water and spray; dims at night, rests when motion is reduced. */
export function FountainWater(): JSX.Element {
  const { neon } = useDaylight();
  const reduced = useReducedMotion();
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: FOUNTAIN_WATER,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.85,
      }),
    [],
  );
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3),
    );
    return g;
  }, []);
  const spray = useMemo(() => {
    // a soft round dot, so the droplets are not squares
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d");
    if (g) {
      const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 32);
    }
    return new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(c),
      alphaTest: 0.02,
      color: "#e6f7ff",
      size: 0.28,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
  }, []);
  useEffect(() => {
    material.color.copy(FOUNTAIN_WATER).multiplyScalar(1 - 0.6 * neon);
    spray.color.set("#e6f7ff").multiplyScalar(1 - 0.5 * neon);
  }, [material, spray, neon]);
  useFrame(({ clock }) => {
    const t = reduced ? 0 : clock.elapsedTime;
    const pos = geometry.getAttribute("position");
    for (let i = 0; i < DROPS; i++) {
      const phase = (i * 0.6180339) % 1;
      const age = (t * 0.8 + phase) % 1;
      const u = age * FLIGHT;
      const a = i * 2.399963;
      const out = 0.9 + ((i * 7) % 5) * 0.25;
      pos.setXYZ(
        i,
        Math.cos(a) * out * u,
        SPOUT_Y + 3.1 * u - 4.9 * u * u,
        Math.sin(a) * out * u,
      );
    }
    pos.needsUpdate = true;
  });
  return (
    <group position={[PARK_FOUNTAIN.x, GROUND, PARK_FOUNTAIN.z]}>
      <mesh
        position={[0, 0.41, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={material}
      >
        <circleGeometry args={[2.95, 28]} />
      </mesh>
      <mesh
        position={[0, 1.02, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={material}
      >
        <circleGeometry args={[2.35, 24]} />
      </mesh>
      <points geometry={geometry} material={spray} frustumCulled={false} />
    </group>
  );
}
