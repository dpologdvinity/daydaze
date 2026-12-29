// The Gridiron football field: field texture, goalposts, scoreboard and the
// field-goal kick animation with its follow camera. Goal and field coordinates
// come from `src/game/minigames/gridiron.ts` and are mapped to room space with
// `fieldToRoom`; kick physics and scoring are `src/game/minigames/fieldGoal.ts`
// and the session `./gridiron/session.ts`. Frame: the end zone and goalposts
// are at the north (-z); the goal line is at z -9 (`GOAL`), and field space has
// its origin on the goal line's middle with kicks measured out toward +z.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { playClick } from "../../../audio/worldSounds.ts";
import {
  CROSSBAR_Y,
  made,
  UPRIGHT_TOP,
  UPRIGHT_X,
} from "../../../game/minigames/fieldGoal.ts";
import {
  BENCH_X,
  fieldToRoom,
  GOAL,
} from "../../../game/minigames/gridiron.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { useReducedMotion } from "../../motion.ts";
import { cameraHold } from "../../world/cameraHold.ts";
import { BANKS, buildGridiron, SCOREBOARD_Z } from "./gridiron/build.ts";
import { GridironNpcs } from "./gridiron/Npcs.tsx";
import { current, fieldGoals, leave, tick } from "./gridiron/session.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { distantSkyline, WINDOWS } from "../real/outdoor.ts";
import { RoofSky } from "../real/RoofSky.tsx";
import { Batch } from "../shared/batch.ts";
import { GLOSS, painted, poster } from "../shared/details.ts";
import { surface } from "../../city/worldTexture.ts";

/** Pink plastic for the sideline bench. */
const BENCH = surface("plastic", { scale: 1, color: "#c2185b" });

/** A sports-drink cooler table, footballs and helmets by the bench (east
 * sideline), and ad boards along the west sideline, batched into one group. */
function buildDressing() {
  const b = new Batch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.SphereGeometry(0.1, 10, 8);
  const helmet = new THREE.SphereGeometry(
    0.14,
    12,
    8,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.6,
  );
  const cooler = new THREE.CylinderGeometry(0.18, 0.18, 0.45, 12);
  b.add(painted(box, "#e8e8f0"), GLOSS, {
    position: [BENCH_X + 0.3, 0.4, 3.2],
    scale: [0.6, 0.04, 1.2],
  });
  for (const z of [2.9, 3.5])
    b.add(painted(cooler, "#ff8a3d"), GLOSS, {
      position: [BENCH_X + 0.3, 0.65, z],
    });
  for (let k = 0; k < 4; k++) {
    b.add(painted(helmet, k % 2 ? GOLD : "#c2185b"), GLOSS, {
      position: [BENCH_X + 0.1, 0.02, -1.2 + k * 0.6],
    });
    b.add(painted(ball, "#7a3a14"), GLOSS, {
      position: [BENCH_X - 0.15, 0.07, -1 + k * 0.6],
      scale: [1, 1, 1.6],
    });
  }
  for (let k = 0; k < 6; k++) {
    const z = -6 + k * 2.8;
    b.add(painted(box, "#141020"), GLOSS, {
      position: [-FIELD_EDGE, 0.4, z],
      scale: [0.1, 0.8, 2.6],
    });
    poster(
      b,
      { x: -FIELD_EDGE + 0.07, y: 0.4, z, ry: Math.PI / 2 },
      k + 1,
      2.4,
      0.6,
    );
  }
  return b.build();
}
/** x (west) of the ad-board wall, in meters. */
const FIELD_EDGE = 11;
import { Jumbotron } from "../shared/Jumbotron.tsx";
import { canvasTex, hdr } from "../shared/materials.ts";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Stands } from "../shared/Stands.tsx";

/** Goalpost and sign yellow. */
const GOLD = "#ffd84f";
/** The painted pitch's width (x) and depth (z) in meters. The painted
 * sidelines are 48.8 m apart, wider than the 20 m walkable `FIELD`. */
const PITCH_W = 60;
const PITCH_D = 70;

