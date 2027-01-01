// The Lagoon Links mini golf room (`mini-golf` in `src/game/rooms.ts`): three
// curbed greens, their bumpers, the lighthouse and windmill, torches, the
// starter's hut and the play loop (ball, aim line, camera). The shot physics
// and hole data are in `src/game/minigames/minigolf.ts`; where the holes sit in
// the room is in `src/game/venues/water/lagoonLinks.ts`; round state, controls
// and sound are in `./minigolf/`. Axes: each hole is built in its own space
// (tee at the origin) and `holeToRoom` shifts it into the room; the tees are at
// z = TEE_Z and shots go north (-z). The aim angle is clockwise from -z.
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  BENCH,
  HOLE_XS,
  holeToRoom,
  HUT,
  PEARL_SHELL,
  SCORE_CUP,
  TEE_Z,
} from "../../../game/venues/water/lagoonLinks.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import {
  BALL_RADIUS,
  CUP_RADIUS,
  HOLES,
  holeIndex,
  SAMPLE_RATE,
} from "../../../game/minigames/minigolf.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { useDaylight } from "../../city/weather/daylight.ts";
import { useReducedMotion } from "../../motion.ts";
import { cameraHold } from "../../world/cameraHold.ts";
import { MiniGolfNpcs } from "./minigolf/Npcs.tsx";
import {
  createGolfAudioTracker,
  type GolfAudioTracker,
} from "./minigolf/audio.ts";
import { getCourse, leaveCourse, settle } from "./minigolf/session.ts";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { buildLinks, HUB } from "./minigolf/build.ts";
import { distantSkyline, WINDOWS } from "../real/outdoor.ts";
import { RoofSky } from "../real/RoofSky.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { Palm } from "../shared/Palm.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop } from "../shared/Prop.tsx";
import { Batch } from "../shared/batch.ts";
import { plant, stringLights } from "../shared/details.ts";
import { surface } from "../../city/worldTexture.ts";

// Surface materials built once at module load (shared, never disposed):
// turf greens, plaster curbs, real rock, a bamboo starter's hut
const TURF = surface("leafy_grass", {
  scale: 2,
  color: "#8ae890",
  roughness: 1,
});
const TEE_MAT = surface("leafy_grass", {
  scale: 3,
  color: "#5aa860",
  roughness: 1,
});
const CURB_MAT = surface("white_plaster_02", {
  scale: 2,
  color: "#f4ecd8",
  roughness: 0.6,
});
const ROCK = surface("rock_face", { scale: 1.5, color: "#c0b0a0" });
const TEAK = surface("wood_veneer", {
  scale: 1.5,
  color: "#b07a4a",
  roughness: 0.6,
});
const BAMBOO = surface("bamboo_wall", { scale: 1, color: "#f0d8a8" });
const THATCH = surface("bamboo_wall", { scale: 2, color: "#a8885a" });

/** Tropical plants round the course and bulbs strung from the hut. */
function buildDressing() {
  const b = new Batch();
  for (const [x, z, s] of [
    [-9.2, -6.2, 1.8],
    [8.2, 2.2, 1.6],
    [-9.4, 2.6, 1.5],
    [4.2, 8.4, 1.4],
    [-3.4, 8.6, 1.3],
  ] as const)
    plant(b, { x, z }, s, ROCK);
  stringLights(b, [5, 2.6, 6.2], [-9.6, 2.6, 7.8], 20, "#ffd27a", 0.5);
  stringLights(b, [8, 2.6, 6.2], [8.6, 3, -6.6], 22, "#ff9ad8", 0.6);
  return b.build();
}

// Accent color for the hole numbers, hut sign and portal pads.
const TEAL = "#3fe0d0";
// Curb width (meters); curbs are lengthened by this so corners overlap.
const CURB = 0.12;
// Reused math objects for the frame loops (camera eye/target, torch matrices).
const scratch = {
  eye: new THREE.Vector3(),
  look: new THREE.Vector3(),
  o: new THREE.Object3D(),
};

