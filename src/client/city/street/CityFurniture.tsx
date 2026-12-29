// The city's street furniture: lamp posts, hydrants, bins, benches, mailboxes,
// newspaper boxes, parking meters, bike racks, bus shelters and signs, drawn as
// instanced meshes at the spots the city plan gives (FurnitureSpot in
// src/game/city/street/furniture.ts). Models come from art/street/build_street.py
// (Quaternius Street Pack and Poly Haven, CC0, plus a few originals), one GLB
// per kind in public/models/street/, one instanced mesh per model part. Each
// kind is drawn out to its own range (FURNITURE_RANGE), shorter on the low
// tier, so the pieces cost almost nothing there. CityScene hands over the
// spots on every plan reload (`cityFurniture`). A kind's model is fetched when
// the plan first has a spot of that kind in range (the beach's umbrellas and
// the park's fountain stay unfetched until the player is near), each in its
// own Suspense, so a late model never hides the ones already drawn. Also
// exports helpers other layers reuse: `partsOf`, `dimMeshes`, `glowVending`.

import { InstancedMesh2 } from "@three.ez/instanced-mesh";
import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
} from "react";
import * as THREE from "three";
import {
  MODEL_DIR,
  PAD_RADIUS,
  furnitureDetail,
  type FurnitureDetail,
  type FurnitureKind,
  type FurnitureSpot,
} from "../../../game/city/street/furniture.ts";
import { machineColor } from "../../../game/economy/vending.ts";
import { paintVending } from "../../vending/vendingLook.ts";
import { createStore } from "../../rooms/shared/store.ts";
import { useGraphics, useDetail } from "../../world/quality.ts";
import { FURNITURE_LOD_SCALE } from "../../../game/city/lod.ts";
import {
  inWalkInSightline,
  type WalkIn,
} from "../../../game/city/buildings/walkIns.ts";
import { PAD_LIFT, contactPads } from "../contactPads.ts";
import { useCityPower, useDaylight } from "../weather/daylight.ts";
import { useIndoorWalkIn } from "../here.ts";
import { boxMapped, surface } from "../worldTexture.ts";
import { bakedGeometry } from "../../world/bakedGeometry.ts";
import { disposeInstanced } from "../dispose.ts";
import { isMesh } from "../../world/guards.ts";

/** Folder of the furniture GLBs unless `MODEL_DIR` names another for the kind. */
const MODELS = "/models/street";
/** The most pieces of one kind in view at once. */
const CAPACITY = 256;
/** `?debug=1` also reports how many of each kind are drawn (data-furniture-kinds). */
const DEBUG = new URLSearchParams(location.search).get("debug") === "1";

/** The GLB for a kind: the `-lo` twin at far detail. */
const url = (kind: FurnitureKind, detail: FurnitureDetail) => {
  const dir = MODEL_DIR[kind];
  return `${dir ? `/models/${dir}` : MODELS}/${kind}${detail === "far" ? "-lo" : ""}.glb`;
};

/** The furniture in view and where the plan was cut; set by CityScene. */
export const cityFurniture = createStore<{
  spots: readonly FurnitureSpot[];
  at: readonly [number, number];
  /** The camera is pulled out to the overview: small props near the player are not drawn. */
  overview: boolean;
}>({ spots: [], at: [0, 0], overview: false });

/**
 * Walks a model and builds one `make(geometry, material)` part per mesh, with
 * its node transform baked into the geometry and an own material copy (so the
 * night dimming never touches shared ones). `retexture` may supply a tiling
 * replacement by material name; `tint` multiplies the base color. Glass
 * (transmission without a mask) becomes plain alpha blending.
 */
function collectParts<T>(
  scene: THREE.Object3D,
  tint: THREE.Color | null,
  retexture:
    ((name: string) => THREE.MeshStandardMaterial | undefined) | undefined,
  make: (geometry: THREE.BufferGeometry, material: THREE.Material) => T,
): T[] {
  scene.updateMatrixWorld(true);
  const parts: T[] = [];
  scene.traverse((o) => {
    if (!isMesh(o)) return;
    const geometry = bakedGeometry(o);
    const found = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!found) return;
    // own copy, so the daylight dimming below never touches a shared material
    const material = retexture?.(found.name) ?? found.clone();
    // transmission makes three.js render the entire opaque scene a second time
    // into a buffer: fake glass with plain alpha blending instead when there
    // is no spatial transmissionMap mask to lose
    if (
      material instanceof THREE.MeshPhysicalMaterial &&
      material.transmission > 0 &&
      !material.transmissionMap
    ) {
      material.opacity = Math.min(
        material.opacity,
        Math.max(0.15, 1 - material.transmission * 0.7),
      );
      material.transmission = 0;
      material.transparent = true;
      material.depthWrite = false;
    }
    if (material instanceof THREE.MeshStandardMaterial) {
      if (tint) material.color.multiply(tint);
      material.userData.base = material.color.clone();
    }
    parts.push(make(geometry, material));
  });
  return parts;
}

