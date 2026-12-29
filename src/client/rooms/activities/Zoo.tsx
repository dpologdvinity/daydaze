// The Daydaze Zoo room: seven fenced habitats (savanna, elephants, big cats,
// penguin pool, flamingo pond, petting farm and the woods) of animated animals
// (`src/client/creatures/`): the zebra, alpacas, donkey and cow have skeletons
// and clips; the giraffes, elephants, lions, penguins and flamingos are
// downloaded static models the Creature component sways and bobs
// (docs/assets.md). Every animal registers where it stands with the safari
// photo hunt (`./zoo/session.ts`); SafariTracker feeds the player's view to it
// each frame. Layout and animal data live in
// `src/game/venues/outdoors/zoo.ts`; the panels are in `./zoo/`.
// Frame: +x east, +z south; the entrance and paths are on the south side
// (z around 10 to 13), the habitats ring them to the north.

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
import { ROOMS } from "../../../game/rooms.ts";
import {
  BOUNDS,
  PET_SHOW_DISPLAY,
  FARM_ANIMALS,
  FENCE_SPOTS,
  FLAMINGOS,
  ROCK_SPOTS,
  TREE_SPOTS,
  WOODS_DRESSING,
  BIGCATS_DRESSING,
  flamingoAt,
  HABITATS,
  farmVoicesAt,
  PENGUINS,
  WALKERS,
  type Habitat,
  type Species,
  type Rect,
} from "../../../game/venues/outdoors/zoo.ts";
import { surface } from "../../city/worldTexture.ts";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../../game/graphics.ts";
import { useModelDistanceTier } from "../../world/quality.ts";
import { useReducedMotion } from "../../motion.ts";
import { Batch } from "../shared/batch.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { VenueChats } from "../shared/VenueChats.tsx";
import { VenueFolk } from "../shared/VenueFolk.tsx";
import type { Look } from "../../../game/avatar/look.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { canvasTex } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { RoomSky } from "../shared/RoomSky.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { tick, zooAnimals, zooView } from "./zoo/session.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import type { LandKind } from "../../../game/venues/outdoors/creatures.ts";
import { playSoundFile } from "../../../audio/soundFiles.ts";
import {
  nextDelay,
  pickCall,
} from "../../../game/venues/outdoors/zooSounds.ts";
import { Creature } from "../../creatures/Creature.tsx";
import { Scatter } from "./zoo/Scatter.tsx";
import { WanderingCreature } from "../../creatures/Wanderer.tsx";

/** Zoo ground bounds (meters), and the floor width (x) and depth (z). */
const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;

/** The petting farm's animated animals, each wandering its own loop. */
function Farm({ player }: { player: Player }) {
  const pens = useMemo(
    () =>
      FARM_ANIMALS.map((a) => {
        const h = HABITATS.farm;
        return {
          x0: h.x0 + a.inset,
          z0: h.z0 + a.inset,
          x1: h.x1 - a.inset,
          z1: h.z1 - a.inset,
        };
      }),
    [],
  );
  return (
    <>
      {FARM_ANIMALS.map((a, i) => (
        <WanderingCreature
          key={i}
          kind={a.kind}
          pen={pens[i] ?? HABITATS.farm}
          speed={a.speed}
          phase={a.phase}
          dir={a.dir}
          player={player}
        />
      ))}
    </>
  );
}

// Shared starting position for walkers and stable instance inputs for Scatter.
const TRACK_ORIGIN: Vec2 = [0, 0];
const DRESSING_TREES = [...WOODS_DRESSING.trees, ...BIGCATS_DRESSING.trees];
const DRESSING_BUSHES = [...WOODS_DRESSING.bushes, ...BIGCATS_DRESSING.bushes];
const DRESSING_GRASS = [...WOODS_DRESSING.grass, ...BIGCATS_DRESSING.grass];

/** Registers an animal with the photo hunt and returns its entry; the
 * animal (via `track`) keeps `entry.at` current each frame. Unregisters on
 * unmount. */
function useTracked(kind: Species, at: Vec2 = TRACK_ORIGIN) {
  const entry = useMemo(() => ({ kind, at }), [kind, at]);
  useEffect(() => {
    zooAnimals.add(entry);
    return () => void zooAnimals.delete(entry);
  }, [entry]);
  return entry;
}

/** One zoo animal wandering its habitat's loop. */
function Walker({
  kind,
  home,
  speed,
  phase,
  player,
}: {
  kind: Species & LandKind;
  home: Habitat;
  speed: number;
  phase: number;
  player: Player;
}) {
  const track = useTracked(kind);
  return (
    <WanderingCreature
      kind={kind}
      pen={HABITATS[home]}
      speed={speed}
      phase={phase}
      player={player}
      track={track}
    />
  );
}

