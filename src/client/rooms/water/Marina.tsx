// The Starboard Marina room (`marina` in `src/game/rooms.ts`): a night harbor
// with a T of floating docks, moored yachts, the yacht club bar, Meshy decor,
// a fishing spot and the jet ski course, with an offshore fleet on the water.
// Layout rectangles come from `src/game/venues/water/marina.ts`; the fishing
// session and the Harbor Run live in `./marina/`. Axes: the landing and the
// bar are at the south (+z); the long dock runs north (-z) to open water.
import { SecretClue } from "../activities/museum/SecretClue.tsx";
import { Stars, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import {
  BAR,
  BENCH_SEATS,
  CROSS,
  DOCK,
  LANDING,
  MARINA_DECOR,
  PEDESTAL_SIDE,
  YACHTS,
} from "../../../game/venues/water/marina.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { MARINA_FLEET } from "../../../game/travel/ships.ts";
import { Fleet } from "../../city/park/Fleet.tsx";
import { SwimmingCreature } from "../../creatures/Swimmer.tsx";
import { useReducedMotion } from "../../motion.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { JetSkiRace } from "./marina/JetSkiRace.tsx";
import { MarinaNpcs } from "./marina/Npcs.tsx";
import { Fishing } from "../shared/Fishing.tsx";
import { type PickHandler } from "../shared/Floor.tsx";
import { Batch } from "../shared/batch.ts";
import { Bottles, type ShelfRow } from "../shared/Bottles.tsx";
import { GLOSS, painted, plant, stringLights } from "../shared/details.ts";
import { surface } from "../../city/worldTexture.ts";

// Surface materials built once at module load (shared, never disposed):
// weathered oak decking on tarred pilings, a navy-painted bar, teak benches
const DECKING = surface("oak_wood_planks", {
  scale: 0.8,
  color: "#d8b090",
  roughness: 0.85,
});
const PILING = surface("palm_bark", { scale: 1.5, color: "#8a6a50" });
const NAVY = surface("wood_plank_wall", { scale: 1, color: "#4a5a9a" });
const TEAK = surface("wood_veneer", { scale: 1.5, color: "#c8a27a" });
// the yacht club's bottles along the bar top, labels to the dock. The rows are
// written in mirrored coordinates (negated x and z) because the `<Bottles>`
// group is turned half a revolution to face -z (north, toward the dock). The
// label text itself is age-tiered inside `Bottles`.
const ROWS: readonly ShelfRow[] = [
  {
    x0: -(BAR.x1 - 0.2),
    x1: -(BAR.x0 + 0.2),
    y: 1.16,
    z: -(BAR.z1 - 0.12),
    count: 12,
  },
];

/** Life rings (white with four red stripes), rope coils, planters and two
 * strings of lights over the landing's north edge, merged into one object by
 * `Batch`. Built once; its geometries are not disposed on unmount. */
function buildDressing() {
  const b = new Batch();
  const ring = new THREE.TorusGeometry(0.28, 0.07, 8, 16);
  for (const [x, z] of [
    [DOCK.x0 - 0.05, -2],
    [DOCK.x1 + 0.05, -8],
    [CROSS.x1, CROSS.z1 + 0.05],
  ] as const) {
    b.add(painted(ring, "#f4f4f0"), GLOSS, {
      position: [x, 0.5, z],
      rotation: [0, Math.PI / 2, 0],
    });
    for (let q = 0; q < 4; q++)
      b.add(
        painted(
          new THREE.TorusGeometry(0.28, 0.072, 8, 3, Math.PI / 4),
          "#d8323a",
        ),
        GLOSS,
        {
          position: [x, 0.5, z],
          rotation: [q * (Math.PI / 2), Math.PI / 2, 0],
        },
      );
  }
  const coil = new THREE.TorusGeometry(0.2, 0.05, 6, 14);
  for (const [x, z] of [
    [1.1, -4],
    [-1.1, -10],
    [6.5, -6.2],
  ] as const)
    for (let k = 0; k < 3; k++)
      b.add(painted(coil, "#d8c8a0"), GLOSS, {
        position: [x, 0.03 + k * 0.08, z],
        rotation: [Math.PI / 2, 0, 0],
        scale: 1 - k * 0.18,
      });
  for (const [x, z] of [
    [-8.4, 8.4],
    [8.4, 8.4],
    [-2.4, 3.4],
    [2.4, 3.4],
  ] as const)
    plant(b, { x, z }, 1.3);
  stringLights(
    b,
    [LANDING.x0, 1.8, LANDING.z0],
    [DOCK.x0, 1.8, LANDING.z0],
    10,
    "#ffe3b0",
    0.25,
  );
  stringLights(
    b,
    [DOCK.x1, 1.8, LANDING.z0],
    [LANDING.x1, 1.8, LANDING.z0],
    10,
    "#ffe3b0",
    0.25,
  );
  return b.build();
}
import { hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { seaClock, seaMaterial } from "../shared/seaWater.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";
import { Scatter } from "../activities/zoo/Scatter.tsx";

// The marina's accent color: neon signs, portal pads and the bar's glow strip.
const TEAL = "#3fe0d0";

/** Tyre fenders along the long dock's edges (every 3 m, hung on the pilings),
 * a channel marker at the harbor mouth and moored buoys in the roads. */
const FENDERS = (() => {
  const out: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    sx: number;
    sy: number;
    sz: number;
  }[] = [];
  for (let z = DOCK.z0 + 1.5; z < LANDING.z0; z += 3)
    for (const side of [-1, 1])
      out.push({
        x: (side < 0 ? DOCK.x0 : DOCK.x1) + side * 0.2,
        y: -0.12,
        z,
        yaw: Math.PI / 2,
        sx: 0.75,
        sy: 0.75,
        sz: 0.75,
      });
  return out;
})();
/** Buoys moored in the roads, as [x, z]; yaw is derived from x so they differ. */
const MOORED = [
  [14, -22],
  [18, -34],
  [-16, -26],
  [-22, -40],
].map(([x, z]) => ({
  x: x ?? 0,
  y: -0.35,
  z: z ?? 0,
  yaw: (x ?? 0) * 0.3,
  sx: 0.8,
  sy: 0.8,
  sz: 0.8,
}));
/** Instanced GLB scatter: dock fenders, moored buoys and one channel marker. */
function HarborKit() {
  return (
    <>
      <Scatter url="/models/water/old_tyre.glb" spots={FENDERS} />
      <Scatter url="/models/water/ocean_buoy.glb" spots={MOORED} />
      <Scatter
        url="/models/water/lateral_sea_marker.glb"
        spots={[
          { x: -30, y: 0.2, z: -48, yaw: 0, sx: 0.45, sy: 0.45, sz: 0.45 },
        ]}
      />
    </>
  );
}

// Placement records for the four Meshy decor props (`at` is [x, z] in meters).
const { gateway, monument, gauge, trophy } = MARINA_DECOR;
/** [x, z] to a world position at height `y`. */
const decorAt = ([x, z]: readonly [number, number], y = 0) =>
  [x, y, z] as const;

/** Box stand-in for the boardwalk gateway (two pillars and a lintel) while its
 * model loads or if it fails; sized to the decor footprint. */
function GatewayFallback() {
  const { at, size } = gateway;
  const outer = size.width / 2;
  const inner = outer * 0.458;
  const pillarW = outer - inner;
  const pillarX = (outer + inner) / 2;
  return (
    <group position={[at[0], 0, at[1]]}>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * pillarX, size.height / 2, 0]}
          material={TEAK}
        >
          <boxGeometry args={[pillarW, size.height, size.depth]} />
        </mesh>
      ))}
      <mesh position={[0, size.height - 0.15, 0]} material={TEAK}>
        <boxGeometry args={[size.width, 0.3, size.depth * 0.6]} />
      </mesh>
    </group>
  );
}

