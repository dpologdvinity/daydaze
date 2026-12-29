// The Courtside Club tennis room: the clay court texture, member stands and
// the animated rally against the club pro, with the camera following the point.
// Scoring and court sides come from `src/game/minigames/tennis.ts`; the court
// layout is `src/game/venues/outdoors/courtside.ts`, the session
// `./courtside/session.ts` and the sounds `src/audio/tennisAudio.ts`. Frame:
// the net runs along x at z 0, you stand at the south baseline (z +12.5) and
// the pro at the north (z -12.5); sidelines run along z.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  BOUNCE_FRACTION,
  newTennisAudioState,
  playTennisCue,
  resetTennisAudio,
  stepTennisAudio,
  type TennisAudioSnapshot,
} from "../../../audio/tennisAudio.ts";
import {
  BENCH_X,
  COURT,
  FLOOR_BOUNDS,
  PRO,
  YOU,
} from "../../../game/venues/outdoors/courtside.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { sideOf } from "../../../game/minigames/tennis.ts";
import { useReducedMotion } from "../../motion.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { placePlayer } from "../../world/PlayerController.tsx";
import { cameraHold } from "../../world/cameraHold.ts";
import { CourtsideNpcs } from "./courtside/Npcs.tsx";
import { leave, OUTGOING, tennis, tick } from "./courtside/session.ts";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { buildCourtside } from "./courtside/build.ts";
import { disposeGroup } from "../shops/food/real/kit.ts";
import { ShopSet } from "../real/ShopSet.tsx";
import { Batch } from "../shared/batch.ts";
import { GLOSS, painted, plant } from "../shared/details.ts";
import { surface } from "../../city/worldTexture.ts";

/** Teak for the umpire's chair and the benches. */
const TEAK = surface("wood_veneer", { scale: 1.5, color: "#c89a6a" });

/** The umpire's chair at the net (east side), a ball hopper, towels and water
 * by the bench, and planters at the corners, batched into one group. */
function buildDressing() {
  const b = new Batch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const leg = new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6);
  // the chair stands 1.3 m outside the doubles sideline, at the net
  const ux = COURT.doubles + 1.3;
  for (const dx of [-0.25, 0.25])
    for (const dz of [-0.25, 0.25])
      b.add(painted(leg, "#e8e8f0"), GLOSS, {
        position: [ux + dx, 1.2, dz],
        rotation: [dz * 0.2, 0, -dx * 0.2],
      });
  b.add(box, TEAK, { position: [ux, 2.45, 0], scale: [0.55, 0.06, 0.55] });
  b.add(box, TEAK, {
    position: [ux + 0.25, 2.75, 0],
    scale: [0.05, 0.6, 0.55],
  });
  for (let k = 0; k < 7; k++)
    b.add(box, TEAK, {
      position: [ux - 0.35, 0.3 + k * 0.32, 0],
      scale: [0.05, 0.03, 0.4],
    });
  // a wire hopper of balls
  const ball = new THREE.SphereGeometry(0.034, 8, 6);
  for (let k = 0; k < 16; k++)
    b.add(painted(ball, LIME), GLOSS, {
      position: [
        BENCH_X - 0.6 + (k % 4) * 0.07,
        0.75 + Math.floor(k / 8) * 0.06,
        4.4 + (Math.floor(k / 4) % 2) * 0.07,
      ],
    });
  b.add(
    painted(
      new THREE.CylinderGeometry(0.16, 0.12, 0.7, 10, 1, true),
      "#3a3a48",
    ),
    GLOSS,
    {
      position: [BENCH_X - 0.5, 0.4, 4.43],
    },
  );
  for (let k = 0; k < 4; k++) {
    b.add(painted(box, k % 2 ? "#ff4fb3" : "#f4f4f0"), GLOSS, {
      position: [BENCH_X + 0.15, 0.47, 5 + k * 0.9],
      scale: [0.35, 0.02, 0.3],
    });
    b.add(
      painted(
        new THREE.CylinderGeometry(0.035, 0.035, 0.22, 8),
        k % 2 ? LIME : "#4fe3ff",
      ),
      GLOSS,
      {
        position: [BENCH_X + 0.15, 0.57, 5.4 + k * 0.9],
      },
    );
  }
  for (const sx of [-1, 1])
    for (const z of [FLOOR_BOUNDS.z0 + 0.6, FLOOR_BOUNDS.z1 - 0.6])
      plant(b, { x: sx * 8.4, z }, 1.5);
  return b.build();
}
import { canvasTex, hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Stands, type Bank } from "../shared/Stands.tsx";