/** The field texture (12 px per meter): the pink DAYDAZE end zone across the
 * top (10 m deep), sidelines, a hash mark per yard either side of the middle,
 * a line every five yards and numbers every ten. Yard lines are measured from
 * the goal line (0.9144 m per yard). */
function fieldTexture() {
  const px = 12;
  return canvasTex(PITCH_W * px, PITCH_D * px, (ctx) => {
    const w = PITCH_W * px;
    const h = PITCH_D * px;
    ctx.fillStyle = "#2f8a3e";
    ctx.fillRect(0, 0, w, h);
    // the field runs towards the goal at the top of the texture
    const goalZ = 10 * px;
    ctx.fillStyle = "#c2185b";
    ctx.fillRect(0, 0, w, goalZ);
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${5 * px}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("DAYDAZE", w / 2, goalZ - 3 * px);
    ctx.strokeStyle = "#f4f4f0";
    ctx.lineWidth = 3;
    // sidelines, 48.8 m apart, and a hash mark every yard
    for (const sx of [-24.4, 24.4]) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + sx * px, goalZ);
      ctx.lineTo(w / 2 + sx * px, h);
      ctx.stroke();
    }
    for (let yd = 1; yd < 60; yd++)
      for (const hx of [-3.1, 3.1]) {
        const z = goalZ + yd * 0.9144 * px;
        ctx.beginPath();
        ctx.moveTo(w / 2 + (hx - 0.3) * px, z);
        ctx.lineTo(w / 2 + (hx + 0.3) * px, z);
        ctx.stroke();
      }
    for (let yd = 0; yd <= 60; yd += 5) {
      const z = goalZ + yd * 0.9144 * px;
      ctx.beginPath();
      ctx.moveTo(0, z);
      ctx.lineTo(w, z);
      ctx.stroke();
      if (yd && yd % 10 === 0) {
        ctx.fillStyle = "#f4f4f0";
        ctx.font = `800 ${3 * px}px sans-serif`;
        ctx.fillText(String(yd), w * 0.18, z + px);
        ctx.fillText(String(yd), w * 0.82, z + px);
      }
    }
  });
}

/** The yellow goalposts: a post up from the end line, the crossbar and two
 * tall uprights. */
function Goalposts() {
  const gold = (
    <meshStandardMaterial
      color={GOLD}
      emissive={GOLD}
      emissiveIntensity={0.3}
      metalness={0.4}
      roughness={0.35}
    />
  );
  return (
    <group position={[GOAL[0], 0, GOAL[1] - 2]}>
      <mesh position-y={CROSSBAR_Y / 2}>
        <cylinderGeometry args={[0.1, 0.12, CROSSBAR_Y, 10]} />
        {gold}
      </mesh>
      <mesh position={[0, CROSSBAR_Y, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.08, 0.08, UPRIGHT_X * 2, 10]} />
        {gold}
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * UPRIGHT_X, (CROSSBAR_Y + UPRIGHT_TOP) / 2, 0]}
        >
          <cylinderGeometry args={[0.06, 0.06, UPRIGHT_TOP - CROSSBAR_Y, 10]} />
          {gold}
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * UPRIGHT_X, UPRIGHT_TOP + 0.3, 0]}>
          <planeGeometry args={[0.15, 0.6]} />
          <meshBasicMaterial
            color={hdr("#ff2f4f", 1.6)}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/** The hanging scoreboard: made kicks and the current kick distance in yards
 * (the game works in meters). */
function Board() {
  const s = fieldGoals.use();
  const { distance } = current();
  return (
    <Jumbotron
      title="THE GRIDIRON"
      accent={GOLD}
      width={6}
      lines={
        s.phase === "off"
          ? ["FIELD GOALS", "STEP UP"]
          : [
              `${made(s.series)} GOOD`,
              s.phase === "over"
                ? "FINAL"
                : `${Math.round(distance * 1.094)} YARDS`,
            ]
      }
      position={[0, 12, SCOREBOARD_Z]}
    />
  );
}

