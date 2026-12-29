// The Driving Range room: tee bays, a target field and ringed greens, with
// the shots handled in `range/session.ts`. Mounted by the room switch in
// `src/client/rooms/`; rules are in `src/game/minigames/drivingRange.ts` and
// `src/game/venues/outdoors/golfRange.ts`. Frame: the deck and tee bays are in
// the room's x -8.5..8.5, z -1.2..6 box (+z south, toward the player's back);
// the range stretches north (-z) from the tee at z -2. "Range space" in the
// game code is x across, z downrange; `rangeToRoom` maps it to room space.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { playClick } from "../../../audio/worldSounds.ts";
import {
  BAY_XS,
  BENCH_Z,
  FLOOR_BOUNDS,
  rangeToRoom,
  TEE,
} from "../../../game/minigames/drivingRange.ts";
import { RINGS, TARGETS } from "../../../game/venues/outdoors/golfRange.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { useReducedMotion } from "../../motion.ts";
import { cameraHold } from "../../world/cameraHold.ts";
import { buildRange, fairwayTexture } from "./range/build.ts";
import { RangeNpcs } from "./range/Npcs.tsx";
import { leave, range, tick } from "./range/session.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { distantSkyline, WINDOWS } from "../real/outdoor.ts";
import { RoofSky } from "../real/RoofSky.tsx";
import { Batch } from "../shared/batch.ts";
import { GLOSS, painted, plant, poster } from "../shared/details.ts";
import { surface } from "../../city/worldTexture.ts";

// turf mats, painted steel bays, teak benches (the mown range is in build.ts)
// shared materials; the textures are not disposed on unmount
const TURF = surface("leafy_grass", { scale: 3, color: "#7ad87a" });
const STEEL = surface("painted_metal_shutter", {
  scale: 1,
  color: "#6a5a90",
  metalness: 0.4,
  roughness: 0.6,
});
const TEAK = surface("wood_veneer", { scale: 1.5, color: "#b07a4a" });