/** Tennis-ball lime: ball, sign, balls in the hopper, portal pads. */
const LIME = "#c6ff4f";
/** Floor width (x), depth (z) and center z, in meters. */
const W = FLOOR_BOUNDS.x1 - FLOOR_BOUNDS.x0;
const D = FLOOR_BOUNDS.z1 - FLOOR_BOUNDS.z0;
const CZ = (FLOOR_BOUNDS.z0 + FLOOR_BOUNDS.z1) / 2;

/** The member stand: one bank of six rows, 22 m long, down the west side
 * (yaw a quarter turn, so it faces east, onto the court). */
const BANKS: readonly Bank[] = [
  { at: [FLOOR_BOUNDS.x0 - 0.5, 0], yaw: Math.PI / 2, length: 22, rows: 6 },
];

/** The club pro's look. */
const PRO_LOOK: Look = {
  skin: "#633c29",
  hairStyle: "top-knot",
  hairColor: "#1b1014",
  lips: "lips-nude-pink-gloss",
  brows: "brows-sculpted-espresso",
  outfit: "baby-tee-mini",
  outfitColor: "#e8e2ff",
  shadow: "#3fe0d0",
};

/** The clay court texture (24 px per meter): lighter red inside the doubles
 * lines and baselines, a darker apron round it, drag-brush stripes, and the
 * white lines (singles and doubles sidelines, baselines, service lines at
 * +-6.4 m from the net and the center service line). */
function courtTexture() {
  const px = 24;
  return canvasTex(W * px, D * px, (ctx) => {
    const x = (m: number) => (m - FLOOR_BOUNDS.x0) * px;
    const z = (m: number) => (m - FLOOR_BOUNDS.z0) * px;
    ctx.fillStyle = "#a24c2c";
    ctx.fillRect(0, 0, W * px, D * px);
    ctx.fillStyle = "#b85a36";
    ctx.fillRect(
      x(-COURT.doubles),
      z(-COURT.baseline),
      COURT.doubles * 2 * px,
      COURT.baseline * 2 * px,
    );
    // drag-brush stripes, a darker pass every meter
    ctx.fillStyle = "rgba(90,30,10,0.07)";
    for (let m = 0; m < D; m += 1) ctx.fillRect(0, m * px, W * px, 0.5 * px);
    ctx.strokeStyle = "#f4f4f0";
    ctx.lineWidth = 0.05 * px;
    const line = (x0: number, z0: number, x1: number, z1: number) => {
      ctx.beginPath();
      ctx.moveTo(x(x0), z(z0));
      ctx.lineTo(x(x1), z(z1));
      ctx.stroke();
    };
    for (const side of [-1, 1]) {
      line(
        side * COURT.doubles,
        -COURT.baseline,
        side * COURT.doubles,
        COURT.baseline,
      );
      line(
        side * COURT.half,
        -COURT.baseline,
        side * COURT.half,
        COURT.baseline,
      );
      line(
        -COURT.doubles,
        side * COURT.baseline,
        COURT.doubles,
        side * COURT.baseline,
      );
      line(-COURT.half, side * 6.4, COURT.half, side * 6.4);
    }
    line(0, -6.4, 0, 6.4);
  });
}

/** Where the ball is `f` (0..1) of the way from `from` to `to` (the two
 * players' feet): up over the net, a bounce at `BOUNCE_FRACTION`, then up to
 * the hitter's racket. `f` above 1 keeps falling past the receiver. Writes
 * into and returns `out` (no allocation). */