/** The ball on its tee, its flight, and the camera behind the kick. Drives
 * the session clock (`tick`), claims the camera while a series runs and
 * leaves on unmount. */
function Kick() {
  const calm = useReducedMotion();
  const camera = useThree((st) => st.camera);
  const ball = useRef<THREE.Mesh>(null);
  // the kick whose boot sound already played (one click per kick)
  const heard = useRef<unknown>(null);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  useEffect(
    () => () => {
      leave();
      if (cameraHold.by === "gridiron") cameraHold.by = null;
    },
    [],
  );
  useFrame((_, dt) => {
    const now = performance.now();
    tick(now);
    const s = fieldGoals.get();
    // note: this also clears `by` every frame while no series is on
    cameraHold.by = s.phase !== "off" ? "gridiron" : null;
    const b = ball.current;
    const { distance } = current();
    // the tee for the current kick, `distance` meters out from the goal line
    const [tx, tz] = fieldToRoom([0, distance]);
    if (b) {
      if (s.phase === "flying" && s.kick) {
        if (heard.current !== s.kick) {
          heard.current = s.kick;
          playClick();
        }
        // the flight is stored at 30 frames a second
        const i = Math.min(
          s.kick.frames.length - 1,
          Math.floor(((now - s.since) / 1000) * 30),
        );
        const [x, y, z] = s.kick.frames[i];
        const [rx, rz] = fieldToRoom([x, z]);
        b.position.set(rx, 0.2 + y, rz);
        if (!calm) b.rotation.x -= dt * 12;
      } else {
        b.position.set(tx, 0.2, tz);
        b.rotation.set(0.3, 0, 0);
      }
    }
    if (s.phase === "off") return;
    // the camera sits 7 m behind the ball (or the tee) on the center line
    const follow = s.phase === "flying" && b ? b.position.z + 7 : tz + 7;
    eye.set(0, 2.6, follow);
    look.set(0, 2.2, GOAL[1] - 2);
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * 3));
    camera.lookAt(look);
  });
  return (
    <mesh ref={ball} scale={[0.11, 0.11, 0.18]}>
      <sphereGeometry args={[1, 16, 12]} />
      <meshStandardMaterial color="#7a3a14" roughness={0.6} />
    </mesh>
  );
}

/**
 * The Gridiron on the Fairground forecourt: a floodlit American football
 * field under the stars, its pink end zone painted DAYDAZE, yellow
 * goalposts, packed stands and a scoreboard. Kick five field goals, each
 * from further out with a crosswind to aim into. `onPick` is the
 * floor-click handler.
 */
export function Gridiron({ onPick }: { onPick: PickHandler }) {
  const turf = useMemo(fieldTexture, []);
  const dressing = useMemo(buildDressing, []);
  const fitout = useMemo(buildGridiron, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  const skyline = useMemo(
    () =>
      distantSkyline(-0.3, { near: 90, far: 200, low: 14, high: 50, seed: 29 }),
    [],
  );
  useEffect(() => () => skyline.dispose(), [skyline]);
  return (
    <>
      <RoofSky
        skyline={skyline}
        windows={WINDOWS}
        streetY={-0.3}
        fog={[70, 280]}
        fill={0.9}
        sun={2.6}
      />
      <primitive object={fitout} />
      <Floor
        width={PITCH_W}
        depth={PITCH_D}
        center={[0, GOAL[1] - 10 + PITCH_D / 2]}
        color="#ffffff"
        map={turf}
        texture={{ id: "leafy_grass", scale: 0.5 }}
        matte
        roughness={0.95}
        onPick={onPick}
      />
      <primitive object={dressing} />
      <PortalPads room={ROOMS.gridiron} color={GOLD} />
      <Goalposts />
      <Stands banks={BANKS} fill={0.4} seed={13} />
      <Board />
      <mesh position={[BENCH_X + 0.35, 0.42, 0.5]} material={BENCH}>
        <boxGeometry args={[0.45, 0.08, 3.6]} />
      </mesh>
      <GridironNpcs />
      <Kick />
    </>
  );
}