/** Static dressing batched into one group: a bucket of balls at every bay, a bag stand, club racks and posters. */
function buildDressing() {
  const b = new Batch();
  const bucket = new THREE.CylinderGeometry(0.16, 0.12, 0.26, 12);
  const ball = new THREE.SphereGeometry(0.03, 6, 4);
  const club = new THREE.CylinderGeometry(0.008, 0.008, 1, 5);
  const head = new THREE.BoxGeometry(0.07, 0.05, 0.03);
  BAY_XS.forEach((x, i) => {
    // the bucket stands just right of the bay center and behind the tee
    const bx = x + 0.55;
    const bz = TEE[1] + 0.9;
    b.add(painted(bucket, i % 2 ? "#ff4fb3" : LIME), GLOSS, {
      position: [bx, 0.13, bz],
    });
    for (let k = 0; k < 9; k++)
      b.add(painted(ball, "#f8f8f4"), GLOSS, {
        position: [
          bx + ((k % 3) - 1) * 0.07,
          0.27 + (k > 5 ? 0.03 : 0),
          bz + (Math.floor(k / 3) - 1) * 0.07,
        ],
      });
  });
  // a rack of clubs leaning on the back of each bench
  for (const x of [-4, 4])
    for (let k = 0; k < 5; k++) {
      const cx = x - 1 + k * 0.5;
      b.add(painted(club, "#c8c8d4"), GLOSS, {
        position: [cx, 0.55, BENCH_Z + 0.32],
        rotation: [0.15, 0, 0],
      });
      b.add(painted(head, k % 2 ? "#2a2a34" : "#c8c8d4"), GLOSS, {
        position: [cx, 0.06, BENCH_Z + 0.25],
      });
    }
  for (const [x, d] of [
    [-5.6, 3],
    [5.6, 5],
  ] as const)
    poster(b, { x, y: 1.8, z: FLOOR_BOUNDS.z1 - 0.05, ry: Math.PI }, d, 0.8, 1);
  plant(b, { x: -8, z: 5.5 }, 1.4);
  plant(b, { x: 8, z: 5.5 }, 1.4);
  plant(b, { x: -8, z: -0.8 }, 1.2);
  plant(b, { x: 8, z: -0.8 }, 1.2);
  return b.build();
}
import { hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";

/** The range's neon lime: sign, roof edge, portal pads and a bucket color. */
const LIME = "#7dff6b";
/** Deck width (x), depth (z) and its center z, in meters. */
const W = FLOOR_BOUNDS.x1 - FLOOR_BOUNDS.x0;
const D = FLOOR_BOUNDS.z1 - FLOOR_BOUNDS.z0;
const CZ = (FLOOR_BOUNDS.z0 + FLOOR_BOUNDS.z1) / 2;

/** The four target greens out on the range, each ringed in its own neon
 * (one ring per scoring band in `RINGS`) with a flagpole and pennant. The
 * distance boards are part of the fit-out (`./range/build.ts`). */
function Targets() {
  return (
    <>
      {TARGETS.map((t) => {
        const [x, z] = rangeToRoom(t.at);
        return (
          <group key={t.at[1]} position={[x, 0.02, z]}>
            <mesh rotation-x={-Math.PI / 2}>
              <circleGeometry args={[RINGS[2].r, 40]} />
              <meshStandardMaterial color="#3aa84e" roughness={0.9} />
            </mesh>
            {RINGS.map((ring) => (
              <mesh key={ring.r} position-y={0.02} rotation-x={-Math.PI / 2}>
                <ringGeometry args={[ring.r - 0.25, ring.r, 48]} />
                <meshBasicMaterial color={hdr(t.color, 2)} toneMapped={false} />
              </mesh>
            ))}
            <mesh position-y={1.5}>
              <cylinderGeometry args={[0.05, 0.05, 3, 6]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0.5, 2.7, 0]}>
              <planeGeometry args={[1, 0.6]} />
              <meshBasicMaterial
                color={hdr(t.color, 1.6)}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

/** The ball's flight and the camera behind it as it goes. Drives the shot
 * session clock each frame (`tick`), claims the camera while a bucket is
 * running and leaves the session on unmount. */
function Shot() {
  const calm = useReducedMotion();
  const camera = useThree((st) => st.camera);
  const ball = useRef<THREE.Mesh>(null);
  // the shot whose strike sound already played, so it plays once per shot
  const heard = useRef<unknown>(null);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  useEffect(
    () => () => {
      leave();
      if (cameraHold.by === "driving-range") cameraHold.by = null;
    },
    [],
  );
  useFrame((_, dt) => {
    const now = performance.now();
    tick(now);
    const s = range.get();
    // note: this also clears `by` every frame while the phase is off
    cameraHold.by = s.phase !== "off" ? "driving-range" : null;
    const b = ball.current;
    if (!b) return;
    if (s.phase === "flying" && s.shot) {
      if (heard.current !== s.shot) {
        heard.current = s.shot;
        playClick();
      }
      // the flight is stored at 30 frames a second
      const i = Math.min(
        s.shot.frames.length - 1,
        Math.floor(((now - s.since) / 1000) * 30),
      );
      const [x, y, z] = s.shot.frames[i];
      const [rx, rz] = rangeToRoom([x, z]);
      b.position.set(rx, 0.05 + y, rz);
      // ride behind the ball (22 m south of it), high, to watch it land
      eye.set(rx * 0.6, 6 + y * 0.4, rz + 22);
      look.set(rx, y * 0.5, rz - 10);
    } else {
      // idle: the ball waits on the tee; the camera looks down the range
      b.position.set(TEE[0], 0.05, TEE[1]);
      eye.set(TEE[0] + 1.2, 2.2, TEE[1] + 4.2);
      look.set(TEE[0], 1, TEE[1] - 40);
    }
    if (s.phase === "off") return;
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * 2.5));
    camera.lookAt(look);
  });
  return (
    <mesh ref={ball}>
      <sphereGeometry args={[0.05, 12, 8]} />
      <meshBasicMaterial color={hdr("#ffffff", 1.6)} toneMapped={false} />
    </mesh>
  );
}

/**
 * Skyline Driving Range on Gallery Row: a deck of tee bays under a neon
 * sign, looking out over a floodlit range of target greens ringed in neon,
 * distance boards out to two hundred meters, and the city's towers lit up
 * beyond. Hit a bucket of ten at the greens. `onPick` is the floor-click
 * handler.
 */
export function DrivingRange({ onPick }: { onPick: PickHandler }) {
  const dressing = useMemo(buildDressing, []);
  // the deck fit-out: roof, rails, distance boards, bunkers (freed on unmount)
  const fitout = useMemo(buildRange, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  const fairway = useMemo(fairwayTexture, []);
  useEffect(() => () => fairway.dispose(), [fairway]);
  // the towers beyond the range, far off
  const skyline = useMemo(
    () =>
      distantSkyline(-0.3, {
        near: 300,
        far: 460,
        count: 36,
        low: 30,
        high: 120,
        arc: 0.9,
        seed: 23,
      }),
    [],
  );
  useEffect(() => () => skyline.dispose(), [skyline]);
  return (
    <>
      <RoofSky
        skyline={skyline}
        windows={WINDOWS}
        streetY={-0.3}
        fog={[120, 520]}
        fill={0.8}
        sun={2.4}
      />
      <primitive object={fitout} />
      <Floor
        width={W}
        depth={D}
        center={[0, CZ]}
        color="#9a8a78"
        texture={{ id: "dark_wooden_planks", scale: 0.5 }}
        matte
        roughness={0.8}
        onPick={onPick}
      />
      {/* the range itself, stretching away into the night */}
      <mesh position={[0, -0.02, TEE[1] - 130]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[160, 260]} />
        <meshStandardMaterial map={fairway} roughness={1} />
      </mesh>
      <primitive object={dressing} />
      <PortalPads room={ROOMS["driving-range"]} color={LIME} />
      {/* the tee mats, one per bay, and the steel dividers between the bays
          (at the mid-points of the 3 m bay spacing) */}
      {BAY_XS.map((x) => (
        <mesh
          key={x}
          position={[x, 0.02, TEE[1]]}
          rotation-x={-Math.PI / 2}
          material={TURF}
        >
          <planeGeometry args={[1.6, 1.6]} />
        </mesh>
      ))}
      {[-4.5, -1.5, 1.5, 4.5].map((x) => (
        <mesh key={x} position={[x, 1, TEE[1] + 0.8]} material={STEEL}>
          <boxGeometry args={[0.15, 2, 1.8]} />
        </mesh>
      ))}
      {/* the front edge of the roof over the bays (the roof itself is in
          ./range/build.ts), a neon strip at z0 */}
      <mesh position={[0, 3.05, FLOOR_BOUNDS.z0 - 0.4]}>
        <boxGeometry args={[W + 1, 0.06, 0.06]} />
        <meshBasicMaterial color={hdr(LIME, 2.4)} toneMapped={false} />
      </mesh>
      <NeonText
        text="SKYLINE RANGE"
        color={LIME}
        font={MARQUEE}
        width={5}
        k={3.4}
        position={[0, 2.6, FLOOR_BOUNDS.z1 - 0.02]}
        rotation-y={Math.PI}
      />
      {[-4, 4].map((x) => (
        <mesh key={x} position={[x, 0.42, BENCH_Z]} material={TEAK}>
          <boxGeometry args={[2.8, 0.08, 0.42]} />
        </mesh>
      ))}
      <Targets />
      <RangeNpcs />
      <Shot />
    </>
  );
}