function arc(
  from: THREE.Vector3,
  to: THREE.Vector3,
  f: number,
  out: THREE.Vector3,
) {
  out.lerpVectors(from, to, f);
  out.y =
    f < BOUNCE_FRACTION
      ? 1 +
        (0.05 - 1) * (f / BOUNCE_FRACTION) +
        Math.sin((f / BOUNCE_FRACTION) * Math.PI) * 1.7
      : 0.05 +
        Math.sin(
          ((f - BOUNCE_FRACTION) / (1 - BOUNCE_FRACTION)) * (Math.PI / 2),
        ) *
          0.95;
  return out;
}

/** The rally: the ball, the pro chasing it along her baseline, you at
 * yours, and the camera over your shoulder. Also drives the session clock
 * and the tennis sound cues each frame, seats the player while a match runs
 * and releases everything on unmount. */
function Rally({ player }: { player: Player }) {
  const calm = useReducedMotion();
  const camera = useThree((st) => st.camera);
  const ball = useRef<THREE.Mesh>(null);
  const pro = useRef<THREE.Group>(null);
  const v = useMemo(
    () => ({
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      eye: new THREE.Vector3(),
      look: new THREE.Vector3(),
    }),
    [],
  );
  // the sound cue state machine and the snapshot it reads each frame (both
  // reused, so the frame loop allocates nothing)
  const audio = useRef(newTennisAudioState());
  const snap = useRef<TennisAudioSnapshot>({
    phase: "off",
    since: 0,
    arrives: 0,
    now: 0,
    rally: 0,
    lastSwing: null,
    lastOutcome: null,
  });
  useEffect(
    () => () => {
      resetTennisAudio(audio.current);
      leave();
      player.seat = null;
      if (cameraHold.by === "courtside") cameraHold.by = null;
    },
    [player],
  );
  useFrame((_, dt) => {
    const now = performance.now();
    tick(now);
    const s = tennis.get();
    const audioSnap = snap.current;
    audioSnap.phase = s.phase;
    audioSnap.since = s.since;
    audioSnap.arrives = s.arrives;
    audioSnap.now = now;
    audioSnap.rally = s.match.rally;
    audioSnap.lastSwing = s.last ? s.last.swing : null;
    audioSnap.lastOutcome = s.last ? s.last.outcome : null;
    const audioState = stepTennisAudio(audio.current, audioSnap);
    for (let i = 0; i < audioState.cueCount; i++) {
      const cue = audioState.cues[i];
      if (cue) playTennisCue(cue.kind, cue.gain);
    }
    // note: this also clears `by` every frame while no match is on
    cameraHold.by = s.phase !== "off" ? "courtside" : null;
    const b = ball.current;
    const p = pro.current;
    if (!b || !p) return;
    const point = s.match.points.length;
    // which side of the court the next ball goes to (-1 or 1)
    const side = sideOf(point, s.match.rally);
    // the pro shuffles across to where she'll hit from
    const proX = s.phase === "outgoing" ? side * 2.2 : 0;
    p.position.x += (proX - p.position.x) * Math.min(1, dt * 3);
    if (s.phase === "off") {
      if (player.seat) {
        player.seat = null;
        placePlayer(player, YOU[0], YOU[1]);
      }
      b.visible = false;
      return;
    }
    // eslint-disable-next-line no-restricted-syntax -- one-time lazy init of the player's seat, not per frame
    player.seat ??= { position: new THREE.Vector3(), yaw: 0 };
    player.seat.position.set(YOU[0], 0.02, YOU[1]);
    player.seat.yaw = Math.PI;
    player.seat.sit = false;
    b.visible = s.phase === "incoming" || s.phase === "outgoing";
    // the pro's feet (0.6 m in from her baseline) and where you stand,
    // shifted to the ball's side
    v.a.set(p.position.x, 0, PRO[1] + 0.6);
    v.b.set(YOU[0] + side * 0.9, 0, YOU[1] - 0.6);
    if (s.phase === "incoming") {
      const total = s.arrives - s.since;
      // past you if you don't swing
      const f = (now - s.since) / total;
      arc(v.a, v.b, Math.min(f, 1.15), b.position);
    } else if (s.phase === "outgoing") {
      const f = Math.min(1, (now - s.since) / (OUTGOING * 1000));
      arc(v.b, v.a.set(side * 2.2, 0, PRO[1] + 0.6), f, b.position);
    }
    v.eye.set(YOU[0] + 1.2, 3.2, YOU[1] + 5.2);
    v.look.set(0, 0.6, -3);
    camera.position.lerp(v.eye, calm ? 1 : 1 - Math.exp(-dt * 2.5));
    camera.lookAt(v.look);
  });
  return (
    <>
      <mesh ref={ball} visible={false}>
        <sphereGeometry args={[0.07, 12, 8]} />
        <meshBasicMaterial color={hdr(LIME, 1.6)} toneMapped={false} />
      </mesh>
      <group ref={pro} position={[0, 0, PRO[1]]}>
        <CrowdFigure look={PRO_LOOK} seed={261} />
      </group>
    </>
  );
}