/** Plinth and tapering column stand-in for the sail monument. */
function MonumentFallback() {
  const { at, size } = monument;
  const r = size.width / 2;
  const plinthH = 0.4;
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, plinthH / 2, 0]} material={TEAK}>
        <cylinderGeometry args={[r, r, plinthH, 12]} />
      </mesh>
      <mesh
        position={[0, plinthH + (size.height - plinthH) / 2, 0]}
        material={NAVY}
      >
        <cylinderGeometry
          args={[r * 0.25, r * 0.4, size.height - plinthH, 10]}
        />
      </mesh>
    </group>
  );
}

/** Plain post stand-in for the tide gauge. */
function GaugeFallback() {
  const { at, size } = gauge;
  const r = size.width / 2;
  return (
    <mesh position={[at[0], size.height / 2, at[1]]} material={NAVY}>
      <cylinderGeometry args={[r, r, size.height, 8]} />
    </mesh>
  );
}

/** One Meshy prop fitted to `size` (meters), showing `fallback` while it loads
 * and if loading throws. `yaw` is in radians. */
function DecorProp({
  model,
  position,
  yaw,
  size,
  fallback,
}: {
  model: (typeof MARINA_DECOR)[keyof typeof MARINA_DECOR]["model"];
  position: readonly [number, number, number];
  yaw: number;
  size: {
    readonly width: number;
    readonly depth: number;
    readonly height: number;
  };
  fallback: ReactNode;
}) {
  return (
    <AssetBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <Prop
          dir={meshyDir(model)}
          model={model}
          position={position}
          yaw={yaw}
          {...size}
        />
      </Suspense>
    </AssetBoundary>
  );
}

