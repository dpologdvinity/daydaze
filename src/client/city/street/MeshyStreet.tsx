// Street props generated with Meshy or downloaded from Sketchfab (public/models/
// meshy/street/, see art/meshy/meshy-tasks.json): cobra-head street lights
// along the avenues, mast-arm signals and litter baskets at every crossing,
// newsstands, bus shelters, hot dog carts and sidewalk sheds at a share of
// corners, and wooden water tanks on the roofs buildings/realFacade.ts picks.
// Each model is normalized at load (base at y=0, centered on its footprint,
// scaled to its real height) and drawn as instanced parts. The prop table
// (`STREET_PROPS`, game/city/street/meshyStreet.ts, plus the facade-derived
// ones in meshyFacadeProps.ts) says where each goes and at what range; the low
// tier draws only the `-lo` twins within `LOW_RANGE` (meshyStreet.ts).
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { partsOf } from "./CityFurniture.tsx";
import { disposeInstanced } from "../dispose.ts";
import { useDetail, useGraphics } from "../../world/quality.ts";
import { MESHY_NEAR_FULL } from "../../../game/city/lod.ts";
import type { Player } from "../../world/PlayerController.tsx";
import {
  LOW_RANGE,
  MARKET_TABLE_HEIGHT,
  MESHY_TWINS,
  STREET_PROPS,
} from "../../../game/city/street/meshyStreet.ts";
import type { Prop, Spot } from "../../../game/city/street/meshyStreet.ts";
import { inWalkInSightline } from "../../../game/city/buildings/walkIns.ts";
import { useIndoorWalkIn } from "../here.ts";
import { facadeStreetProps } from "./meshyFacadeProps.ts";
import { facadeProps } from "../buildings/RealBuildings.tsx";
import { AssetSlot } from "../../rooms/shared/AssetBoundary.tsx";
import { Footings } from "../../rooms/shared/Footings.tsx";

/** Where the GLBs live unless a prop names its own `dir`. */
const DIR = "/models/meshy/street";

/** The most instances a ranged prop draws at once. */
const RANGE_CAPACITY = 3000;
/** Instances for the facade-hung props (window units, fire escapes), which grow as chunks build. */
const LIVE_CAPACITY = 8000;

/** Every prop: the layout's, then the ones whose spots come from facade recipes. */
const PROPS: readonly Prop[] = [...STREET_PROPS, ...facadeStreetProps()];

/** The picked spots (ranged props), split by which model draws them. */
const NO_SPOTS: readonly Spot[] = [];
type Picked = { full: readonly Spot[]; twin: readonly Spot[] };
const NOTHING: Picked = { full: NO_SPOTS, twin: NO_SPOTS };

/** Keep the food supported while the authored table loads or if it fails. */
function MarketTableFallback({ spots }: { spots: readonly Spot[] }) {
  return (
    <group name="market-table-fallback">
      {spots.map((spot) => (
        <group
          key={`${spot.x},${spot.z}`}
          position={[spot.x, spot.y + 0.14, spot.z]}
          rotation-y={spot.yaw}
        >
          <mesh position-y={MARKET_TABLE_HEIGHT - 0.0275}>
            <boxGeometry args={[1.65, 0.055, 0.92]} />
            <meshStandardMaterial color="#98724e" roughness={0.82} />
          </mesh>
          {[-0.71, 0.71].flatMap((x) =>
            [-0.36, 0.36].map((z) => (
              <mesh key={`${x},${z}`} position={[x, 0.4, z]}>
                <boxGeometry args={[0.05, 0.8, 0.05]} />
                <meshStandardMaterial color="#626a6d" roughness={0.62} />
              </mesh>
            )),
          )}
        </group>
      ))}
    </group>
  );
}

/**
 * One prop's spots, split between its full model and its `-lo` twin. The low
 * tier draws only twins (and only within LOW_RANGE); the high tier draws the
 * full model within MESHY_NEAR_FULL meters and the twin beyond, out to the prop's
 * own range. A prop without a twin keeps its model at every distance.
 */