/**
 * The Courtside Club on Park Avenue: one red clay court inside a dark-green
 * windscreen and wire fence, a clubhouse porch beyond it, under the open
 * sky, a stand of members down the west side and benches on the east. Play
 * seven points against the club pro. `onPick` is the floor-click handler;
 * `player` is seated at the baseline while a match runs.
 */
export function Courtside({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}) {
  const court = useMemo(courtTexture, []);
  const dressing = useMemo(buildDressing, []);
  const fitout = useMemo(buildCourtside, []);
  useEffect(() => () => disposeGroup(fitout), [fitout]);
  return (
    <>
      <color attach="background" args={["#9ccdf0"]} />
      <fog attach="fog" args={["#c8def0", 40, 120]} />
      <hemisphereLight args={["#ffffff", "#9a6a4a", 1.7]} />
      <pointLight
        position={[0, 9, 0]}
        color="#f4f8ff"
        intensity={10}
        distance={30}
      />
      <Floor
        width={W}
        depth={D}
        center={[0, CZ]}
        color="#ffffff"
        map={court}
        matte
        roughness={0.95}
        onPick={onPick}
      />
      <primitive object={dressing} />
      <primitive object={fitout} />
      <ShopSet
        model="Rockingchair_01"
        width={0.6}
        depth={0.8}
        height={1}
        at={[
          [10.7, 0.2, 7.6, -Math.PI / 2],
          [10.7, 0.2, 10.4, -Math.PI / 2],
        ]}
      />
      <PortalPads room={ROOMS.courtside} color={LIME} />
      {/* the net and its posts */}
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[COURT.doubles * 2 + 0.8, 0.9, 0.03]} />
        <meshStandardMaterial
          color="#1a1a24"
          transparent
          opacity={0.75}
          roughness={1}
        />
      </mesh>
      <mesh position={[0, 0.96, 0]}>
        <boxGeometry args={[COURT.doubles * 2 + 0.8, 0.06, 0.05]} />
        <meshStandardMaterial color="#f4f4f0" />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (COURT.doubles + 0.4), 0.55, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 1.1, 8]} />
          <meshStandardMaterial color="#d8d8e0" metalness={0.5} />
        </mesh>
      ))}
      {/* four floodlights on 8 m poles beyond the baselines (the fence is in
          ./courtside/build.ts) */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`${sx}${sz}`} position={[sx * 8.6, 0, sz * 13]}>
            <mesh position-y={4}>
              <cylinderGeometry args={[0.08, 0.1, 8, 6]} />
              <meshStandardMaterial color="#3a3a48" />
            </mesh>
            <mesh position-y={8.1}>
              <boxGeometry args={[1.4, 0.6, 0.2]} />
              <meshBasicMaterial
                color={hdr("#f4f8ff", 2.4)}
                toneMapped={false}
              />
            </mesh>
          </group>
        )),
      )}
      <Stands banks={BANKS} fill={0.7} seed={29} />
      {[5.5, 7.5].map((z) => (
        <mesh key={z} position={[BENCH_X + 0.15, 0.42, z]} material={TEAK}>
          <boxGeometry args={[0.45, 0.08, 1.8]} />
        </mesh>
      ))}
      <NeonText
        text="COURTSIDE CLUB"
        color={LIME}
        font={MARQUEE}
        width={5}
        k={3.2}
        position={[0, 4.2, FLOOR_BOUNDS.z0 + 0.1]}
      />
      <CourtsideNpcs />
      <Rally player={player} />
    </>
  );
}
