// The city's undergrowth (`ALL_GROWTH` in src/game/city/growth.ts: the park,
// front lawns, tree pits, dune grass and the street's greenery) and the park
// (src/game/city/park/park.ts): tufts of grass, ferns, hedge bushes, flower beds, the pond's
// boulders and reeds, drawn as instanced meshes from the Stylized Nature
// MegaKit's far-twin models (public/models/nature/*-lo.glb), only those near
// the player, plus the fountain's water and spray. The pond, the worn ground
// and the fountain's stone are ParkGround.tsx; the rest of the park's furniture
// (bandstand, boat, ducks, benches, bins, blankets) goes through CityFurniture
// like the street's. The placement pass runs when the plan or detail changes,
// and the fountain's frame callback allocates nothing.

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import {
  BASIN_RIM,
  GROUND,
  PARK_FOUNTAIN,
  GROWTH_CAP,
  GROWTH_MODELS,
  GROWTH_NEAR_MODELS,
  GROWTH_RANGE,
  SHRUB_NEAR,
  type Growth,
  type GrowthKind,
} from "../../../game/city/park/park.ts";
import { ALL_GROWTH } from "../../../game/city/growth.ts";
import { useDetail } from "../../world/quality.ts";
import { cityFurniture, dimMeshes, partsOf } from "../street/CityFurniture.tsx";
import { useDaylight } from "../weather/daylight.ts";
import { useReducedMotion } from "../../motion.ts";
import { disposeInstanced } from "../dispose.ts";
import { ParkGround } from "./ParkGround.tsx";

/** Every growth kind that has a model. */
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

// scratch objects for `place` (run on a plan change, not per frame)
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

/** Every plant in the city; `nearby` picks those in range. */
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

/**
 * Fills each variant's instance matrices from the plants near `at` (the plan's
 * center, not the camera), nearest first, up to `GROWTH_CAP` per variant. High
 * tier shrubs within `SHRUB_NEAR` use their detailed near twin. Pulled out to
 * the `overview` nothing is drawn.
 */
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

/** The undergrowth instances, the pond/plaza ground and the fountain water. */
export function CityPark(): JSX.Element {
  const low = useDetail() === "low";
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
  return (
    <>
      {all.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <ParkGround />
      <FountainWater />
    </>
  );
}

useGLTF.preload(variantsFor(true).map((v) => v.url));

// ---- the fountain's water and spray -------------------------------------
// The stone (basin, pedestal, bowl and spout) is ParkGround.tsx's: the basin
// rim stands BASIN_RIM (0.5 m) high, the bowl's lip 1.58 m and the spout tops
// out at 1.62 m. Water discs sit a hand below both rims, and a few dozen
// droplets arc up from the spout and fall into the bowl and over its lip.
/** Spray droplets. */
const DROPS = 48;
/** Seconds-equivalent of one droplet's arc (scales the ballistic parameter u). */
const FLIGHT = 0.95;
/** Height (m above the ground) droplets leave the spout. */
const SPOUT_Y = 1.62;
/** Fountain water color (before night dimming). */
const FOUNTAIN_WATER = new THREE.Color("#2f6a80");

/** The fountain's water and spray; dims at night, rests when motion is reduced. */
export function FountainWater(): JSX.Element {
  const { neon } = useDaylight();
  const reduced = useReducedMotion();
  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: FOUNTAIN_WATER,
        roughness: 0.1,
        metalness: 0,
        specularIntensity: 0.3,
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
      const out = 0.6 + ((i * 7) % 5) * 0.2;
      pos.setXYZ(
        i,
        Math.cos(a) * out * u,
        SPOUT_Y + 4.2 * u - 4.9 * u * u,
        Math.sin(a) * out * u,
      );
    }
    pos.needsUpdate = true;
  });
  return (
    <group position={[PARK_FOUNTAIN.x, GROUND, PARK_FOUNTAIN.z]}>
      <mesh
        position={[0, BASIN_RIM - 0.1, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={material}
      >
        <circleGeometry args={[3.05, 36]} />
      </mesh>
      <mesh
        position={[0, 1.34, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={material}
      >
        <circleGeometry args={[1.05, 28]} />
      </mesh>
      <points geometry={geometry} material={spray} frustumCulled={false} />
    </group>
  );
}