/** A green: its felt cut to the hole's outline, curbs along every wall,
 * bumpers as rocks (the lighthouse on hole 3), and the cup with its flag, all
 * in the hole's own space shifted into the room by `holeToRoom`. The felt
 * geometry is disposed on unmount. */
function Green({ index }: { index: number }) {
  const hole = HOLES[index];
  const felt = useMemo(() => {
    const shape = new THREE.Shape(
      hole.walls.map(([x, z]) => new THREE.Vector2(x, -z)),
    );
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [hole]);
  useEffect(() => () => felt.dispose(), [felt]);
  const curbs = useMemo(
    () =>
      hole.walls.map(([ax, az], i) => {
        const [bx, bz] = hole.walls[(i + 1) % hole.walls.length];
        const len = Math.hypot(bx - ax, bz - az);
        return {
          x: (ax + bx) / 2,
          z: (az + bz) / 2,
          len: len + CURB,
          yaw: Math.atan2(bx - ax, bz - az),
        };
      }),
    [hole],
  );
  const [ox, oz] = holeToRoom(index, [0, 0]);
  return (
    <group position={[ox, 0, oz]}>
      <mesh geometry={felt} position-y={0.03} material={TURF} />
      {curbs.map((c, i) => (
        <mesh
          key={i}
          position={[c.x, 0.08, c.z]}
          rotation-y={c.yaw}
          material={CURB_MAT}
        >
          <boxGeometry args={[CURB, 0.12, c.len]} />
        </mesh>
      ))}
      {hole.bumpers.map(({ at: [x, z], r }, i) =>
        index === 2 && i === 0 ? (
          <Lighthouse key={i} x={x} z={z} r={r} />
        ) : (
          <mesh
            key={i}
            position={[x, r * 0.6, z]}
            scale={[1, 0.7, 1]}
            material={ROCK}
          >
            <dodecahedronGeometry args={[r, 0]} />
          </mesh>
        ),
      )}
      {/* the cup and its flag */}
      <mesh
        position={[hole.cup[0], 0.035, hole.cup[1]]}
        rotation-x={-Math.PI / 2}
      >
        <circleGeometry args={[CUP_RADIUS, 20]} />
        <meshBasicMaterial color="#050505" />
      </mesh>
      <mesh position={[hole.cup[0], 0.6, hole.cup[1]]}>
        <cylinderGeometry args={[0.01, 0.01, 1.2, 6]} />
        <meshStandardMaterial color="#e8e8f0" metalness={0.6} />
      </mesh>
      <mesh position={[hole.cup[0] + 0.15, 1.08, hole.cup[1]]}>
        <planeGeometry args={[0.3, 0.2]} />
        <meshBasicMaterial
          color={hdr(index === 1 ? "#ff4fb3" : "#ffd84f", 1.4)}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      {/* the tee mat */}
      <mesh
        position={[hole.tee[0], 0.035, hole.tee[1]]}
        rotation-x={-Math.PI / 2}
      >
        <planeGeometry args={[0.5, 0.5]} />
        <primitive object={TEE_MAT} attach="material" />
      </mesh>
    </group>
  );
}

/** The third hole's lighthouse: a red-and-white tower (radius `r` at its foot,
 * tapering) at hole-space (`x`, `z`) whose lamp beam turns. Still under reduced
 * motion. */
function Lighthouse({ x, z, r }: { x: number; z: number; r: number }) {
  const calm = useReducedMotion();
  const beam = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (beam.current && !calm)
      beam.current.rotation.y = clock.elapsedTime * 1.2;
  });
  return (
    <group position={[x, 0, z]}>
      {[0, 1, 2, 3].map((band) => (
        <mesh key={band} position-y={0.25 + band * 0.5}>
          <cylinderGeometry
            args={[r * (0.95 - band * 0.1), r * (1 - band * 0.1), 0.5, 20]}
          />
          <meshStandardMaterial color={band % 2 ? "#f4f0e8" : "#c82a2a"} />
        </mesh>
      ))}
      <mesh position-y={2.2}>
        <cylinderGeometry args={[0.28, 0.28, 0.4, 16]} />
        <meshBasicMaterial color={hdr("#ffe8a0", 2.6)} toneMapped={false} />
      </mesh>
      <mesh position-y={2.55}>
        <coneGeometry args={[0.36, 0.3, 16]} />
        <meshStandardMaterial color="#2a2440" />
      </mesh>
      <group ref={beam} position-y={2.2}>
        <mesh position-x={2.2} rotation-z={Math.PI / 2}>
          <coneGeometry args={[0.5, 4, 16, 1, true]} />
          <meshBasicMaterial
            color="#ffe8a0"
            transparent
            opacity={0.12}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
}