function PropDraw({ prop, player }: { prop: Prop; player: Player }) {
  const live = facadeProps.use();
  const source: readonly Spot[] = prop.live ? live[prop.live] : prop.spots;
  const detail = useDetail();
  const indoor = useIndoorWalkIn(detail === "low");
  const { lod } = useGraphics();
  const low = detail === "low";
  const twinned = MESHY_TWINS.has(prop.file);
  const nearFull = MESHY_NEAR_FULL[lod][detail];
  const useFullOnLow = low && nearFull > 0;
  const range = low ? Math.min(prop.range ?? LOW_RANGE, LOW_RANGE) : prop.range;
  // the distance past which a spot changes what it draws or drops out
  const reach = Math.min(
    range ?? Infinity,
    twinned && (!low || useFullOnLow) ? nearFull : Infinity,
  );
  // a ranged prop keeps the spots around the player, picked again once the
  // player has walked a quarter of the reach (the filter allocates only then); on
  // the low tier every prop is ranged, the live ones included
  const [picked, setPicked] = useState<Picked>(NOTHING);
  const pickedAt = useRef(new THREE.Vector3(Infinity, 0, Infinity));
  // new spots (a chunk's windows just built) or another tier/mode pick again
  // on the next frame, so switching settings keeps no stale selection
  useEffect(() => {
    pickedAt.current.set(Infinity, 0, Infinity);
  }, [source, low, lod, reach, nearFull, range, useFullOnLow, indoor]);
  useFrame(() => {
    if (reach === Infinity) return;
    const p = player.pos;
    if (p.distanceTo(pickedAt.current) < reach / 4) return;
    pickedAt.current.copy(p);
    // on the low tier (performance/balanced) the player may walk reach / 4 before the
    // next pick, so pick that much short of the range (budget.ts). In visuals
    // mode use the full range so the 24-30 m ring draws -lo twins instead of
    // clipping out where range - reach / 4 equals nearFull.
    const out2 =
      ((range ?? Infinity) - (low && !useFullOnLow ? reach / 4 : 0)) ** 2;
    const near2 = nearFull ** 2;
    const full: Spot[] = [];
    const twin: Spot[] = [];
    for (const s of source) {
      if (indoor && !inWalkInSightline(indoor, s.x, s.z)) continue;
      const d2 = (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
      if (d2 >= out2) continue;
      (twinned && ((low && !useFullOnLow) || d2 >= near2) ? twin : full).push(
        s,
      );
    }
    setPicked({ full, twin });
  });
  const { full, twin }: Picked =
    reach === Infinity ? { full: source, twin: NO_SPOTS } : picked;
  const capacity = prop.live
    ? LIVE_CAPACITY
    : reach !== Infinity
      ? Math.min(RANGE_CAPACITY, Math.max(1, source.length))
      : Math.max(1, source.length);
  const draw = (file: string, spots: readonly Spot[]) => {
    if (prop.stream && spots.length === 0) return null;
    const instances = (
      <Instances prop={prop} file={file} spots={spots} capacity={capacity} />
    );
    if (!prop.stream) return instances;
    let fallback: ReactNode = null;
    if (file === "vendor-market-table") {
      fallback = <MarketTableFallback spots={spots} />;
    } else if (twinned && file === prop.file) {
      fallback = (
        <AssetSlot>
          <Instances
            prop={prop}
            file={`${prop.file}-lo`}
            spots={spots}
            capacity={capacity}
          />
        </AssetSlot>
      );
    }
    return (
      <AssetSlot key={file} fallback={fallback}>
        {instances}
      </AssetSlot>
    );
  };
  return (
    <>
      {!(low && twinned && !useFullOnLow) && draw(prop.file, full)}
      {twinned && draw(`${prop.file}-lo`, twin)}
    </>
  );
}

/**
 * `spots` of one model file, drawn as instanced parts (at most `capacity`).
 * Adds its meshes straight to the scene; the matrices are rewritten whenever
 * `spots` changes. Renders nothing itself.
 */
function Instances({
  prop,
  file,
  spots,
  capacity,
}: {
  prop: Prop;
  file: string;
  spots: readonly Spot[];
  capacity: number;
}) {
  const scene = useThree((s) => s.scene);
  const gltf = useGLTF(`${prop.dir ?? DIR}/${file}.glb`);
  const meshes = useMemo(() => {
    // normalize: real height, base on the ground, centered on its footprint
    // Imported street vendors can retain rotated source nodes. Measure their
    // actual vertices so their close and distance models keep the same scale.
    const box = new THREE.Box3().setFromObject(
      gltf.scene,
      prop.stream === true,
    );
    const size = new THREE.Vector3();
    box.getSize(size);
    const k = prop.height / Math.max(1e-3, size.y);
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const parts = partsOf(gltf.scene, null, capacity);
    const norm = new THREE.Matrix4()
      .makeScale(k, k, k)
      .multiply(new THREE.Matrix4().makeTranslation(-cx, -box.min.y, -cz));
    for (const part of parts) {
      part.userData.norm = norm;
      part.castShadow = true;
      part.receiveShadow = true;
      part.name = `meshy ${file}`;
      const mat: unknown = part.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.envMapIntensity = 0.6;
        if (prop.tint) {
          mat.color.set(prop.tint.color);
          mat.roughness = prop.tint.roughness;
        }
      }
    }
    return parts;
  }, [gltf, prop, file, capacity]);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    const n = Math.min(spots.length, capacity);
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      if (!s) continue;
      m.makeRotationY(s.yaw);
      m.setPosition(
        s.x,
        s.y + 0.14 + (s.flat ? 0.04 : 0) + (prop.lift ?? 0),
        s.z,
      );
      if (s.flat) m.multiply(flat);
      for (const part of meshes) {
        const norm: unknown = part.userData.norm;
        if (norm instanceof THREE.Matrix4)
          part.setMatrixAt(i, m.clone().multiply(norm));
      }
    }
    for (const part of meshes) {
      part.count = n;
      part.instanceMatrix.needsUpdate = true;
    }
  }, [meshes, spots, prop, capacity]);
  useEffect(() => {
    for (const mesh of meshes) scene.add(mesh);
    return () => {
      for (const mesh of meshes) scene.remove(mesh);
      disposeInstanced(meshes, true);
    };
  }, [meshes, scene]);
  return null;
}

/** Every Meshy street prop (high-only ones skipped on the low tier). */
export function MeshyStreet({ player }: { player: Player }) {
  const detail = useDetail();
  return (
    <>
      {PROPS.filter((p) => !p.highOnly || detail === "high").map((p) =>
        p.footings ? (
          <AssetSlot key={p.file} fallback={<Footings polygons={p.footings} />}>
            <PropDraw prop={p} player={player} />
          </AssetSlot>
        ) : (
          <PropDraw key={p.file} prop={p} player={player} />
        ),
      )}
    </>
  );
}

// start fetching every non-streamed model at load (streamed ones load on first use)
for (const p of PROPS) {
  if (p.stream) continue;
  useGLTF.preload(`${p.dir ?? DIR}/${p.file}.glb`);
  if (MESHY_TWINS.has(p.file))
    useGLTF.preload(`${p.dir ?? DIR}/${p.file}-lo.glb`);
}