/** The Meshy decor: the boardwalk gateway at the exit, the sail monument by
 * the first promenade junction, a tide gauge and the inshore catch trophy by
 * the fishing spot. Each prop is isolated in its own error boundary with
 * footprint-matched fallback geometry so a failed load never hides other props
 * or leaves an invisible blocker. */
function MeshyDecor() {
  return (
    <>
      <DecorProp
        model={gateway.model}
        position={decorAt(gateway.at)}
        yaw={gateway.yaw}
        size={gateway.size}
        fallback={<GatewayFallback />}
      />
      <DecorProp
        model={monument.model}
        position={decorAt(monument.at)}
        yaw={monument.yaw}
        size={monument.size}
        fallback={<MonumentFallback />}
      />
      <DecorProp
        model={gauge.model}
        position={decorAt(gauge.at)}
        yaw={gauge.yaw}
        size={gauge.size}
        fallback={<GaugeFallback />}
      />
      <DecorProp
        model={trophy.model}
        position={decorAt(trophy.at, trophy.pedestal)}
        yaw={trophy.yaw}
        size={trophy.size}
        fallback={null}
      />
    </>
  );
}
/** Height (meters) of the harbor water's surface; the decks top out at 0. */
const WATER_Y = -0.5;

/** The docks' decks, as boxes standing out of the water. */
const DECKS = [LANDING, DOCK, CROSS].map((r) => ({
  x: (r.x0 + r.x1) / 2,
  z: (r.z0 + r.z1) / 2,
  w: r.x1 - r.x0,
  d: r.z1 - r.z0,
}));

const pilingScratch = new THREE.Matrix4();

/** Pilings along the docks' edges, one instanced draw. */
function Pilings() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(() => {
    const out: [number, number][] = [];
    for (let z = DOCK.z0; z <= LANDING.z0; z += 3)
      out.push([DOCK.x0, z], [DOCK.x1, z]);
    for (let x = CROSS.x0; x <= CROSS.x1; x += 4)
      out.push([x, CROSS.z0], [x, CROSS.z1]);
    for (let x = LANDING.x0; x <= LANDING.x1; x += 3) out.push([x, LANDING.z0]);
    return out;
  }, []);
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i];
      m.setMatrixAt(i, pilingScratch.makeTranslation(x, -0.55, z));
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [spots]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, spots.length]}>
      <cylinderGeometry args={[0.14, 0.16, 1.4, 8]} />
      <primitive object={PILING} attach="material" />
    </instancedMesh>
  );
}

/**
 * A downloaded boat (the sailboat for seeds above 4, else the motor yacht),
 * recentered, set on the waterline and scaled so its longer horizontal side is
 * `length` meters; turned a quarter revolution when the model's long axis is x
 * so it lies along z. Rocks gently on the swell (`seed` offsets the phase);
 * still under reduced motion.
 */