/** A model's meshes as `capacity`-instance meshes (start empty), each with its node transform baked into the geometry. */
export function partsOf(
  scene: THREE.Object3D,
  tint: THREE.Color | null,
  capacity: number = CAPACITY,
  /** Swaps a part's material for a tiling one, by the part's material name. */
  retexture?: (name: string) => THREE.MeshStandardMaterial | undefined,
): THREE.InstancedMesh[] {
  return collectParts(scene, tint, retexture, (geometry, material) => {
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    return mesh;
  });
}

// scratch objects for `place` (plan reload, not per frame)
const padMatrix = new THREE.Matrix4();
const padAt = new THREE.Vector3();
/** The sidewalk's surface height (plan.ts), where furniture without its own ground stands. */
const SIDEWALK_TOP = 0.14;
// (the pad uses it when a spot has no ground height, but the instance itself is
// placed at y = f.y ?? 0 in `place`)
const q = new THREE.Quaternion();
const s = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

/**
 * The benches' two parts ("slats" and "ends", split in art/street/build_street.py)
 * wear the city's tiling surfaces: park-green painted boards on dark iron, and
 * bleached weathered planks on the deck. Each call builds its own materials
 * (own onBeforeCompile and daylight color) over the shared photo maps.
 */
const BENCH_SURFACES: Partial<
  Record<FurnitureKind, Record<string, Parameters<typeof surface>>>
> = {
  bench: {
    slats: ["wood_floor_deck", { scale: 1.2, color: "#9af5b8" }],
    ends: ["rusty_metal", { scale: 1.5, color: "#8a9490", metalness: 0.5 }],
  },
  boardbench: {
    slats: ["wood_floor_deck", { scale: 1.2, color: "#f4f0e6" }],
    ends: ["wood_floor_deck", { scale: 1.2, color: "#c9c2b4" }],
  },
};

/** Per-kind color multiplier over the model's own. */
const TINT: Partial<Record<FurnitureKind, THREE.Color>> = {
  // the fountain's grey stone, warmed to sandstone
  fountain: new THREE.Color(1.1, 0.95, 0.76),
};

/** Scales the (own-copy) materials of `meshes` to `k` of their base color: the night dims them. */
export function dimMeshes(meshes: readonly THREE.Mesh[], k: number) {
  for (const mesh of meshes) {
    const m = mesh.material;
    const base: unknown =
      m instanceof THREE.MeshStandardMaterial && m.userData.base;
    if (m instanceof THREE.MeshStandardMaterial && base instanceof THREE.Color)
      m.color.copy(base).multiplyScalar(k);
  }
}

/** The vending machine's lit front: its stock glows softly at night. */
export function glowVending(meshes: readonly THREE.Mesh[], k: number) {
  for (const mesh of meshes) {
    const m = mesh.material;
    if (
      m instanceof THREE.MeshStandardMaterial &&
      m.name === "Vending_Machine"
    ) {
      // the glTF's emission map is the stock window: it lights up at night
      m.emissiveIntensity = 1.4 * k;
    }
  }
}

/** A vending machine's candy paint, one shared color per brand. */
const PAINT = new Map<string, THREE.Color>();
function paintOf(spot: FurnitureSpot): THREE.Color {
  const hex = machineColor(spot);
  let color = PAINT.get(hex);
  if (!color) PAINT.set(hex, (color = new THREE.Color(hex)));
  return color;
}

/** "kind:detail", the key of one drawn model variant. */
type MeshKey = `${FurnitureKind}:${FurnitureDetail}`;
const meshKey = (kind: FurnitureKind, detail: FurnitureDetail): MeshKey =>
  `${kind}:${detail}`;
/** A loaded variant: its instanced parts, reported up by `FurnitureModel`. */
type MeshEntry = {
  kind: FurnitureKind;
  detail: FurnitureDetail;
  parts: InstancedMesh2[];
};
type Meshes = ReadonlyMap<MeshKey, MeshEntry>;
const NO_MESHES: Meshes = new Map();

/** Beach gear is put away outside summer. */
const inSeason = (kind: FurnitureKind, summer: boolean): boolean =>
  summer ||
  !(kind === "umbrella-red" || kind === "umbrella-blue" || kind === "towel");