/** Flamingo number `i` standing at its fixed pond spot, facing `i * 1.1` rad
 * (yaw 0 faces +z), now and then dipping to feed (clip "graze" when the slow
 * sine of its own clock is high). */
function Flamingo({ i }: { i: number }) {
  const spot = useMemo(() => flamingoAt(i), [i]);
  useTracked("flamingo", spot);
  const t = useRef(i * 1.7);
  return (
    <Creature
      kind="flamingo"
      drive={(dt, pose) => {
        t.current += dt;
        pose.x = spot[0];
        pose.z = spot[1];
        pose.yaw = i * 1.1;
        pose.clip = Math.sin(t.current * 0.6) > 0.6 ? "graze" : "idle";
      }}
    />
  );
}

/** Every animal of the big habitats: giraffes and zebras, elephants, lions,
 * penguins round their pool and flamingos in the pond. */
function Animals({ player }: { player: Player }) {
  return (
    <>
      {WALKERS.map((w, i) => (
        <Walker key={i} {...w} player={player} />
      ))}
      {Array.from({ length: PENGUINS }, (_, i) => (
        <Walker
          key={`p${i}`}
          kind="penguin"
          home="penguins"
          speed={0.5}
          phase={(i / PENGUINS) * Math.PI * 2}
          player={player}
        />
      ))}
      {Array.from({ length: FLAMINGOS }, (_, i) => (
        <Flamingo key={`f${i}`} i={i} />
      ))}
    </>
  );
}

// Ground materials shared by every habitat rectangle.
const SAND = surface("park_sand", { scale: 0.4, color: "#e8c890" });
const ROCK = surface("rock_face", { scale: 0.5, color: "#a09080" });
const WATER = new THREE.MeshStandardMaterial({
  color: "#3a9ac8",
  emissive: "#0a4a6a",
  emissiveIntensity: 0.4,
  roughness: 0.1,
  metalness: 0.2,
});
const GRASS = new THREE.MeshStandardMaterial({
  color: "#6aa84f",
  roughness: 0.95,
});

/** Habitat id to its signboard text. Key order is the row order in `signTex`,
 * which `useGrounds` relies on to pick each habitat's UV band. */
const SIGN_NAMES: Record<Habitat, string> = {
  savanna: "SAVANNA",
  elephants: "ELEPHANTS",
  lions: "BIG CATS",
  penguins: "PENGUIN POOL",
  flamingos: "FLAMINGO POND",
  farm: "PETTING FARM",
  woods: "THE WOODS",
};

/** A painted board texture: one 512 x 64 green row per habitat, stacked in
 * `SIGN_NAMES` key order. */
function signTex() {
  const names = Object.values(SIGN_NAMES);
  return canvasTex(512, 64 * names.length, (ctx) => {
    names.forEach((n, i) => {
      ctx.fillStyle = "#2d6a4f";
      ctx.fillRect(0, i * 64, 512, 64);
      ctx.fillStyle = "#fff4d6";
      ctx.font = "bold 40px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(n, 256, i * 64 + 46);
    });
  });
}

/** Habitat grounds (flat 4 cm slabs), the penguin pool and the signboards,
 * merged into one group. Fences, rocks and trees are separate `Scatter`s. */
function useGrounds(signs: THREE.Texture) {
  return useMemo(() => {
    const b = new Batch();
    const names = Object.keys(SIGN_NAMES);
    const board = new THREE.MeshBasicMaterial({ map: signs });
    const rect = (h: Rect, y: number, mat: THREE.Material) =>
      b.add(new THREE.BoxGeometry(h.x1 - h.x0, 0.04, h.z1 - h.z0), mat, {
        position: [(h.x0 + h.x1) / 2, y, (h.z0 + h.z1) / 2],
      });
    rect(HABITATS.savanna, 0.02, SAND);
    rect(HABITATS.lions, 0.02, SAND);
    rect(HABITATS.elephants, 0.02, SAND);
    rect(HABITATS.penguins, 0.02, ROCK);
    rect(HABITATS.flamingos, 0.03, WATER);
    rect(HABITATS.farm, 0.02, GRASS);
    rect(HABITATS.woods, 0.02, GRASS);
    // the penguins' pool, inset in its rocks
    const pp = HABITATS.penguins;
    rect(
      { x0: pp.x0 + 3, z0: pp.z0 + 3, x1: pp.x1 - 3, z1: pp.z1 - 3 },
      0.05,
      WATER,
    );
    // each habitat's sign (the fences are downloaded panels, see Props)
    for (const [id, h] of Object.entries(HABITATS)) {
      // the habitat's sign, on the path side: north habitats (z1 < 0) face
      // south, the others face north; the UV rewrite crops this habitat's row
      const i = names.indexOf(id);
      const g = new THREE.PlaneGeometry(2.4, 0.3);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++)
        uv.setY(k, 1 - (i + 1 - uv.getY(k)) / names.length);
      const front = h.z1 < 0 ? h.z1 + 0.08 : h.z0 - 0.08;
      b.add(g, board, {
        position: [(h.x0 + h.x1) / 2, 1.35, front],
        rotation: [0, h.z1 < 0 ? 0 : Math.PI, 0],
      });
    }
    return b.build();
  }, [signs]);
}

