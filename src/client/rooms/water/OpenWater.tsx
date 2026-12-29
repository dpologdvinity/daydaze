// The Open Water room (`open-water` in `src/game/rooms.ts`, "Seaside Swim"): a
// sandy shore running out to sea, with lane buoys, a dive buoy, the dive shack,
// beach props, sea life and a fishing spot. Geometry constants and `depthAt`
// come from `src/game/venues/water/openWater.ts`; the dive state and panels are
// in `./ocean/`. Axes: the sand is at the south (+z, z >= SHORE_Z = 3) and the
// sea runs north (-z) out to SEA.far = -64.
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  DIVE_BUOY,
  LANE_BUOYS,
  SAND,
  SEA,
  SHACK,
  SHORE_Z,
  depthAt,
} from "../../../game/venues/water/openWater.ts";
import { ROOMS } from "../../../game/rooms.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { useReducedMotion } from "../../motion.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { DaySky } from "../shared/DaySky.tsx";
import { seaClock, seaMaterial } from "../shared/seaWater.ts";
import { Scatter } from "../activities/zoo/Scatter.tsx";
import { surface } from "../../city/worldTexture.ts";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { SeaLife } from "./ocean/SeaLife.tsx";
import { Prop } from "../shared/Prop.tsx";
import { Fishing } from "../shared/Fishing.tsx";
import type { Player } from "../../world/PlayerController.tsx";

// Length (meters) of the sea from the waterline out to its far edge.
const SEA_LENGTH = SHORE_Z - SEA.far;

/** The seabed under the surf: sand sloping away to the deep, drawn straight
 * from depthAt so what you wade on is what the water is deep over. A strip of
 * 40 rows from the shore to the far edge, SEA.x wide each side, vertex-colored
 * from sand to deep blue over the first 5 m of depth. The caller disposes it. */