/**
 * Rewrites every instanced part (and the contact pads) for the spots in view:
 * seasonal gear, indoor sightline and detail range decide which spots draw and
 * with which variant; at most `CAPACITY` per variant. Returns the number drawn
 * per kind (reported on the canvas with `?debug=1`).
 */
function place(
  meshes: Meshes,
  pads: THREE.InstancedMesh,
  spots: readonly FurnitureSpot[],
  at: readonly [number, number],
  low: boolean,
  summer: boolean,
  overview: boolean,
  lodScale: number,
  indoor: WalkIn | null,
) {
  const byKey = new Map<MeshKey, FurnitureSpot[]>();
  const drawn: Partial<Record<FurnitureKind, number>> = {};
  pads.count = 0;
  for (const f of spots) {
    if (!inSeason(f.kind, summer) || (low && f.detail)) continue;
    if (indoor && !inWalkInSightline(indoor, f.x, f.z)) continue;
    const detail = furnitureDetail(
      f.kind,
      Math.hypot(f.x - at[0], f.z - at[1]),
      low,
      overview,
      lodScale,
    );
    if (!detail) continue;
    const key = meshKey(f.kind, detail);
    const list = byKey.get(key) ?? [];
    if (list.length < CAPACITY) {
      list.push(f);
      byKey.set(key, list);
    }
    const pad = PAD_RADIUS[f.kind];
    if (pad !== undefined && pads.count < CAPACITY) {
      q.setFromAxisAngle(up, f.yaw);
      pads.setMatrixAt(
        pads.count++,
        padMatrix.compose(
          padAt.set(f.x, (f.y ?? SIDEWALK_TOP) + PAD_LIFT, f.z),
          q,
          s.setScalar(2 * pad * f.scale),
        ),
      );
    }
  }
  pads.instanceMatrix.needsUpdate = true;
  for (const [key, { kind, parts }] of meshes) {
    const list = byKey.get(key) ?? [];
    const n = list.length;
    if (n > 0) drawn[kind] = (drawn[kind] ?? 0) + n;
    for (const mesh of parts) {
      mesh.clearInstances();
      if (n > 0) {
        mesh.addInstances(n, (obj, i) => {
          const f = list[i];
          if (!f) return;
          obj.position.set(f.x, f.y ?? 0, f.z);
          obj.quaternion.setFromAxisAngle(up, f.yaw);
          obj.scale.setScalar(f.scale);
          if (f.kind === "vending") obj.color = paintOf(f);
        });
        mesh.computeBVH();
      }
    }
  }
  // how many of each kind are placed, for browser tests
  return drawn;
}

/** One kind's instanced parts, with its look applied (bench boards, cut-out fence, candy paint). */
function buildKind(
  kind: FurnitureKind,
  scene: THREE.Object3D,
): InstancedMesh2[] {
  const bench = BENCH_SURFACES[kind];
  const parts = collectParts(
    scene,
    TINT[kind] ?? null,
    bench &&
      ((name) => {
        const spec = bench[name];
        return spec && boxMapped(surface(...spec).clone(), spec[1]?.scale ?? 1);
      }),
    (geometry, material) => {
      const mesh = new InstancedMesh2(geometry, material, {
        capacity: CAPACITY,
      });
      mesh.count = 0;
      mesh.frustumCulled = false;
      return mesh;
    },
  );
  // Fences, hedges and ivy use cutout textures, avoiding transparent sorting.
  const isIvy = kind === "ivy" || kind === "ivy-2" || kind === "ivy-3";
  if (kind === "fence-chain" || kind === "hedge" || isIvy)
    for (const mesh of parts)
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.transparent = false;
        mesh.material.alphaTest = 0.5;
        mesh.material.side = THREE.DoubleSide;
        if (isIvy) {
          mesh.material.roughness = 0.95;
          mesh.material.envMapIntensity = 0.3;
        }
      }
  if (kind === "vending")
    for (const mesh of parts)
      if (mesh.material instanceof THREE.MeshStandardMaterial)
        paintVending(mesh.material, null);
  return parts;
}

/**
 * A kind's model at one detail level, drawn from its parts: suspends while its
 * file downloads (in its own boundary) and reports the parts to CityFurniture.
 */
