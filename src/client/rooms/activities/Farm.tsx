// Sunny Acres Farm: an idyllic rural retreat at the city's edge.
// Six crop plots with growth stages (carrot, tomato, corn, wheat),
// red timber barn, grain silo, tractor, scarecrow, farm market stand,
// pasture pens with wandering animated farm animals (cow, horse, alpaca, donkey),
// and perimeter trees and split-rail fencing.
// Farm rules and layout are `src/game/venues/outdoors/farm.ts`; the player's
// plots and coins come from `./farm/farmSession.ts` (which also ticks this
// scene once a second so growth stages advance). Frame: the farm is
// 48 x 40 m (x -24..24, z -20..20, +z south); the sign and gate are at the
// south edge, the barn and silo in the north-west yard, the pond in the east.

import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
} from "react";
import * as THREE from "three";
import {
  BARN_POS,
  BOUNDS,
  FARM_ANIMALS,
  FARM_POND,
  FARMHAND_POS,
  PASTURE_FENCE_SPOTS,
  PLOTS,
  SILO_POS,
  STAND_POS,
  TRACTOR_POS,
  plotGrowth,
  type CropId,
  type PlotState,
} from "../../../game/venues/outdoors/farm.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../../game/graphics.ts";
import { useModelDistanceTier } from "../../world/quality.ts";
import { WanderingCreature } from "../../creatures/Wanderer.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { useFarmState } from "./farm/farmSession.ts";
import { MatureCrop } from "./farm/MatureCrop.tsx";
import { useWorkClip } from "../shared/game3d/workClip.ts";
import { Scatter } from "./zoo/Scatter.tsx";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { Fishing } from "../shared/Fishing.tsx";
import { HdriLight } from "../shared/HdriLight.tsx";
import { RealTrees } from "../shared/RealTrees.tsx";
import { surface } from "../../city/worldTexture.ts";

/** Farm bounds in meters, and the floor's width (x) and depth (z). */
const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;

/** Tess the farmhand's look. */
const FARMHAND_LOOK: Look = {
  skin: "#c48d68",
  hairStyle: "low-pony",
  hairColor: "#4b2c1d",
  lips: "lips-hot-pink-glam",
  brows: "brows-y2k-thin",
  outfit: "overalls",
  outfitColor: "#4f7d3a",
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

/** Harvest basket model per detail tier (files in `public/models/farm/`). */
const BASKET_MODELS: Record<StaticAssetDetail, string> = {
  low: "/models/farm/harvest-basket.glb",
  medium: "/models/farm/harvest-basket-medium.glb",
  high: "/models/farm/harvest-basket-high.glb",
};

/** One harvest-basket variant; it marks the canvas with
 * `data-harvest-basket-detail` so the model-review captures know which
 * variant actually mounted. */
function HarvestBasketVariant({ detail }: { detail: StaticAssetDetail }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    canvas.dataset.harvestBasketDetail = detail;
    return () => {
      if (canvas.dataset.harvestBasketDetail === detail)
        delete canvas.dataset.harvestBasketDetail;
    };
  }, [canvas, detail]);
  return <ModelInstance path={BASKET_MODELS[detail]} />;
}

/** The harvest basket swaps to a more detailed source as the camera
 * approaches (`staticAssetDetail`, by squared distance). The low model
 * remains visible while a detailed one loads, and a plain bucket shows if the
 * model fails to load. */
function HarvestBasket() {
  const quality = useModelDistanceTier();
  const invalidate = useThree((state) => state.invalidate);
  const group = useRef<THREE.Group>(null);
  const center = useMemo(() => new THREE.Vector3(), []);
  const [detail, setDetail] = useState<StaticAssetDetail>("low");
  const current = useRef<StaticAssetDetail>("low");
  useEffect(() => invalidate(), [detail, quality, invalidate]);
  useFrame(({ camera }) => {
    if (!group.current) return;
    group.current.getWorldPosition(center);
    const next = staticAssetDetail(
      quality,
      camera.position.distanceToSquared(center),
    );
    if (next === current.current) return;
    current.current = next;
    setDetail(next);
  });
  return (
    <group ref={group} position={[12.65, 0, 13.45]} rotation={[0, 0.2, 0]}>
      <AssetBoundary
        fallback={
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.38, 0.28, 0.4, 12]} />
            <meshStandardMaterial color="#ae8958" roughness={0.9} />
          </mesh>
        }
      >
        <Suspense fallback={null}>
          <AssetBoundary
            key={detail}
            fallback={<HarvestBasketVariant detail="low" />}
          >
            <Suspense fallback={<HarvestBasketVariant detail="low" />}>
              <HarvestBasketVariant detail={detail} />
            </Suspense>
          </AssetBoundary>
        </Suspense>
      </AssetBoundary>
    </group>
  );
}

