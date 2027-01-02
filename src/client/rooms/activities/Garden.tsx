// Suburbia Community Garden: a fenced lot with 8 raised wooden beds,
// crop models with 4 growth stages (tomatoes, strawberries, sunflowers,
// peppers, herbs, and roses and daisies as instanced blooms from stage 3),
// a tool shed, compost bins, water spigot basin, a watering can shown over
// the bed being watered, and neighbor gardener NPCs with handwritten lines.
// Rules and layout are `src/game/venues/outdoors/garden.ts`; the player's
// plots come from `./garden/gardenSession.ts`, which also ticks this scene
// so growth stages advance. Frame: the lot is `BOUNDS`, x east, z south; the
// beds are two rows of four (z -3 and z 4).

import { SecretClue } from "./museum/SecretClue.tsx";
import { useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import {
  BOUNDS,
  COMPOST_POS,
  RAISED_BEDS,
  SHED_POS,
  WATER_POS,
  plotGrowth,
  type GardenCropId,
  type GardenPlotState,
} from "../../../game/venues/outdoors/garden.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { useGardenState } from "./garden/gardenSession.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { DaySky } from "../shared/DaySky.tsx";
import { RealTrees } from "../shared/RealTrees.tsx";
import { useWorkClip } from "../shared/game3d/workClip.ts";
import { PortalPads } from "../shared/PortalPads.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { StemCluster, type Placement } from "../shops/florist/BouquetModel.tsx";
import { GardenDressing, BED_OFFSETS } from "./garden/Dressing.tsx";
import { Butterflies } from "../../world/Butterflies.tsx";
import { GARDEN_FLOCKS } from "../../../game/venues/outdoors/butterflies.ts";

/** Lot bounds in meters, and the floor's width (x) and depth (z). */
const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;

/** Clara the gardener's look. */
const CLARA_LOOK: Look = {
  skin: "#c48d68",
  hairStyle: "top-knot",
  hairColor: "#1b1014",
  lips: "lips-hot-pink-glam",
  brows: "brows-y2k-thin",
  outfit: "overalls",
  outfitColor: "#3fe0d0",
  shadow: "#d23cff",
};

/** Mateo the gardener's look. */
const MATEO_LOOK: Look = {
  skin: "#94603f",
  hairStyle: "textured",
  hairColor: "#1b1014",
  lips: "lips-hot-pink-glam",
  brows: "brows-y2k-thin",
  outfit: "jeans",
  outfitColor: "#ff2f9a",
  shadow: "#d23cff",
};

/** One static GLB model at `path`, cloned per use (geometry and materials
 * stay shared with the cached drei scene) and set to cast and receive
 * shadows. `scale` is uniform (number) or per axis. Suspends while loading. */
function ModelInstance({
  path,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = [1, 1, 1],
}: {
  path: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number] | number;
}) {
  const gltf = useGLTF(path);
  const cloned = useMemo(() => {
    const root = gltf.scene.clone(true);
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return root;
  }, [gltf]);

  const s: [number, number, number] =
    typeof scale === "number" ? [scale, scale, scale] : scale;

  return (
    <primitive
      object={cloned}
      position={position}
      rotation={rotation}
      scale={s}
    />
  );
}

/** Crop 3D model for each growth stage (1..4), with a droop (the whole model
 * tilted) when it has gone dry too long. Nothing for an empty bed or stage 0.
 * Roses and daisies use the herb models here for stages 1 and 2; their
 * blooms come from `RaisedBedGroup` from stage 3. Per-crop scales match the
 * models' native sizes. */
function CropModel({
  crop,
  stage,
  wilted,
  position,
}: {
  crop: GardenCropId | null;
  stage: number;
  wilted: boolean;
  position: [number, number, number];
}) {
  if (!crop || stage <= 0) return null;
  const stageNum = Math.min(4, Math.max(1, stage));
  const flower = crop === "rose" || crop === "daisy";
  const modelPath = `/models/garden/${flower ? "herb" : crop}-${stageNum}.glb`;

  const scale =
    crop === "sunflower"
      ? 0.95
      : crop === "tomato"
        ? 0.88
        : crop === "pepper"
          ? 0.82
          : crop === "strawberry"
            ? 0.76
            : 0.84;

  const rot: [number, number, number] = wilted ? [0.35, 0.25, 0.15] : [0, 0, 0];

  return (
    <group position={position} rotation={rot}>
      <ModelInstance path={modelPath} scale={scale} />
    </group>
  );
}

/** Raised wooden beds and soil bedding (one instanced mesh each, sized
 * 3.2 x 2.2 m like `RAISED_BEDS`' `size`) with planted crop instances: each
 * bed holds `BED_OFFSETS` plants. `plots` is the saved bed state, indexed
 * like `RAISED_BEDS`; growth is read from the wall clock on each render. */