function FurnitureModel({
  kind,
  detail,
  report,
}: {
  kind: FurnitureKind;
  detail: FurnitureDetail;
  report: (key: MeshKey, entry: MeshEntry | null) => void;
}): JSX.Element {
  const gltf = useGLTF(url(kind, detail));
  const parts = useMemo(() => buildKind(kind, gltf.scene), [kind, gltf]);
  useEffect(() => {
    const key = meshKey(kind, detail);
    report(key, { kind, detail, parts });
    return () => {
      report(key, null);
      disposeInstanced(parts, true);
    };
  }, [kind, detail, parts, report]);
  return (
    <>
      {parts.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  );
}

/** Kinds MeshyStreet.tsx draws instead (richer models), so they are filtered out here. */
const MESHY_KINDS = new Set([
  "trafficlight",
  "lifeguard",
  "umbrella-red",
  "umbrella-blue",
  "chaise",
]);

/** Street furniture for the current plan; `summer` brings out the beach gear. */
export function CityFurniture({ summer }: { summer: boolean }): JSX.Element {
  const low = useDetail() === "low";
  const indoor = useIndoorWalkIn(low);
  const { ao, lod } = useGraphics();
  const lodScale = FURNITURE_LOD_SCALE[lod];
  const { spots: allSpots, at, overview } = cityFurniture.use();
  // the Meshy props (MeshyStreet.tsx) replace the kit's traffic lights,
  // lifeguard stands and beach umbrellas with their chairs
  const spots = useMemo(
    () => allSpots.filter((s) => !MESHY_KINDS.has(s.kind)),
    [allSpots],
  );
  // the baked occlusion under each piece, for where the occlusion pass is off
  const pads = useMemo(() => contactPads(CAPACITY), []);
  useEffect(
    () => () => {
      pads.mesh.geometry.dispose();
      pads.mesh.dispose();
      pads.material.map?.dispose();
      pads.material.dispose();
    },
    [pads],
  );
  const [meshes, setMeshes] = useState<Meshes>(NO_MESHES);
  const report = useCallback(
    (key: MeshKey, entry: MeshEntry | null) =>
      setMeshes((prev) => {
        const next = new Map(prev);
        if (entry) next.set(key, entry);
        else next.delete(key);
        return next;
      }),
    [],
  );
  // the kind/detail pairs the plan has spots for now, and every pair it has
  // had since. Nearby small transit fixtures can use their full model on low.
  const wanted = useMemo(() => {
    const map = new Map<
      MeshKey,
      { kind: FurnitureKind; detail: FurnitureDetail }
    >();
    for (const f of spots) {
      if (!inSeason(f.kind, summer) || (low && f.detail)) continue;
      if (indoor && !inWalkInSightline(indoor, f.x, f.z)) continue;
      const detail = furnitureDetail(
        f.kind,
        Math.hypot(f.x - at[0], f.z - at[1]),
        low,
        overview,
        lodScale,
      );
      if (detail) {
        const key = meshKey(f.kind, detail);
        if (!map.has(key)) map.set(key, { kind: f.kind, detail });
      }
    }
    return map;
  }, [spots, at, summer, low, overview, lodScale, indoor]);
  const seen = useRef(
    new Map<MeshKey, { kind: FurnitureKind; detail: FurnitureDetail }>(),
  );
  for (const [key, spec] of wanted) seen.current.set(key, spec);
  // dim with the night like the rest of the city (dimForDay in meshes.ts)
  const { neon } = useDaylight();
  const power = useCityPower();
  useEffect(() => {
    dimMeshes(
      [...meshes.values()].flatMap((e) => e.parts),
      1 - 0.55 * neon,
    );
    glowVending(
      meshes.get(meshKey("vending", "near"))?.parts ?? [],
      neon * power,
    );
  }, [meshes, neon, power]);
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const drawn = place(
      meshes,
      pads.mesh,
      spots,
      at,
      low,
      summer,
      overview,
      lodScale,
      indoor,
    );
    pads.mesh.visible = !ao && pads.mesh.count > 0;
    // read by the screenshot script and tests: the models are in and placed
    if (DEBUG) canvas.dataset.furnitureKinds = JSON.stringify(drawn);
    if (spots.length > 0 && [...wanted.keys()].every((key) => meshes.has(key)))
      canvas.dataset.furniture = "ready";
  }, [
    meshes,
    pads,
    ao,
    wanted,
    spots,
    at,
    low,
    summer,
    overview,
    lodScale,
    indoor,
    canvas,
  ]);
  return (
    <>
      <primitive object={pads.mesh} />
      {[...seen.current].map(([key, { kind, detail }]) => (
        <Suspense key={key} fallback={null}>
          <FurnitureModel kind={kind} detail={detail} report={report} />
        </Suspense>
      ))}
    </>
  );
}
