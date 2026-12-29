// Seaside Stadium scene: the penalty end with goal, floodlights, stands and a
// scoreboard, plus the penalty shootout's keeper, ball and camera. Play ticks
// the `./stadium/session.ts` store each frame and holds the camera through
// `cameraHold` while a shootout runs. Layout (pitch, goal, spot, dugout) is
// `src/game/venues/outdoors/stadium.ts` and the kick rules are
// `src/game/minigames/penalty.ts`. Frame: x east, z south; the goal line is at
// z -8 (`GOAL`, 0.4 m beyond the pitch's north edge) and the penalty spot
// 11 m out toward +z. "Goal space" has its origin on the goal line's middle.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { playClick } from "../../../audio/worldSounds.ts";
import type { Look } from "../../../game/avatar/look.ts";
import {
  BAR_Y,
  goals,
  KICKS,
  POST_X,
} from "../../../game/minigames/penalty.ts";
import { ROOMS } from "../../../game/rooms.ts";
import {
  DUGOUT_X,
  GOAL,
  goalToRoom,
  PITCH,
  SPOT,
} from "../../../game/venues/outdoors/stadium.ts";
import { useDaylight } from "../../city/weather/daylight.ts";
import { useReducedMotion } from "../../motion.ts";
import { cameraHold } from "../../world/cameraHold.ts";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { Jumbotron } from "../shared/Jumbotron.tsx";
import { canvasTex } from "../shared/materials.ts";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Stands } from "../shared/Stands.tsx";
import { BANKS, buildStadium } from "./stadium/build.ts";
import { StadiumNpcs } from "./stadium/Npcs.tsx";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { distantSkyline, WINDOWS } from "../real/outdoor.ts";
import { RoofSky } from "../real/RoofSky.tsx";
import { Batch } from "../shared/batch.ts";
import { GLOSS, painted, poster } from "../shared/details.ts";
import { surface } from "../../city/worldTexture.ts";

/** Grass under the stands, beyond the walkable pitch. */
const OUTFIELD = surface("leafy_grass", {
  scale: 0.6,
  color: "#7ab87a",
  roughness: 1,
});
/** Blue plastic for the ad boards and the dugout bench. */
const SEAT_BLUE = surface("plastic", { scale: 1, color: "#2e7dff" });

/** Ad boards behind the goal (north) and along the east touchline, corner
 * flags, and a row of bottles and kit bags by the dugout, batched into one
 * group. */
function buildDressing() {
  const b = new Batch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (let k = 0; k < 9; k++) {
    const x = -10.4 + k * 2.6;
    b.add(box, SEAT_BLUE, {
      position: [x, 0.4, PITCH.z0 - 1.05],
      scale: [2.5, 0.8, 0.1],
    });
    poster(b, { x, y: 0.4, z: PITCH.z0 - 0.98 }, k, 2.3, 0.6);
  }
  for (let k = 0; k < 6; k++) {
    const z = -6 + k * 2.6;
    if (Math.abs(z) < 2.2) continue;
    b.add(box, SEAT_BLUE, {
      position: [PITCH.x1 + 1.05, 0.4, z],
      scale: [0.1, 0.8, 2.5],
    });
    poster(
      b,
      { x: PITCH.x1 + 0.98, y: 0.4, z, ry: -Math.PI / 2 },
      k + 3,
      2.3,
      0.6,
    );
  }
  // corner flags
  const pole = new THREE.CylinderGeometry(0.015, 0.015, 1.5, 6);
  const flag = new THREE.BoxGeometry(0.3, 0.2, 0.005);
  for (const x of [PITCH.x0, PITCH.x1])
    for (const z of [PITCH.z0, PITCH.z1]) {
      b.add(painted(pole, "#f8f8f8"), GLOSS, { position: [x, 0.75, z] });
      b.add(painted(flag, "#ff4fb3"), GLOSS, { position: [x + 0.15, 1.38, z] });
    }
  // water bottles and kit bags along the dugout bench
  const bottle = new THREE.CylinderGeometry(0.035, 0.035, 0.22, 8);
  for (let k = 0; k < 6; k++) {
    b.add(painted(bottle, k % 2 ? "#4fe3ff" : "#ffd84f"), GLOSS, {
      position: [DUGOUT_X - 0.35, 0.57, -1.4 + k * 0.55],
    });
    b.add(painted(box, k % 3 ? "#1a1a2a" : "#2e7dff"), GLOSS, {
      position: [DUGOUT_X - 0.1, 0.12, -1.2 + k * 0.5],
      scale: [0.3, 0.24, 0.4],
    });
  }
  return b.build();
}
import { directionAt, leave, penalties, tick } from "./stadium/session.ts";