/** The windmill's four blades, turning slowly on its hub (`HUB` from
 * `./minigolf/build.ts`, which builds the windmill's tower). Still when calm. */
function Blades() {
  const calm = useReducedMotion();
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current && !calm) ref.current.rotation.z = -clock.elapsedTime * 0.6;
  });
  return (
    <group ref={ref} position={[HUB[0], HUB[1], HUB[2]]}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} rotation-z={(i * Math.PI) / 2} position={[0, 0, 0.02]}>
          <planeGeometry args={[0.28, 2.2]} />
          <meshStandardMaterial
            color={i % 2 ? "#f4efe4" : "#c8302e"}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Tiki torches round the course (two rows of four posts), their flames one
 * instanced mesh that flickers in height. */
function Torches() {
  const calm = useReducedMotion();
  const flames = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(
    () =>
      [-9.5, -4.3, 1.6, 8.5].flatMap((x) => [
        [x, -6.4],
        [x, 4.9],
      ]),
    [],
  );
  useFrame(({ clock }) => {
    const m = flames.current;
    if (!m) return;
    const o = scratch.o;
    const t = clock.elapsedTime;
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i];
      const lick = calm ? 1 : 0.85 + Math.sin(t * 9 + i * 1.9) * 0.2;
      o.position.set(spot[0], 1.85 + lick * 0.12, spot[1]);
      o.scale.set(1, lick, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      {spots.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.9, z]}>
          <cylinderGeometry args={[0.04, 0.05, 1.8, 6]} />
          <meshStandardMaterial color="#6a4a2a" roughness={0.9} />
        </mesh>
      ))}
      <instancedMesh
        ref={flames}
        args={[undefined, undefined, spots.length]}
        frustumCulled={false}
      >
        <coneGeometry args={[0.1, 0.35, 7]} />
        <meshBasicMaterial color={hdr("#ff9a3c", 2.6)} toneMapped={false} />
      </instancedMesh>
    </>
  );
}

/**
 * The Meshy decor: a black-pearl shell by the scorecard (solid, see
 * PEARL_SHELL) and the copper shell cup on the card. Each is its own
 * AssetSlot, so a model that fails to load leaves the course and the
 * pearl's blocker standing.
 */
function MeshyDecor() {
  return (
    <>
      <AssetSlot>
        <Prop
          model="lagoon-links-pearl-obstacle"
          dir={meshyDir("lagoon-links-pearl-obstacle")}
          position={[PEARL_SHELL.x, 0, PEARL_SHELL.z]}
          width={PEARL_SHELL.width}
          depth={PEARL_SHELL.depth}
          height={PEARL_SHELL.height}
        />
      </AssetSlot>
      <AssetSlot>
        <Prop
          model="lagoon-links-shell-cup"
          dir={meshyDir("lagoon-links-shell-cup")}
          position={[SCORE_CUP.x, SCORE_CUP.y, SCORE_CUP.z]}
          width={SCORE_CUP.width}
          depth={SCORE_CUP.depth}
          height={SCORE_CUP.height}
        />
      </AssetSlot>
    </>
  );
}

/** The ball, the aim line and the camera for the hole in play. While a
 * round is on this holds the camera (`cameraHold`): behind the ball along the
 * aim, then above and south of it, following as it rolls. The putt replays the
 * simulation's recorded `frames` at `SAMPLE_RATE` per second; the audio tracker
 * reads the same frame index so sounds match the ball. */