function RaisedBedGroup({ plots }: { plots: GardenPlotState[] }) {
  const now = Date.now();
  // placements for the instanced rose and daisy blooms (stage 3 and up)
  const blooms: Record<"rose" | "daisy", Placement[]> = { rose: [], daisy: [] };
  for (const [i, bed] of RAISED_BEDS.entries()) {
    const plot = plots[i];
    if (!plot || (plot.crop !== "rose" && plot.crop !== "daisy")) continue;
    const growth = plotGrowth(plot, now);
    if (growth.stage < 3) continue;
    for (const [dx, dz] of BED_OFFSETS)
      blooms[plot.crop].push({
        x: bed.position[0] + dx,
        y: 0.4,
        z: bed.position[1] + dz,
        pose: {
          tiltX: growth.wilted ? 0.35 : 0,
          tiltZ: growth.wilted ? 0.15 : 0,
          lift: 0,
        },
        spin: 0,
        scale: growth.stage === 3 ? 0.65 : 1,
      });
  }

  const bedMesh = useMemo(() => {
    const boxGeo = new THREE.BoxGeometry(3.2, 0.38, 2.2);
    const woodMat = new THREE.MeshStandardMaterial({
      color: "#8a5a36",
      roughness: 0.85,
    });
    const inst = new THREE.InstancedMesh(boxGeo, woodMat, RAISED_BEDS.length);
    const m = new THREE.Matrix4();
    RAISED_BEDS.forEach((b, i) => {
      m.makeTranslation(b.position[0], 0.19, b.position[1]);
      inst.setMatrixAt(i, m);
    });
    inst.castShadow = true;
    inst.receiveShadow = true;
    return inst;
  }, []);

  const soilMesh = useMemo(() => {
    const soilGeo = new THREE.BoxGeometry(3.0, 0.4, 2.0);
    const soilMat = new THREE.MeshStandardMaterial({
      color: "#3a2516",
      roughness: 0.95,
    });
    const inst = new THREE.InstancedMesh(soilGeo, soilMat, RAISED_BEDS.length);
    const m = new THREE.Matrix4();
    RAISED_BEDS.forEach((b, i) => {
      m.makeTranslation(b.position[0], 0.2, b.position[1]);
      inst.setMatrixAt(i, m);
    });
    inst.receiveShadow = true;
    return inst;
  }, []);

  useEffect(() => {
    return () => {
      bedMesh.geometry.dispose();
      if (!Array.isArray(bedMesh.material)) bedMesh.material.dispose();
      bedMesh.dispose();
      soilMesh.geometry.dispose();
      if (!Array.isArray(soilMesh.material)) soilMesh.material.dispose();
      soilMesh.dispose();
    };
  }, [bedMesh, soilMesh]);

  return (
    <group>
      <primitive object={bedMesh} />
      <primitive object={soilMesh} />
      {blooms.rose.length > 0 && (
        <StemCluster stem="rose" placements={blooms.rose} />
      )}
      {blooms.daisy.length > 0 && (
        <StemCluster stem="daisy" placements={blooms.daisy} />
      )}
      {RAISED_BEDS.map((bedDef, i) => {
        const plot = plots[i];
        if (!plot || !plot.crop) return null;
        const growth = plotGrowth(plot, now);
        if (
          (plot.crop === "rose" || plot.crop === "daisy") &&
          growth.stage >= 3
        )
          return null;
        const [px, pz] = bedDef.position;

        return (
          <group key={i}>
            {BED_OFFSETS.map(([dx, dz], idx) => (
              <CropModel
                key={idx}
                crop={plot.crop}
                stage={growth.stage}
                wilted={growth.wilted}
                position={[px + dx, 0.4, pz + dz]}
              />
            ))}
          </group>
        );
      })}
    </group>
  );
}

/** The watering can tipped over the bed being watered, with a few falling
 * droplets (a static pose, shown while `plotIndex` is set). */