/** The stadium's cyan: scoreboard accent and portal pads. */
const CYAN = "#4fe3ff";
/** Pitch width (x) and depth (z) in meters. */
const PITCH_W = PITCH.x1 - PITCH.x0;
const PITCH_D = PITCH.z1 - PITCH.z0;

/** The goalkeeper's look. */
const KEEPER_LOOK: Look = {
  skin: "#c48d68",
  hairStyle: "low-pony",
  hairColor: "#1b1014",
  lips: "lips-nude-pink-gloss",
  brows: "brows-sculpted-espresso",
  outfit: "tracksuit-y2k",
  outfitColor: "#ffb02e",
  shadow: "#ffb02e",
};

/** The pitch texture (24 px per meter): grass mown in 2 m stripes, the
 * six-yard and eighteen-yard boxes, the penalty spot and the arc. The goal
 * line itself falls 0.4 m beyond the texture's north edge, so only the box
 * sides show. */
function pitchTexture() {
  const px = 24;
  return canvasTex(PITCH_W * px, PITCH_D * px, (ctx) => {
    const w = PITCH_W * px;
    const h = PITCH_D * px;
    for (let z = 0; z < h; z += 2 * px) {
      ctx.fillStyle = (z / (2 * px)) % 2 ? "#2f8a3e" : "#3a9a48";
      ctx.fillRect(0, z, w, 2 * px);
    }
    const at = (x: number, z: number): [number, number] => [
      (x - PITCH.x0) * px,
      (z - PITCH.z0) * px,
    ];
    ctx.strokeStyle = "#f4f4f0";
    ctx.lineWidth = 3;
    // the goal line, the six-yard and the eighteen-yard boxes
    const [gx0, gz] = at(PITCH.x0, GOAL[1]);
    ctx.beginPath();
    ctx.moveTo(gx0, gz);
    ctx.lineTo(w, gz);
    ctx.stroke();
    for (const [half, depth] of [
      [9.16, 5.5],
      [20.16, 16.5],
    ]) {
      const [x0, z0] = at(GOAL[0] - half, GOAL[1]);
      ctx.strokeRect(x0, z0, half * 2 * px, depth * px);
    }
    const [sx, sz] = at(SPOT[0], SPOT[1]);
    ctx.fillStyle = "#f4f4f0";
    ctx.beginPath();
    ctx.arc(sx, sz, 4, 0, Math.PI * 2);
    ctx.fill();
    const [ax, az] = at(GOAL[0], GOAL[1] + 11);
    ctx.beginPath();
    ctx.arc(ax, az, 9.15 * px, 0.93, Math.PI - 0.93);
    ctx.stroke();
  });
}

/** The goal: white posts and bar, the net hung back from them (a wireframe
 * back, roof and two sides, 1.8 m deep at the back). */