function Play() {
  const calm = useReducedMotion();
  const camera = useThree((s) => s.camera);
  const ball = useRef<THREE.Mesh>(null);
  const aim = useRef<THREE.Group>(null);
  const audio = useRef<GolfAudioTracker | null>(null);

  useEffect(() => {
    const tracker = createGolfAudioTracker();
    audio.current = tracker;
    return () => {
      tracker.reset();
      audio.current = null;
      leaveCourse();
      if (cameraHold.by === "mini-golf") cameraHold.by = null;
    };
  }, []);

  useFrame((_, dt) => {
    const c = getCourse();
    const playing = c.phase !== "off";
    if (playing) cameraHold.by = "mini-golf";
    else if (cameraHold.by === "mini-golf") cameraHold.by = null;
    const i = holeIndex(c.round);
    // indexed reads (no destructuring, no holeToRoom tuple): nothing allocates per frame
    let bx = c.round.ball[0];
    let bz = c.round.ball[1];
    if (c.putt) {
      const elapsed = (performance.now() - c.since) / 1000;
      const k = Math.min(
        c.putt.frames.length - 1,
        Math.floor(elapsed * SAMPLE_RATE),
      );
      audio.current?.update(c.putt, k);
      const frame = c.putt.frames[k];
      bx = frame[0];
      bz = frame[1];
      if (k === c.putt.frames.length - 1 && elapsed * SAMPLE_RATE > k + 15) {
        settle();
      }
    } else {
      audio.current?.update(null, 0);
    }
    // holeToRoom(i, [bx, bz]) without the tuples
    const rx = HOLE_XS[i] + bx;
    const rz = TEE_Z + bz;
    // the sim snaps the ball to the cup's exact coordinates when it drops in,
    // so equality is deliberate; the ball then sits 6 cm lower, in the cup
    const holed = bx === HOLES[i].cup[0] && bz === HOLES[i].cup[1];
    const b = ball.current;
    if (b) {
      b.visible = playing;
      b.position.set(rx, BALL_RADIUS + 0.03 - (holed ? 0.06 : 0), rz);
    }
    const a = aim.current;
    if (a) {
      a.visible = c.phase === "aim" || c.phase === "power";
      a.position.set(rx, 0.04, rz);
      // the aim is clockwise from -z; three turns counter-clockwise from +z
      a.rotation.y = Math.PI - c.aim;
    }
    if (!playing) return;
    // `dir` is the unit aim in XZ (aim 0 points to -z, growing clockwise)
    const { eye, look } = scratch;
    const dirX = Math.sin(c.aim);
    const dirZ = -Math.cos(c.aim);
    if (c.phase === "rolling") {
      // rolling: a fixed high view south of the ball, looking slightly north
      eye.set(rx, 3.2, rz + 3.4);
      look.set(rx, 0, rz - 0.6);
    } else {
      // aiming: 2.4 m behind the ball along the aim, looking 2 m ahead
      eye.set(rx - dirX * 2.4, 1.6, rz - dirZ * 2.4);
      look.set(rx + dirX * 2, 0, rz + dirZ * 2);
    }
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * 4));
    camera.lookAt(look);
  });

  return (
    <>
      <mesh ref={ball} visible={false}>
        <sphereGeometry args={[BALL_RADIUS, 16, 12]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#9ad8ff"
          emissiveIntensity={0.4}
          roughness={0.3}
        />
      </mesh>
      <group ref={aim} visible={false}>
        <mesh position={[0, 0, 0.8]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.03, 1.4]} />
          <meshBasicMaterial
            color={hdr("#ffd84f", 2)}
            toneMapped={false}
            transparent
            opacity={0.85}
          />
        </mesh>
      </group>
    </>
  );
}

/**
 * Lagoon Links, out on Beachside's sand: three holes under the city's own sky by the
 * sea, curbed greens with rocks in the way, a red-and-white lighthouse
 * on the third whose lamp turns, a windmill, par signs, tiki torches, palms,
 * a bench and the starter's hut. Play a round of three: aim, time the power, putt.
 * `onPick` is the floor click handler (walk there).
 */