/** Now and then one of the animals calls, as loud as it is near: a random
 * wait, then a call chosen by `pickCall`, with gain falling off with
 * distance from the player. */
function AnimalCalls({ player }: { player: Player }) {
  const wait = useRef(nextDelay(0.3));
  const at = useMemo<[number, number]>(() => [0, 0], []);
  useFrame((_, dt) => {
    wait.current -= Math.min(dt, 0.1);
    if (wait.current > 0) return;
    wait.current = nextDelay(Math.random());
    at[0] = player.pos.x;
    at[1] = player.pos.z;
    const call = pickCall(
      at,
      [...zooAnimals, ...farmVoicesAt(zooView.t)],
      Math.random(),
    );
    if (call) void playSoundFile(call.id, call.gain);
  });
  return null;
}

/** Tells the photo hunt the animals' clock and where the player faces, and
 * ticks its countdown. Writes into `zooView` in place (no allocation). */
function SafariTracker({ player }: { player: Player }) {
  const calm = useReducedMotion();
  useFrame(({ clock }) => {
    zooView.t = calm ? 0 : clock.elapsedTime;
    zooView.from[0] = player.pos.x;
    zooView.from[1] = player.pos.z;
    zooView.yaw = player.yaw;
    tick(performance.now());
  });
  return null;
}

/** The gardener Rosa's outfit. */
const KEEPER_LOOK: Look = {
  skin: "#a97154",
  hairStyle: "low-pony",
  hairColor: "#3a2416",
  lips: "lips-nude-pink-gloss",
  brows: "brows-sculpted-espresso",
  outfit: "cargo-crop",
  outfitColor: "#2d6a4f",
  shadow: "#ffb02e",
};

/** Trophy model per detail tier (files in `public/models/zoo/`). */
const TROPHY_MODELS: Record<StaticAssetDetail, string> = {
  low: "pet-trophy",
  medium: "pet-trophy-medium",
  high: "pet-trophy-high",
};

/** One trophy variant. It marks the canvas with `data-pet-trophy-detail` so
 * screenshot review waits until the selected variant has mounted. */
function PetTrophyVariant({ detail }: { detail: StaticAssetDetail }) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    canvas.dataset.petTrophyDetail = detail;
    return () => {
      if (canvas.dataset.petTrophyDetail === detail)
        delete canvas.dataset.petTrophyDetail;
    };
  }, [canvas, detail]);
  return (
    <Prop
      model={TROPHY_MODELS[detail]}
      dir="zoo"
      width={0.462}
      depth={0.4438}
      height={0.55}
      position={[0, 0.8, 0]}
    />
  );
}

/** The pet show prize plinth and trophy. It swaps to a richer trophy model
 * as the camera nears (`staticAssetDetail`), showing the low one while the
 * heavier file loads, and re-renders (`invalidate`) when the tier changes. */
function PetShowDisplay() {
  const group = useRef<THREE.Group>(null);
  const center = useMemo(() => new THREE.Vector3(), []);
  const quality = useModelDistanceTier();
  const invalidate = useThree((state) => state.invalidate);
  const [detail, setDetail] = useState<StaticAssetDetail>("low");
  const active = useRef<StaticAssetDetail>("low");
  useEffect(() => invalidate(), [detail, quality, invalidate]);
  useFrame(({ camera }) => {
    if (!group.current) return;
    group.current.getWorldPosition(center);
    const next = staticAssetDetail(
      quality,
      camera.position.distanceToSquared(center),
    );
    if (next === active.current) return;
    active.current = next;
    setDetail(next);
  });
  return (
    <group ref={group} position={[PET_SHOW_DISPLAY[0], 0, PET_SHOW_DISPLAY[1]]}>
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[1, 0.8, 1]} />
        <meshStandardMaterial color="#335b4a" roughness={0.65} />
      </mesh>
      <AssetBoundary>
        <Suspense
          fallback={
            <Suspense fallback={null}>
              <PetTrophyVariant detail="low" />
            </Suspense>
          }
        >
          <PetTrophyVariant detail={detail} />
        </Suspense>
      </AssetBoundary>
      <NeonText
        text="PET SHOW"
        color="#f0d38a"
        font={MARQUEE}
        width={0.85}
        k={1.2}
        position={[0, 0.58, 0.506]}
      />
    </group>
  );
}