/** The 3D crop growing on a plot based on its growth stage: nothing while
 * empty or unwatered (stage 0), a fixed model for stages 1 to 3 and the
 * `MatureCrop` (harvestable) at stage 4, with the stage model as its
 * fallback. */
function CropModel({
  crop,
  stage,
  plot,
  position,
}: {
  crop: CropId | null;
  stage: number;
  plot: number;
  position: [number, number, number];
}) {
  if (!crop || stage <= 0) return null;
  // stage 1..4 map to glb files
  const stageNum = Math.min(4, Math.max(1, stage));
  const modelPath = `/models/farm/${crop}-${stageNum}.glb`;

  // Scale crops to read clearly on the ground (per-crop, from the models'
  // native sizes)
  const scale =
    crop === "corn"
      ? 1.1
      : crop === "wheat"
        ? 1.0
        : crop === "tomato"
          ? 0.9
          : 0.8;

  const fallback = <ModelInstance path={modelPath} scale={scale} />;
  return stageNum === 4 ? (
    <MatureCrop
      crop={crop}
      plot={plot}
      position={position}
      fallback={fallback}
    />
  ) : (
    <group position={position}>{fallback}</group>
  );
}

/** The six farm soil plots (`PLOTS`) with crop models and soil bedding. `plots`
 * is the saved plot state, indexed like `PLOTS`; growth is read from the
 * wall clock on each render. */
function CropField({ plots }: { plots: PlotState[] }) {
  const now = Date.now();

  return (
    <group>
      {PLOTS.map((plotDef, i) => {
        const plotState = plots[i];
        const growth = plotGrowth(plotState, now);
        const [px, pz] = plotDef.position;

        return (
          <group key={i} position={[px, 0.02, pz]}>
            {/* Dirt row bed */}
            <ModelInstance
              path="/models/farm/dirt-row.glb"
              scale={[3.6, 1, 3.6]}
            />
            {/* Crop foliage */}
            <CropModel
              crop={plotState.crop}
              stage={growth.stage}
              plot={i}
              position={[0, 0, 0]}
            />
          </group>
        );
      })}
    </group>
  );
}

/** Furrow ridges per plot (0.42 m apart, across the plot's z). */
const FURROWS_PER_PLOT = 5;
/** Tilled furrows across every plot: dark ridges in one instanced draw. */
function Furrows() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(
      new THREE.BoxGeometry(3.1, 0.05, 0.13),
      new THREE.MeshStandardMaterial({ color: "#5a3a22", roughness: 1 }),
      PLOTS.length * FURROWS_PER_PLOT,
    );
    const mat = new THREE.Matrix4();
    PLOTS.forEach((plot, i) => {
      for (let k = 0; k < FURROWS_PER_PLOT; k++) {
        const dz = (k - (FURROWS_PER_PLOT - 1) / 2) * 0.42;
        mat.makeTranslation(plot.position[0], 0.07, plot.position[1] + dz);
        m.setMatrixAt(i * FURROWS_PER_PLOT + k, mat);
      }
    });
    m.frustumCulled = false;
    return m;
  }, []);
  // free the furrows' own geometry and material when the room unloads
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      if (!Array.isArray(mesh.material)) mesh.material.dispose();
      mesh.dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}

/** Pasture fences along the animal pen borders, one instanced draw. */
function PastureFences() {
  return <Scatter url="/models/farm/fence.glb" spots={PASTURE_FENCE_SPOTS} />;
}

/** Perimeter trees round the farm fields: the city's photoreal trees, as
 * [x, z, scale] triples turned into the placement objects `RealTrees`
 * takes. */