function seabed(): THREE.BufferGeometry {
  const rows = 40;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const shallow = new THREE.Color("#f0dcae");
  const deep = new THREE.Color("#1b6f93");
  const c = new THREE.Color();
  for (let r = 0; r <= rows; r++) {
    const z = SHORE_Z - (r / rows) * SEA_LENGTH;
    const d = depthAt(0, z);
    c.copy(shallow).lerp(deep, Math.min(1, d / 5));
    for (const x of [-SEA.x, SEA.x]) {
      pos.push(x, -d, z);
      col.push(c.r, c.g, c.b);
    }
    if (r > 0) {
      const a = (r - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The damp sand strip's material (shared, never disposed).
const DAMP = surface("damp_sand", { scale: 0.45, color: "#d6ccbd" });
/** Damp sand along the waterline and the foam that laps it, as a real beach
 * has. The foam fades in and out; fixed at 0.7 under reduced motion. Neither
 * strip is clickable (`raycast` returns nothing) so taps fall through to the
 * floor. */
function Shoreline() {
  const foam = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 64;
    const g = c.getContext("2d");
    if (g) {
      const grad = g.createLinearGradient(0, 0, 0, 64);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.55, "rgba(255,255,255,0.85)");
      grad.addColorStop(0.7, "rgba(255,255,255,0.35)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 4, 64);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({
      map: t,
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    });
  }, []);
  useEffect(() => () => foam.dispose(), [foam]);
  const calm = useReducedMotion();
  useFrame(({ clock }) => {
    // the wash comes and goes
    foam.opacity = calm ? 0.7 : 0.55 + 0.25 * Math.sin(clock.elapsedTime * 0.9);
  });
  const w = SAND.x1 - SAND.x0;
  return (
    <>
      <mesh
        position={[0, 0.012, SHORE_Z + 0.9]}
        rotation-x={-Math.PI / 2}
        material={DAMP}
        raycast={() => null}
      >
        <planeGeometry args={[w, 1.8]} />
      </mesh>
      <mesh
        position={[0, 0.03, SHORE_Z + 0.15]}
        rotation-x={-Math.PI / 2}
        material={foam}
        raycast={() => null}
        renderOrder={3}
      >
        <planeGeometry args={[w, 1.4]} />
      </mesh>
    </>
  );
}

/** A lifeguard stand, umbrellas and towels up the beach (the city's beach kit):
 * model name under `/models/beach/`, world x and z, yaw in radians and a
 * uniform scale. */
const BEACH: readonly {
  model: string;
  x: number;
  z: number;
  yaw: number;
  k: number;
}[] = [
  { model: "lifeguard", x: -9, z: 9.5, yaw: Math.PI, k: 1 },
  { model: "umbrella-red", x: -4.5, z: 8, yaw: 0.4, k: 0.7 },
  { model: "umbrella-sky", x: 2, z: 9.2, yaw: 1.2, k: 0.7 },
  { model: "umbrella-mint", x: 6.5, z: 7.6, yaw: 2.2, k: 0.7 },
  { model: "towel", x: -4.2, z: 7.1, yaw: 0.6, k: 0.85 },
  { model: "towel-draped", x: 2.4, z: 8.4, yaw: -0.4, k: 0.85 },
];
/** Places each `BEACH` model as its own one-spot `Scatter`. */
function BeachKit() {
  return (
    <>
      {BEACH.map((b) => (
        <Scatter
          key={b.model}
          url={`/models/beach/${b.model}.glb`}
          spots={[{ x: b.x, z: b.z, yaw: b.yaw, sx: b.k, sy: b.k, sz: b.k }]}
        />
      ))}
    </>
  );
}

// Materials for the dive buoy, shared and never disposed.
const buoyMat = new THREE.MeshStandardMaterial({ color: "#ff4f4f" });
const whiteMat = new THREE.MeshStandardMaterial({ color: "#ffffff" });

/** The lane buoys (the instanced buoy model, yaw varied by x) and the dive
 * buoy: a red float with a white stripe and a teal flag on a mast. */
function Buoys() {
  return (
    <>
      <Suspense fallback={null}>
        <Scatter
          url="/models/water/ocean_buoy.glb"
          spots={LANE_BUOYS.map(([x, z]) => ({
            x,
            y: 0.1,
            z,
            yaw: x,
            sx: 0.4,
            sy: 0.4,
            sz: 0.4,
          }))}
        />
      </Suspense>
      <group position={[DIVE_BUOY[0], 0, DIVE_BUOY[1]]}>
        <mesh position-y={0.2} material={buoyMat}>
          <cylinderGeometry args={[0.55, 0.7, 1.1, 14]} />
        </mesh>
        <mesh position-y={0.55} material={whiteMat}>
          <cylinderGeometry args={[0.57, 0.6, 0.3, 14]} />
        </mesh>
        <mesh position-y={1.8} material={whiteMat}>
          <cylinderGeometry args={[0.03, 0.03, 1.8, 6]} />
        </mesh>
        <mesh position={[0.35, 2.4, 0]}>
          <planeGeometry args={[0.7, 0.45]} />
          <meshStandardMaterial
            color="#3fe0d0"
            side={THREE.DoubleSide}
            emissive="#0b8a9a"
          />
        </mesh>
      </group>
    </>
  );
}

// Shack materials, shared and never disposed.
const WOOD = new THREE.MeshStandardMaterial({
  color: "#c8915a",
  roughness: 0.85,
});
const ROOF = new THREE.MeshStandardMaterial({
  color: "#ff6f91",
  roughness: 0.6,
});

/** The dive shack: a boxy beach hut with a pink roof slab, a counter window
 * under a teal awning, its neon sign and racked tanks. The group is turned
 * half a revolution so the counter side (local -z) faces the beach (south). */
function Shack() {
  return (
    <group position={[SHACK.x, 0, SHACK.z]} rotation-y={Math.PI}>
      <mesh position-y={1.2} material={WOOD}>
        <boxGeometry args={[SHACK.w, 2.4, SHACK.d]} />
      </mesh>
      <mesh position={[0, 2.65, 0]} rotation-z={0} material={ROOF}>
        <boxGeometry args={[SHACK.w + 0.8, 0.3, SHACK.d + 0.8]} />
      </mesh>
      {/* the counter window, and the awning over it */}
      <mesh position={[0, 1.3, -SHACK.d / 2 - 0.02]}>
        <planeGeometry args={[3.4, 1.2]} />
        <meshStandardMaterial color="#1a3a4a" />
      </mesh>
      <mesh position={[0, 2.25, -SHACK.d / 2 - 0.5]} rotation-x={0.45}>
        <boxGeometry args={[4, 0.08, 1.2]} />
        <meshStandardMaterial color="#3fe0d0" />
      </mesh>
      <NeonText
        text="DIVE SHACK"
        color="#3fe0d0"
        font={MARQUEE}
        width={3.6}
        k={3.2}
        position={[0, 3.35, -SHACK.d / 2 - 0.05]}
        rotation-y={Math.PI}
      />
      {/* tanks racked beside the window */}
      {[-2.5, -2.1, -1.7].map((x) => (
        <mesh key={x} position={[x, 0.55, -SHACK.d / 2 - 0.3]}>
          <capsuleGeometry args={[0.13, 0.7, 4, 10]} />
          <meshStandardMaterial
            color="#ffb02e"
            metalness={0.4}
            roughness={0.4}
          />
        </mesh>
      ))}
    </group>
  );
}

// Kai the lifeguard's look.
const INSTRUCTOR: Look = {
  skin: "#94603f",
  hairStyle: "long-curly",
  hairColor: "#1b1014",
  lips: "lips-hot-pink-glam",
  brows: "brows-sculpted-espresso",
  outfit: "baby-tee-mini",
  outfitColor: "#3fe0d0",
  shadow: "#3fe0d0",
};

/** The sea's surface: one big translucent plane from the waterline out past
 * the far edge (named "floor" so click handling treats it as ground) that
 * walks the player to the tap. Drives the shared `seaClock` (frozen under
 * reduced motion). */
function SeaSurface({ onPick }: { onPick: PickHandler }) {
  const calm = useReducedMotion();
  // sea-green shallows over the sand, swells that break the sun into glints
  const material = useMemo(
    () => seaMaterial({ color: "#1c8fb4", opacity: 0.8, swell: 0.12 }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    seaClock.value = calm ? 0 : clock.elapsedTime;
  });
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return;
    e.stopPropagation();
    onPick([e.point.x, e.point.z]);
  };
  return (
    <mesh
      rotation-x={-Math.PI / 2}
      // from the waterline out past the far end, so the sand stays dry
      position={[0, 0, SHORE_Z - (SEA_LENGTH + 40) / 2]}
      onClick={click}
      name="floor"
      material={material}
      renderOrder={2}
    >
      <planeGeometry args={[SEA.x * 2 + 60, SEA_LENGTH + 40]} />
    </mesh>
  );
}