/**
 * The Daydaze Zoo on Park Avenue: paved paths past seven fenced habitats:
 * giraffes and zebras on the savanna, elephants, lions on their rocks,
 * penguins round a pool, flamingos in a pond, the woods, and a petting farm of
 * animated alpacas, a donkey and a cow. `onPick` is the floor-click handler;
 * `player` is read every frame so the safari photo hunt knows where the
 * player stands and faces.
 */
export function Zoo({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}): JSX.Element {
  const signs = useMemo(signTex, []);
  const grounds = useGrounds(signs);
  return (
    <>
      <color attach="background" args={["#bfe0ff"]} />
      <RoomSky horizon="#bfe0ff" />
      <fog attach="fog" args={["#bfe0ff", 30, 90]} />
      <hemisphereLight args={["#fff8e8", "#5a7a4a", 1.8]} />
      <directionalLight
        position={[10, 18, 8]}
        intensity={1.6}
        color="#fff4e0"
      />
      <Floor
        width={W}
        depth={D}
        center={[0, (z0 + z1) / 2]}
        color="#e8e0d0"
        texture={{ id: "patterned_paving", scale: 0.3 }}
        low={{ metalness: 0, roughness: 0.9 }}
        mirror={0}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.zoo} color="#7dff6b" />
      <primitive object={grounds} />
      <Scatter
        url="/models/zoo/fence_planks.glb"
        spots={FENCE_SPOTS}
        color="#7a5232"
      />
      <Scatter
        url="/models/zoo/rock_tallA.glb"
        spots={ROCK_SPOTS.tall}
        color="#9a9288"
      />
      <Scatter
        url="/models/zoo/rock_largeB.glb"
        spots={ROCK_SPOTS.large}
        color="#8c867e"
      />
      <Scatter url="/models/nature/commontree-2.glb" spots={TREE_SPOTS} />
      <Scatter url="/models/nature/commontree-4.glb" spots={DRESSING_TREES} />
      <Scatter url="/models/nature/bush-common.glb" spots={DRESSING_BUSHES} />
      <Scatter url="/models/nature/fern-1.glb" spots={WOODS_DRESSING.ferns} />
      <Scatter
        url="/models/nature/rock-medium-1.glb"
        color="#9a9288"
        spots={WOODS_DRESSING.rocks}
      />
      <Scatter
        url="/models/nature/grass-common-tall.glb"
        spots={DRESSING_GRASS}
      />
      <AssetBoundary>
        <Suspense fallback={null}>
          <PropSet
            model="painted_wooden_bench"
            dir="shops"
            width={1.8}
            depth={0.6}
            height={0.9}
            at={[
              [-4.0, 0, 11.6, Math.PI],
              [4.4, 0, 11.6, Math.PI],
            ]}
          />
          <PropSet
            model="wooden_bucket_01"
            dir="shops"
            width={0.4}
            depth={0.4}
            height={0.4}
            at={[
              [2.6, 0, 9.4, 0],
              [3.9, 0, 9.5, 1],
            ]}
          />
          <PropSet
            model="wooden_crate_01"
            dir="shops"
            width={0.6}
            depth={0.6}
            height={0.5}
            at={[
              [4.8, 0, 9.5, 0.3],
              [5.3, 0, 9.5, -0.2],
            ]}
          />
          <Prop
            model="potted_plant_01"
            dir="nightlife"
            width={0.7}
            depth={0.7}
            height={1.2}
            position={[-1.6, 0, 13.2]}
          />
        </Suspense>
      </AssetBoundary>
      <VenueFolk room="zoo" />
      <VenueChats room="zoo" />
      <TalkingNpc
        name="Rosa"
        role="gardener"
        look={KEEPER_LOOK}
        mood="idle"
        at={[3.4, 0, 10.2]}
        rot={Math.PI}
        seed={601}
        context={{ venue: "zoo" }}
      />
      <PetShowDisplay />
      <Animals player={player} />
      <Farm player={player} />
      <SafariTracker player={player} />
      <AnimalCalls player={player} />
      <NeonText
        text="DAYDAZE ZOO"
        color="#2d6a4f"
        font={MARQUEE}
        width={4.4}
        k={1.2}
        position={[0, 3.2, z1 - 0.2]}
        rotation-y={Math.PI}
      />
    </>
  );
}