function Yacht({
  at,
  length,
  seed,
}: (typeof YACHTS)[number] & { seed: number }) {
  const calm = useReducedMotion();
  const boat = useRef<THREE.Group>(null);
  const gltf = useGLTF(
    seed > 4 ? "/models/marina/sailboat.glb" : "/models/marina/yacht.glb",
  );
  const model = useMemo(() => {
    const root = gltf.scene.clone(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -bounds.min.y, -center.z);
    return {
      root,
      scale: length / Math.max(size.x, size.z),
      turn: size.x > size.z ? Math.PI / 2 : 0,
    };
  }, [gltf, length]);
  useFrame(({ clock }) => {
    const g = boat.current;
    if (!g || calm) return;
    const t = clock.elapsedTime + seed;
    g.rotation.z = Math.sin(t * 0.7) * 0.025;
    g.rotation.x = Math.sin(t * 0.5) * 0.012;
    g.position.y = WATER_Y + Math.sin(t * 0.9) * 0.05;
  });
  return (
    <group ref={boat} position={[at[0], WATER_Y, at[1]]}>
      <group rotation-y={model.turn} scale={model.scale}>
        <primitive object={model.root} />
      </group>
    </group>
  );
}

/** A crate or barrel on the landing, scaled so its largest side is `size`
 * meters and set on the deck. */
function Cargo({
  kind,
  at,
  size,
}: {
  kind: "crate" | "barrel";
  at: [number, number];
  size: number;
}) {
  const gltf = useGLTF(`/models/marina/${kind}.glb`);
  const model = useMemo(() => {
    const root = gltf.scene.clone(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const extent = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -bounds.min.y, -center.z);
    return { root, scale: size / Math.max(extent.x, extent.y, extent.z) };
  }, [gltf, size]);
  return (
    <group position={[at[0], 0, at[1]]} scale={model.scale}>
      <primitive object={model.root} />
    </group>
  );
}

/** Three fish circling in the water by the dock. Yaw is `-angle`, exact on a
 * circle and a close approximation on this 3.5 x 2.5 m ellipse. */
function MarinaFish() {
  return (
    <>
      {(["fish1", "fish2", "cute-yellowtang"] as const).map((kind, i) => (
        <SwimmingCreature
          key={kind}
          kind={kind}
          scale={2.5}
          path={(t, p) => {
            const angle = t * 0.25 + i * 2;
            p.x = Math.cos(angle) * 3.5;
            p.y = WATER_Y - 0.12;
            p.z = -3 + Math.sin(angle) * 2.5;
            p.yaw = -angle;
          }}
        />
      ))}
    </>
  );
}

/**
 * Starboard Marina on Shore Boulevard: a T of floating docks under the
 * stars, yachts moored either side with their names in neon, the yacht
 * club's bar on the landing, benches facing the boats and a fishing spot at
 * the end of the long dock. Five casts, and the further out, the bigger
 * the fish. `onPick` is the floor click handler; `player` goes to the fishing
 * session.
 */