const TREES: readonly { x: number; z: number; scale: number }[] = [
  [-22, -18, 0.95],
  [-15, -18, 0.85],
  [-8, -18, 1.0],
  [0, -18, 1.1],
  [6, -18, 0.9],
  [22, -18, 1.0],
  [22, -10, 0.85],
  [22, 0, 0.95],
  [22, 10, 0.9],
  [-22, 0, 0.9],
  [-22, 18, 1.0],
  [-14, 18, 0.85],
  [14, 18, 0.9],
  [22, 18, 1.0],
].map(([x, z, scale]) => ({ x: x ?? 0, z: z ?? 0, scale: scale ?? 1 }));

/** Gravel where the farm's trucks and feet go: the barn and silo yard, the stand's apron. */
const YARDS = [
  { x0: -23, x1: -7, z0: -13, z1: -3.5 },
  { x0: 5, x1: 15.5, z0: 8.5, z1: 15.5 },
] as const;
const GRAVEL = surface("gravel_ground_01", {
  scale: 0.5,
  color: "#d9d3c6",
  roughness: 0.95,
});

/** The gravel yards, thin slabs just above the grass. */
function GravelYards(): JSX.Element {
  return (
    <>
      {YARDS.map((y, i) => (
        <mesh
          key={i}
          position={[(y.x0 + y.x1) / 2, 0.015, (y.z0 + y.z1) / 2]}
          material={GRAVEL}
          receiveShadow
        >
          <boxGeometry args={[y.x1 - y.x0, 0.03, y.z1 - y.z0]} />
        </mesh>
      ))}
    </>
  );
}

/** Dark green-brown pond water (translucent) and its sandy mud bank. */
const POND_WATER = new THREE.MeshPhysicalMaterial({
  color: "#1f3328",
  roughness: 0.06,
  specularIntensity: 0.4,
  transparent: true,
  opacity: 0.94,
});
const POND_BANK = surface("park_sand", {
  scale: 0.4,
  color: "#74603f",
  roughness: 1,
});
/** The pond at `FARM_POND`: a lathed bank from the grass in to the water
 * (crest 0.13 m high at the rim) and a water disc just inside it. */