/**
 * Seaside Swim, through the gate on Shore Boulevard: a bright sand strip with
 * the dive shack, then the sea: wade in, swim out among schools of fish and
 * the dolphin pod, and swim into the red buoy (with rented gear) to dive.
 * `onPick` is the floor click handler; `player` is optional and, when given,
 * enables the fishing spot.
 */
export function OpenWater({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player?: Player;
}) {
  const bed = useMemo(seabed, []);
  useEffect(() => () => bed.dispose(), [bed]);
  return (
    <>
      <color attach="background" args={["#bfe8ff"]} />
      <DaySky horizon="#bfe8ff" />
      <fog attach="fog" args={["#bfe8ff", 40, 130]} />
      <hemisphereLight args={["#fff1d8", "#f2d9a8", 0.55]} />
      <directionalLight
        position={[18, 30, 12]}
        intensity={2.4}
        color="#fff3dc"
      />
      <Floor
        width={SAND.x1 - SAND.x0}
        depth={SAND.z1 - SAND.z0}
        center={[0, (SAND.z0 + SAND.z1) / 2]}
        color="#ffd9a0"
        texture={{ id: "coast_sand_01", scale: 0.4 }}
        low={{ metalness: 0, roughness: 0.95 }}
        roughness={0.95}
        mirror={0}
        onPick={onPick}
      />
      <Shoreline />
      <mesh
        geometry={bed}
        onClick={(e) => e.delta <= 6 && onPick([e.point.x, e.point.z])}
      >
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <SeaSurface onPick={onPick} />
      <PortalPads room={ROOMS["open-water"]} color="#3fe0d0" />
      <Shack />
      <Suspense fallback={null}>
        <BeachKit />
      </Suspense>
      <Buoys />
      <SeaLife />
      <Suspense fallback={null}>
        <Prop
          model="rowboat"
          dir="park"
          width={1.8}
          depth={3.5}
          height={1.0}
          position={[-14, 0.05, 0.5]}
          yaw={Math.PI}
        />
        {player && <Fishing player={player} spot="open-water" />}
      </Suspense>
      <TalkingNpc
        name="Kai"
        role="lifeguard"
        look={INSTRUCTOR}
        mood="idle"
        at={[SHACK.x - 3.8, 0, SHACK.z - 3.4]}
        rot={Math.PI}
        seed={411}
        greet
        context={{ venue: "open-water", neighborhood: "beachside" }}
      />
    </>
  );
}