export function Marina({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}) {
  const calm = useReducedMotion();
  const dressing = useMemo(buildDressing, []);
  // harbor water: dark and glassy, swells that break the moonlight into glints
  const sea = useMemo(
    () =>
      seaMaterial({
        color: "#0b2a4a",
        opacity: 0.88,
        swell: 0.14,
        sheen: 0.8,
      }),
    [],
  );
  useEffect(() => () => sea.dispose(), [sea]);
  useFrame(({ clock }) => {
    seaClock.value = calm ? 0 : clock.elapsedTime;
  });
  return (
    <>
      <SecretClue venue="marina" onPick={onPick} />
      <color attach="background" args={["#060a1c"]} />
      <primitive object={dressing} />
      <group rotation-y={Math.PI}>
        <Bottles rows={ROWS} seed={37} />
      </group>
      <fog attach="fog" args={["#0a1430", 30, 170]} />
      <Stars
        radius={90}
        depth={20}
        count={900}
        factor={3}
        fade
        speed={calm ? 0 : 0.3}
      />
      <hemisphereLight args={["#9fb8ff", "#0b2a4a", 0.9]} />
      {/* the moon's own light, so the swells glint */}
      <directionalLight
        position={[-20, 14, -90]}
        color="#a9c2ff"
        intensity={1.5}
      />
      <JetSkiRace />
      <pointLight
        position={[0, 4, 5]}
        color="#ffe3b0"
        intensity={6}
        distance={16}
      />
      {/* the water: the room's floor, under the decks; tapping it walks
          you to the nearest point of the dock */}
      <group position-y={WATER_Y}>
        <mesh
          rotation-x={-Math.PI / 2}
          position={[0, 0, -20]}
          onClick={(e) => {
            if (e.delta <= 6) {
              e.stopPropagation();
              onPick([e.point.x, e.point.z]);
            }
          }}
        >
          <planeGeometry args={[120, 120]} />
          <primitive object={sea} attach="material" />
        </mesh>
      </group>
      {DECKS.map((d, i) => (
        <mesh
          key={i}
          position={[d.x, -0.3, d.z]}
          onClick={(e) => onPick([e.point.x, e.point.z])}
          material={DECKING}
        >
          <boxGeometry args={[d.w, 0.6, d.d]} />
        </mesh>
      ))}
      <Cargo kind="crate" at={[-8.2, 4]} size={0.7} />
      <Cargo kind="crate" at={[-7.5, 4.2]} size={0.5} />
      <Cargo kind="barrel" at={[-8.4, 5]} size={0.7} />
      <MarinaFish />
      <Suspense fallback={null}>
        <HarborKit />
      </Suspense>
      <MeshyDecor />
      <mesh
        position={[trophy.at[0], trophy.pedestal / 2, trophy.at[1]]}
        material={TEAK}
      >
        <boxGeometry args={[PEDESTAL_SIDE, trophy.pedestal, PEDESTAL_SIDE]} />
      </mesh>
      <Pilings />
      <PortalPads room={ROOMS.marina} color={TEAL} />
      <NeonText
        text="STARLIGHT"
        color={TEAL}
        font={MARQUEE}
        width={2.2}
        k={2.4}
        position={[0, 2.2, -4.8]}
      />
      {YACHTS.map((y, i) => (
        <Yacht key={y.name} {...y} seed={i * 2.3} />
      ))}
      {/* the offshore fleet: a liner on the horizon, tall ships beside the jet-ski course */}
      <Suspense fallback={null}>
        <Fleet fleet={MARINA_FLEET} waterY={WATER_Y} night={1} />
      </Suspense>
      {/* the moon low over the sea, and its path on the water */}
      <mesh position={[-20, 14, -90]}>
        <circleGeometry args={[4, 32]} />
        <meshBasicMaterial
          color={hdr("#fff4dc", 1.4)}
          fog={false}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[-14, WATER_Y + 0.01, -50]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3, 70]} />
        <meshBasicMaterial
          color="#fff4dc"
          transparent
          opacity={0.12}
          depthWrite={false}
        />
      </mesh>
      {/* the yacht club's bar on the landing */}
      <mesh
        position={[(BAR.x0 + BAR.x1) / 2, 0.55, (BAR.z0 + BAR.z1) / 2]}
        material={NAVY}
      >
        <boxGeometry args={[BAR.x1 - BAR.x0, 1.1, BAR.z1 - BAR.z0]} />
      </mesh>
      <mesh position={[(BAR.x0 + BAR.x1) / 2, 1.13, (BAR.z0 + BAR.z1) / 2]}>
        <boxGeometry
          args={[BAR.x1 - BAR.x0 + 0.2, 0.06, BAR.z1 - BAR.z0 + 0.2]}
        />
        <meshBasicMaterial color={hdr(TEAL, 1.4)} toneMapped={false} />
      </mesh>
      <NeonText
        text="YACHT CLUB"
        color={TEAL}
        font={MARQUEE}
        width={3}
        k={2.8}
        position={[(BAR.x0 + BAR.x1) / 2, 2.2, BAR.z0 - 1.2]}
      />
      {/* benches on the landing, facing the boats */}
      {[-7, -4].map((x) => (
        <mesh
          key={x}
          position={[x, 0.42, BENCH_SEATS[0][1] + 0.05]}
          material={TEAK}
        >
          <boxGeometry args={[1.8, 0.08, 0.45]} />
        </mesh>
      ))}
      <NeonText
        text="STARBOARD MARINA"
        color={TEAL}
        font={MARQUEE}
        width={5}
        k={3.2}
        position={[0, 4.4, LANDING.z1 - 0.1]}
        rotation-y={Math.PI}
      />
      <MarinaNpcs />
      <Fishing player={player} spot="marina" />
    </>
  );
}