function Pond(): JSX.Element {
  const bank = useMemo(() => {
    const r = FARM_POND.r;
    // from the grass in to the water, so the faces point up
    const g = new THREE.LatheGeometry(
      [
        [r + 1.6, 0.012],
        [r + 0.8, 0.07],
        [r + 0.1, 0.13],
        [r - 0.4, 0.06],
        [r - 0.9, -0.02],
        [0, -0.02],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      36,
    );
    g.translate(FARM_POND.x, 0, FARM_POND.z);
    return g;
  }, []);
  useEffect(() => () => bank.dispose(), [bank]);
  return (
    <>
      <mesh geometry={bank} material={POND_BANK} receiveShadow />
      <mesh
        position={[FARM_POND.x, 0.045, FARM_POND.z]}
        rotation-x={-Math.PI / 2}
        material={POND_WATER}
      >
        <circleGeometry args={[FARM_POND.r - 0.3, 36]} />
      </mesh>
    </>
  );
}

/**
 * The Sunny Acres Farm room scene: farm loop, animated wanderers,
 * rustic architecture, crop field, and country atmosphere. `onPick` is the
 * floor-click handler; `player` goes to the fishing spot and the wandering
 * animals (which keep clear of her).
 */
export function Farm({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}): JSX.Element {
  const { farm } = useFarmState();
  // planting, watering and harvesting play the farm clips on her doll
  useWorkClip("farm-work");

  return (
    <>
      <color attach="background" args={["#87ceeb"]} />
      <fog attach="fog" args={["#cde3f7", 35, 110]} />
      {/* high tier: a real partly cloudy sky lights the farm and is its backdrop */}
      <HdriLight
        file="kloofendal_48d_partly_cloudy_puresky"
        intensity={0.7}
        sky={1.3}
      />
      <hemisphereLight args={["#fffbe6", "#4d7c0f", 0.7]} />
      <directionalLight
        position={[15, 25, 10]}
        intensity={1.8}
        color="#fff6d6"
      />

      {/* Main fertile grass floor */}
      <Floor
        width={W}
        depth={D}
        center={[0, 0]}
        color="#c2dc9c"
        texture={{ id: "lawn_grass", scale: 0.4 }}
        roughness={0.95}
        low={{ metalness: 0, roughness: 0.9 }}
        mirror={0}
        onPick={onPick}
      />

      {/* Exit portal back to the city */}
      <PortalPads room={ROOMS.farm} color="#ffd166" />

      {/* Farm Gate Marquee Sign */}
      <NeonText
        text="SUNNY ACRES"
        color="#ffd166"
        font={MARQUEE}
        width={4.8}
        k={1.2}
        position={[0, 3.4, z1 - 0.5]}
        rotation-y={Math.PI}
      />

      <Suspense fallback={null}>
        {/* Red country barn */}
        <ModelInstance
          path="/models/farm/barn.glb"
          position={[BARN_POS[0], 0, BARN_POS[1]]}
          rotation={[0, 0, 0]}
          scale={1.4}
        />

        {/* Tall grain silo */}
        <ModelInstance
          path="/models/farm/silo.glb"
          position={[SILO_POS[0], 0, SILO_POS[1]]}
          scale={1.0}
        />

        {/* Farm tractor */}
        <ModelInstance
          path="/models/farm/tractor.glb"
          position={[TRACTOR_POS[0], 0, TRACTOR_POS[1]]}
          rotation={[0, -0.4, 0]}
          scale={0.3}
        />

        {/* Scarecrow watching the crops */}
        <ModelInstance
          path="/models/farm/scarecrow.glb"
          position={[0, 0, -1.5]}
          rotation={[0, Math.PI, 0]}
          scale={0.6}
        />

        {/* Fresh produce market stand */}
        <ModelInstance
          path="/models/farm/market-stand.glb"
          position={[STAND_POS[0], 0, STAND_POS[1]]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={4.0}
        />

        {/* A real harvest basket just inside the stand's blocked apron. */}
        <HarvestBasket />

        {/* Farmhand NPC greeting visitors with first-visit tips and crop chatter */}
        <TalkingNpc
          name="Tess"
          role="farmhand"
          look={FARMHAND_LOOK}
          mood="idle"
          at={[FARMHAND_POS[0], 0, FARMHAND_POS[1]]}
          rot={-Math.PI / 3}
          seed={913}
          greet={true}
          context={{ venue: "farm" }}
        />

        {/* Hay bales stacked by the barn and pastures */}
        <ModelInstance
          path="/models/farm/hay-bale.glb"
          position={[-7, 0, -6]}
          rotation={[0, 0.3, 0]}
          scale={5}
        />
        <ModelInstance
          path="/models/farm/hay-bale.glb"
          position={[-6.2, 0, -7.2]}
          rotation={[0, 1.1, 0]}
          scale={5}
        />
        <ModelInstance
          path="/models/farm/hay-bale.glb"
          position={[-6.6, 0.8, -6.6]}
          rotation={[0, 0.7, 0]}
          scale={5}
        />

        {/* Crop plots with real-time growth models */}
        <Furrows />
        <CropField plots={farm.plots} />

        {/* Fences for pastures */}
        <PastureFences />

        {/* Farm pond and fishing pier (a small deck on the pond's south shore) */}
        <Pond />
        <GravelYards />
        <mesh position={[FARM_POND.x, 0.05, 7.5]}>
          <boxGeometry args={[2.4, 0.08, 2.0]} />
          <meshStandardMaterial color="#784d28" roughness={0.8} />
        </mesh>

        {/* Fishing spot */}
        <Fishing player={player} spot="farm" />

        {/* Nature trees surrounding the farm borders */}
        <RealTrees trees={TREES} />

        {/* Wandering farm animals in their pasture pens */}
        {FARM_ANIMALS.map((animal, i) => (
          <WanderingCreature
            key={i}
            kind={animal.kind}
            pen={animal.pen}
            speed={animal.speed}
            phase={animal.phase}
            dir={animal.dir}
            player={player}
          />
        ))}
      </Suspense>
    </>
  );
}