function Goal() {
  const [x, z] = GOAL;
  const white = (
    <meshStandardMaterial color="#f8f8f8" roughness={0.3} metalness={0.2} />
  );
  return (
    <group position={[x, 0, z]}>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * POST_X, BAR_Y / 2, 0]}>
          <cylinderGeometry args={[0.06, 0.06, BAR_Y, 10]} />
          {white}
        </mesh>
      ))}
      <mesh position={[0, BAR_Y, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.06, 0.06, POST_X * 2 + 0.12, 10]} />
        {white}
      </mesh>
      {/* the net: back, roof and sides */}
      {(
        [
          [
            [0, BAR_Y / 2, -1.8],
            [POST_X * 2, BAR_Y],
            [0, 0, 0],
          ],
          [
            [0, BAR_Y, -0.9],
            [POST_X * 2, 1.8],
            [Math.PI / 2, 0, 0],
          ],
          [
            [-POST_X, BAR_Y / 2, -0.9],
            [1.8, BAR_Y],
            [0, Math.PI / 2, 0],
          ],
          [
            [POST_X, BAR_Y / 2, -0.9],
            [1.8, BAR_Y],
            [0, Math.PI / 2, 0],
          ],
        ] as const
      ).map(([p, size, r], i) => (
        <mesh key={i} position={[...p]} rotation={[...r]}>
          <planeGeometry args={[size[0], size[1], 24, 10]} />
          <meshBasicMaterial
            color="#ffffff"
            wireframe
            transparent
            opacity={0.35}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

/** The scoreboard over the end stand: goals scored and missed so far, and
 * which kick is next. */
function Board() {
  const s = penalties.use();
  const taken = s.game.results.length;
  return (
    <Jumbotron
      title="SEASIDE STADIUM"
      accent={CYAN}
      width={6}
      lines={
        s.phase === "off"
          ? ["PENALTIES", "STEP UP TO THE SPOT"]
          : [
              `${goals(s.game)} - ${taken - goals(s.game)}`,
              `KICK ${Math.min(taken + 1, KICKS)} OF ${KICKS}`,
            ]
      }
      position={[0, 9.5, GOAL[1] - 10]}
    />
  );
}

/** The keeper, the ball and the camera while you're taking kicks. Drives the
 * session clock (`tick`), claims the camera while a shootout runs and leaves
 * on unmount. */
function Play() {
  const calm = useReducedMotion();
  const camera = useThree((st) => st.camera);
  const keeper = useRef<THREE.Group>(null);
  const ball = useRef<THREE.Mesh>(null);
  // the kick whose boot sound already played (one click per kick)
  const heard = useRef<unknown>(null);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useEffect(
    () => () => {
      leave();
      if (cameraHold.by === "stadium") cameraHold.by = null;
    },
    [],
  );

  useFrame((_, dt) => {
    const now = performance.now();
    tick(now);
    const s = penalties.get();
    const playing = s.phase !== "off";
    // note: this also clears `by` every frame while no shootout is on
    cameraHold.by = playing ? "stadium" : null;
    const k = keeper.current;
    const b = ball.current;
    // seconds since the current phase began
    const elapsed = (now - s.since) / 1000;
    if (s.phase === "flying" && s.kick) {
      if (heard.current !== s.kick) {
        heard.current = s.kick;
        playClick();
      }
      // the flight is stored at 30 frames a second
      const i = Math.min(s.kick.frames.length - 1, Math.floor(elapsed * 30));
      const [x, y, z] = s.kick.frames[i];
      const [rx, rz] = goalToRoom([x, z]);
      if (b) {
        b.position.set(rx, 0.11 + y, rz);
        b.rotation.x -= dt * 14;
      }
      // the keeper leaves her line and dives the way she guessed
      if (k) {
        const t = calm
          ? 1
          : Math.min(1, Math.max(0, (elapsed - s.kick.dive.at) / 0.35));
        const { x: dx, y: dy } = s.kick.dive;
        k.position.set(
          GOAL[0] + dx * t * 0.9,
          Math.max(0, dy - 0.9) * t,
          GOAL[1] + 0.4,
        );
        k.rotation.z = -Math.sign(dx) * t * 1.25;
      }
    } else {
      if (b) b.position.set(SPOT[0], 0.11, SPOT[1]);
      if (k) {
        // bouncing on her toes on the line
        k.position.set(
          GOAL[0],
          calm ? 0 : Math.abs(Math.sin(now / 260)) * 0.06,
          GOAL[1] + 0.4,
        );
        k.rotation.z = 0;
      }
    }
    if (!playing) return;
    // behind the spot, looking at the goal; aiming swings the view a touch
    const sweep = s.phase === "aim" ? directionAt(now, s.since) : s.direction;
    eye.set(SPOT[0] - sweep * 0.6, 1.9, SPOT[1] + 4.2);
    look.set(GOAL[0] + sweep * 1.2, 1.1, GOAL[1]);
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * 3));
    camera.lookAt(look);
  });

  return (
    <>
      <group ref={keeper} position={[GOAL[0], 0, GOAL[1] + 0.4]}>
        <CrowdFigure look={KEEPER_LOOK} seed={160} />
      </group>
      <mesh ref={ball} position={[SPOT[0], 0.11, SPOT[1]]}>
        <icosahedronGeometry args={[0.11, 1]} />
        <meshStandardMaterial color="#f8f8f8" roughness={0.5} flatShading />
      </mesh>
    </>
  );
}

/**
 * Seaside Stadium, the football ground on the Fairground forecourt: the
 * penalty end under floodlights and the stars, a goal with its net, stands
 * packed round three sides and a scoreboard over the end. Take five
 * penalties against the keeper. `onPick` is the floor-click handler.
 */
export function Stadium({ onPick }: { onPick: PickHandler }) {
  const grass = useMemo(pitchTexture, []);
  const dressing = useMemo(buildDressing, []);
  const fitout = useMemo(buildStadium, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  const skyline = useMemo(
    () =>
      distantSkyline(-0.3, { near: 80, far: 180, low: 14, high: 55, seed: 37 }),
    [],
  );
  useEffect(() => () => skyline.dispose(), [skyline]);
  // under the floods after dark (the lamp is mounted only at night)
  const night = useDaylight().neon > 0.55;
  return (
    <>
      <RoofSky
        skyline={skyline}
        windows={WINDOWS}
        streetY={-0.3}
        fog={[60, 240]}
        fill={0.9}
        sun={2.6}
      />
      {night && (
        <pointLight
          position={[0, 14, -2]}
          color="#f4f8ff"
          intensity={10}
          distance={34}
        />
      )}
      <primitive object={fitout} />
      <Floor
        width={PITCH_W}
        depth={PITCH_D}
        center={[(PITCH.x0 + PITCH.x1) / 2, (PITCH.z0 + PITCH.z1) / 2]}
        color="#ffffff"
        map={grass}
        texture={{ id: "leafy_grass", scale: 0.5 }}
        matte
        roughness={0.95}
        onPick={onPick}
      />
      {/* grass beyond the walkable pitch, under the stands */}
      <mesh
        position={[0, -0.01, 0]}
        rotation-x={-Math.PI / 2}
        material={OUTFIELD}
      >
        <planeGeometry args={[60, 60]} />
      </mesh>
      <primitive object={dressing} />
      <PortalPads room={ROOMS.stadium} color={CYAN} />
      <Goal />
      <Stands banks={BANKS} fill={0.55} seed={7} />
      <Board />
      {/* the dugout's bench, under a perspex roof */}
      <mesh position={[DUGOUT_X - 0.35, 0.42, 0]} material={SEAT_BLUE}>
        <boxGeometry args={[0.45, 0.08, 3.4]} />
      </mesh>
      <mesh position={[DUGOUT_X - 0.4, 2, 0]}>
        <boxGeometry args={[1, 0.06, 3.8]} />
        <meshStandardMaterial color="#cfe8ff" transparent opacity={0.4} />
      </mesh>
      <Play />
      <StadiumNpcs />
    </>
  );
}