export function MiniGolf({ onPick }: { onPick: PickHandler }) {
  const dressing = useMemo(buildDressing, []);
  useEffect(() => () => disposeGroup(dressing), [dressing]);
  const fitout = useMemo(buildLinks, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  // the boardwalk's arcades and hotels, behind the course; the sea side is open
  // (a ring segment `arc` radians wide, buildings 60-130 m out)
  const skyline = useMemo(
    () =>
      distantSkyline(-0.3, {
        near: 60,
        far: 130,
        count: 30,
        low: 8,
        high: 36,
        arc: 1.2,
        seed: 17,
      }),
    [],
  );
  useEffect(() => () => skyline.dispose(), [skyline]);
  const night = useDaylight().neon > 0.55;
  return (
    <>
      <RoofSky
        skyline={skyline}
        windows={WINDOWS}
        streetY={-0.3}
        fog={[50, 200]}
        fill={0.9}
        sun={2.4}
      />
      <primitive object={fitout} />
      <Blades />
      <ShopSet
        model="garden_gnome"
        width={0.3}
        depth={0.3}
        height={0.6}
        at={[
          [HOLE_XS[1] - 1.2, 0, TEE_Z + 1.0, 0.6],
          [HOLE_XS[2] + 1.5, 0, TEE_Z - 7.5, -0.5],
        ]}
      />
      <ShopSet
        model="rubber_duck_toy"
        width={0.25}
        depth={0.25}
        height={0.25}
        at={[
          [BENCH[0] + 0.4, 0.46, BENCH[1], 0.4],
          [(HUT.x0 + HUT.x1) / 2 + 1.1, 1.38, HUT.z0 - 0.3, 2.7],
        ]}
      />
      <Floor
        width={26}
        depth={26}
        center={[-0.5, 1]}
        color="#f0d8b0"
        texture={{ id: "coast_sand_01", scale: 0.4 }}
        low={{ metalness: 0, roughness: 1 }}
        onPick={onPick}
      />
      <primitive object={dressing} />
      {/* the sea beyond the course, a moon's path across it */}
      <mesh position={[0, 0.01, -40]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[200, 54]} />
        <meshStandardMaterial
          color={night ? "#0b2a4a" : "#2a86b8"}
          emissive={night ? "#0a1a3a" : "#0a2a40"}
          roughness={0.15}
          metalness={0.4}
        />
      </mesh>
      <PortalPads room={ROOMS["mini-golf"]} color={TEAL} />
      {HOLES.map((_, i) => (
        <Green key={i} index={i} />
      ))}
      {/* each hole's number on a board by its tee */}
      {HOLE_XS.map((x, i) => (
        <NeonText
          key={x}
          text={String(i + 1)}
          color={TEAL}
          font={MARQUEE}
          width={0.9}
          k={3}
          position={[x - 1.2, 1.2, TEE_Z + 0.6]}
        />
      ))}
      <Torches />
      <MeshyDecor />
      <Play />
      {/* the bench and the starter's hut */}
      <mesh position={[BENCH[0], 0.42, BENCH[1]]} material={TEAK}>
        <boxGeometry args={[1.8, 0.08, 0.42]} />
      </mesh>
      <mesh position={[BENCH[0], 0.7, BENCH[1] + 0.22]} material={TEAK}>
        <boxGeometry args={[1.8, 0.4, 0.06]} />
      </mesh>
      <group position={[(HUT.x0 + HUT.x1) / 2, 0, (HUT.z0 + HUT.z1) / 2]}>
        <mesh position-y={1.1} material={BAMBOO}>
          <boxGeometry args={[HUT.x1 - HUT.x0, 2.2, HUT.z1 - HUT.z0]} />
        </mesh>
        <mesh position-y={2.45} rotation-y={Math.PI / 4} material={THATCH}>
          <coneGeometry args={[2.4, 0.9, 4]} />
        </mesh>
        <NeonText
          text="LAGOON LINKS"
          color={TEAL}
          font={MARQUEE}
          width={2.6}
          k={3}
          position={[0, 1.75, -(HUT.z1 - HUT.z0) / 2 - 0.02]}
          rotation-y={Math.PI}
        />
      </group>
      <Suspense fallback={null}>
        <Palm position={[-9.6, 0, 7.8]} />
        <Palm position={[8.6, 0, -6.6]} scale={1.1} />
      </Suspense>
      <MiniGolfNpcs />
    </>
  );
}