function WateringAction({ plotIndex }: { plotIndex: number | null }) {
  if (plotIndex === null || plotIndex < 0 || plotIndex >= RAISED_BEDS.length) {
    return null;
  }
  const [px, pz] = RAISED_BEDS[plotIndex].position;

  return (
    <group position={[px, 1.1, pz]}>
      {/* Watering can tilted forward */}
      <ModelInstance
        path="/models/garden/watering-can.glb"
        rotation={[0.65, 0.2, 0.35]}
        scale={2}
      />
      {/* Falling water droplets */}
      {[-0.2, 0, 0.2].map((ox, k) => (
        <mesh key={k} position={[ox, -0.35 - k * 0.15, -0.1]}>
          <cylinderGeometry args={[0.015, 0.025, 0.22, 6]} />
          <meshBasicMaterial
            color="#a2d2ff"
            transparent={true}
            opacity={0.75}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Water spigot stand and wooden basin. */
function WaterStation() {
  return (
    <group position={[WATER_POS[0], 0, WATER_POS[1]]}>
      {/* Wood post */}
      <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.2, 1.4, 0.2]} />
        <meshStandardMaterial color="#6f4e37" roughness={0.9} />
      </mesh>
      {/* Brass tap */}
      <mesh position={[0, 1.1, 0.16]}>
        <cylinderGeometry args={[0.04, 0.04, 0.2, 8]} />
        <meshStandardMaterial color="#ffd166" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* Stone basin */}
      <mesh position={[0, 0.15, 0.4]} receiveShadow>
        <boxGeometry args={[0.9, 0.3, 0.7]} />
        <meshStandardMaterial color="#6c757d" roughness={0.8} />
      </mesh>
      {/* Static resting watering can */}
      <ModelInstance
        path="/models/garden/watering-can.glb"
        position={[0.65, 0, 0.2]}
        rotation={[0, -0.4, 0]}
        scale={1.6}
      />
    </group>
  );
}

/** Perimeter trees round the community garden lot: the city's photoreal
 * trees, as [x, z, scale] triples turned into the placement objects
 * `RealTrees` takes. */
const TREES = [
  [-21, -12, 0.9],
  [-21, 0, 0.8],
  [-21, 12, 0.95],
  [21, -12, 0.85],
  [21, 0, 0.8],
  [21, 12, 0.9],
  [-10, -17, 0.85],
  [10, -17, 0.9],
].map(([x, z, scale]) => ({ x: x ?? 0, z: z ?? 0, scale: scale ?? 1 }));

/**
 * The Suburbia Community Garden scene: 8 raised beds, crop growth stages,
 * tool shed, compost bins, watering can animation, and neighbor gardeners.
 * `onPick` is the floor-click handler.
 */
export function Garden({ onPick }: { onPick: PickHandler }): JSX.Element {
  const { garden, wateringPlot } = useGardenState();

  // planting, watering and harvesting play the farm clips on her doll
  useWorkClip("garden-work");

  return (
    <>
      <SecretClue venue="garden" onPick={onPick} />
      <color attach="background" args={["#cde3f7"]} />
      <fog attach="fog" args={["#cde3f7", 32, 100]} />
      {/* a real partly cloudy sky on the high tier, the gradient dome on the low */}
      <DaySky horizon="#cde3f7" />
      <hemisphereLight args={["#fffbe6", "#3d6b1f", 0.7]} />
      <directionalLight
        position={[14, 22, 12]}
        intensity={1.75}
        color="#fff6d6"
      />

      {/* Main garden lawn floor */}
      <Floor
        width={W}
        depth={D}
        center={[0, 0]}
        color="#d4e8b0"
        texture={{ id: "lawn_grass", scale: 0.4 }}
        roughness={0.95}
        low={{ metalness: 0, roughness: 0.9 }}
        mirror={0}
        onPick={onPick}
      />

      {/* Exit portal back to Suburbia street */}
      <PortalPads room={ROOMS.garden} color="#52b788" />

      {/* Paths, picket fence and rose arch, neighbors' beds, borders, greenhouse, bench */}
      <Suspense fallback={null}>
        <GardenDressing plots={garden.plots} />
        <Butterflies flocks={GARDEN_FLOCKS} seed={2} />
      </Suspense>

      {/* 8 Raised vegetable and flower beds */}
      <Suspense fallback={null}>
        <RaisedBedGroup plots={garden.plots} />
      </Suspense>

      {/* Active watering can animation over plot */}
      <Suspense fallback={null}>
        <WateringAction plotIndex={wateringPlot} />
      </Suspense>

      {/* Tool shed */}
      <Suspense fallback={null}>
        <ModelInstance
          path="/models/garden/shed.glb"
          position={[SHED_POS[0], 0, SHED_POS[1]]}
          rotation={[0, Math.PI / 2, 0]}
          scale={2.3}
        />
      </Suspense>

      {/* Compost bins */}
      <Suspense fallback={null}>
        <ModelInstance
          path="/models/garden/compost-bin.glb"
          position={[COMPOST_POS[0] - 1.4, 0, COMPOST_POS[1]]}
          scale={6.5}
        />
        <ModelInstance
          path="/models/garden/compost-bin.glb"
          position={[COMPOST_POS[0] + 1.4, 0, COMPOST_POS[1]]}
          scale={6.5}
        />
      </Suspense>

      {/* Water spigot and trough */}
      <Suspense fallback={null}>
        <WaterStation />
      </Suspense>

      {/* Surrounding nature trees */}
      <Suspense fallback={null}>
        <RealTrees trees={TREES} />
      </Suspense>

      {/* Neighbor gardener NPCs with handwritten lines */}
      <TalkingNpc
        name="Clara"
        role="gardener"
        look={CLARA_LOOK}
        mood="pose"
        at={[-8.5, 0, -8]}
        rot={Math.PI / 4}
        seed={17}
        greet={true}
        context={{ venue: "garden" }}
      />
      <TalkingNpc
        name="Mateo"
        role="gardener"
        look={MATEO_LOOK}
        mood="idle"
        at={[8.5, 0, -8]}
        rot={-Math.PI / 4}
        seed={29}
        context={{ venue: "garden" }}
      />
    </>
  );
}
