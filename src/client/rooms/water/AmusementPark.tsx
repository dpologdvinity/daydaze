// The Amusement Park room (`amusement-park` in `src/game/rooms.ts`): a night
// midway composed from `./amusementpark/*` (rides, dressing, NPCs, photo
// booth). This file owns the ride state machine: it steps the pure rules in
// `src/game/venues/water/amusementPark.ts` every frame, seats the player on the
// moving ride (`player.seat`), and drives the ferris-wheel and coaster audio.
import { Environment, Html, Lightformer } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  FERRIS as PARK_FERRIS,
  newPose,
  parseRide,
  RIDES,
  RIDE_IDS,
  isTrackRide,
  trackOf,
  rideProgress,
  rideStep,
  seatPose,
  type RideEvent,
  type RideId,
  type RideState,
} from "../../../game/venues/water/amusementPark.ts";
import {
  FerrisMotorLoop,
  PARK_FERRIS_RANGE,
  coasterLoopParams,
  ferrisMotorParams,
  playRideCue,
  rideCueFor,
} from "../../../audio/rideAudio.ts";
import { setLoop } from "../../../audio/soundFiles.ts";
import { areaOf } from "../../../game/area.ts";
import { ROOMS } from "../../../game/rooms.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import { useReducedMotion } from "../../motion.ts";
import { walkTo, type Player } from "../../world/PlayerController.tsx";
import { isSceneReady } from "../../world/ready.ts";
import { Bulbs } from "./amusementpark/Bulbs.tsx";
import { Fairground } from "./amusementpark/Fairground.tsx";
import { KiddieLand } from "./amusementpark/KiddieLand.tsx";
import { Midway } from "./amusementpark/Midway.tsx";
import { PhotoBooth } from "./amusementpark/PhotoBooth.tsx";
import { MeshyDecor } from "./amusementpark/MeshyDecor.tsx";
import { PARK_NPCS, ParkNpc } from "./amusementpark/Npcs.tsx";
import { ENTRANCE_Z, MIDWAY_FLOOR } from "./amusementpark/layout.ts";
import {
  Carousel,
  Coaster,
  HauntedFacade,
  LogFlume,
  PirateShip,
  Starlight,
  coasterRiders,
  DropTower,
  FerrisWheel,
  SwingRide,
  Teacups,
} from "./amusementpark/Rides.tsx";
import { Arch } from "../shared/Arch.tsx";
import { Beams, type Beam } from "../shared/Beams.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { surface } from "../../city/worldTexture.ts";

// the fairground's worn blacktop past the fence
const BLACKTOP = surface("asphalt_02", {
  scale: 0.3,
  color: "#5a4a6a",
  roughness: 0.9,
});
import { PortalPads } from "../shared/PortalPads.tsx";
import { canvasTex, hdr } from "../shared/materials.ts";
import { Scrambler, Starship, SuperSlide } from "./amusementpark/MoreRides.tsx";

// A starfield over the back of the park, fixed so the scene never reshuffles.
// Deterministic hash of the index (no Math.random): x spans -45..45, y 11..31
// above the floor, all on the z = -44 plane (north, behind the back arch).
const STARS: [number, number, number][] = Array.from(
  { length: 180 },
  (_, i) => {
    const a = Math.sin(i * 12.9898) * 43758.5453;
    const b = Math.sin(i * 78.233) * 12345.6789;
    const x = (a - Math.floor(a)) * 90 - 45;
    const y = 11 + (b - Math.floor(b)) * 20;
    return [x, y, -44];
  },
);
// White, warm and icy tints the `Bulbs` helper cycles through.
const STAR_COLORS = ["#ffffff", "#fff1c8", "#bff6ff"];

// Two searchlight beams at the south (entrance) corners, z = 6.5; `length` is
// meters and `phase` offsets each beam's sweep so the two are out of step.
const BEAMS: readonly Beam[] = [
  { position: [-8.5, 0.1, 6.5], color: "#ff2f9a", phase: 0, length: 30 },
  { position: [8.5, 0.1, 6.5], color: "#3fe0d0", phase: 2.1, length: 30 },
];

// How close (meters, XZ plane) the doll must walk to its ring before it is seated.
const ARRIVE_METRES = 0.3;
/** The per-frame tick event, reused (`rideStep` only reads it) so the frame loop allocates none. */
const tickEvent = { type: "tick" as const, now: 0 };

/**
 * A glowing boarding ring on the floor plus a floating name button over it.
 * `at` is the ring's [x, z] (the ride's `spot`); `onBoard` starts the walk to
 * the ring. Both the ring mesh and the button call it.
 */
function Ring({
  at,
  color,
  label,
  onBoard,
}: {
  at: readonly [number, number];
  color: string;
  label: string;
  onBoard: () => void;
}) {
  return (
    <>
      {/* the ride's name over its ring, a button too (keyboard, tests) */}
      <Html position={[at[0], 2.3, at[1]]} center zIndexRange={[3, 0]}>
        <button type="button" className="ride-sign" onClick={onBoard}>
          {label}
        </button>
      </Html>
      <mesh
        position={[at[0], 0.03, at[1]]}
        rotation-x={-Math.PI / 2}
        onClick={(e) => {
          e.stopPropagation();
          onBoard();
        }}
      >
        <ringGeometry args={[0.62, 0.9, 48]} />
        <meshBasicMaterial
          color={hdr(color, 3)}
          toneMapped={false}
          transparent
          opacity={0.9}
        />
      </mesh>
    </>
  );
}

// Ring colors, cycled by the ride's index in `RIDE_IDS`.
const RING_COLORS = ["#3fe0d0", "#ff2f9a", "#ffb02e", "#9b5cff", "#3dff9a"];

/**
 * The Amusement Park: a night midway with a ferris wheel, carousel, coaster,
 * drop tower, swing ride, teacups and more. Every ride boards from its ring
 * (`RIDES[id].spot`). Riding is a small state machine (idle, boarding, riding,
 * exiting) in `rideStep`; the seat position is a pure function of time
 * (`seatPose`). `?ride=<id>` boards a ride on the first drawn frame (tests and
 * screenshots). `player` is mutated: `player.seat` is set while a ride runs.
 */
export function AmusementPark({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}) {
  const clock = useThree((s) => s.clock);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const calm = useReducedMotion();
  const tiles = useMemo(
    () =>
      canvasTex(
        256,
        256,
        (ctx) => {
          ctx.fillStyle = "#34124c";
          ctx.fillRect(0, 0, 256, 256);
          ctx.fillStyle = "#55207a";
          for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
              if ((x + y) % 2 === 0) ctx.fillRect(x * 32, y * 32, 32, 32);
            }
          }
        },
        [6, 5],
      ),
    [],
  );
  const ride = useRef<RideState>({ phase: "idle" });
  const ferrisMotor = useRef<FerrisMotorLoop | null>(null);
  const ferrisParams = useRef({ level: 0, freq: 58 });
  const coasterParams = useRef({ level: 0, rate: 1 });
  const lastAudioAt = useRef(-1);
  // The walk target that means "still walking to the ring"; a new target cancels.
  const boardTarget = useRef<Vec2 | null>(null);
  const arriveNow = useRef(false);
  const seat = useMemo(newPose, []);
  const cabin = useRef<THREE.Group>(null);

  // touches only refs and the canvas, so it's stable for the scene's life
  const dispatch = useCallback(
    (event: RideEvent) => {
      const next = rideStep(ride.current, event);
      if (next.phase !== ride.current.phase) {
        const cue = rideCueFor(ride.current.phase, next.phase);
        if (cue) playRideCue(cue);
        // tests and screenshots wait on this instead of a fixed delay
        gl.domElement.dataset.rideState = next.phase;
        // and on this, which a slow frame can't skip past: rides ridden so far
        if (ride.current.phase === "riding")
          gl.domElement.dataset.ridden = String(
            Number(gl.domElement.dataset.ridden ?? 0) + 1,
          );
      }
      ride.current = next;
    },
    [gl],
  );

  const board = (id: RideId) => {
    if (ride.current.phase !== "idle") return;
    walkTo(player, areaOf(ROOMS["amusement-park"]), RIDES[id].spot);
    boardTarget.current = player.walk.target;
    dispatch({ type: "board", ride: id });
  };

  useEffect(() => {
    // the lazy-loaded scene mounts after the startup frames, so ask for a frame
    // to let the environment map render in still mode
    invalidate();
    gl.domElement.dataset.rideState = ride.current.phase;
    // `?ride=coaster` boards straight away, for screenshots and tests
    const id = parseRide(
      new URLSearchParams(window.location.search).get("ride"),
    );
    if (!id) return;
    // no teleport: the camera follows the seat once the seat pose takes over
    dispatch({ type: "board", ride: id });
    // the ride starts on the first frame drawn, not at mount: on a slow
    // machine the first frame can come long after
    arriveNow.current = true;
    // all stable for the scene's life, so this runs once per visit
  }, [dispatch, gl, invalidate]);

  useEffect(() => {
    const motor = (ferrisMotor.current ??= new FerrisMotorLoop());
    return () => {
      motor.stop();
      setLoop("coaster-track", 0);
    };
  }, []);

  useFrame(() => {
    const now = clock.elapsedTime;
    // a ride booked by the URL starts once the park is showing
    if (arriveNow.current && isSceneReady()) {
      arriveNow.current = false;
      dispatch({ type: "arrive", now, calm });
    }
    const current = ride.current;
    if (current.phase === "boarding") {
      const [sx, sz] = RIDES[current.ride].spot;
      if (Math.hypot(player.pos.x - sx, player.pos.z - sz) < ARRIVE_METRES) {
        dispatch({ type: "arrive", now, calm });
      } else if (player.walk.target !== boardTarget.current) {
        dispatch({ type: "cancel" });
      }
    }
    // one reused event, so the per-frame tick allocates nothing
    tickEvent.now = now;
    dispatch(tickEvent);
    const phase = ride.current;
    // Throttle mechanical ride audio updates to ~10 Hz. The `> now` test
    // catches the clock restarting, which would otherwise freeze the audio
    // until `now` caught up.
    if (now - lastAudioAt.current >= 0.1 || lastAudioAt.current > now) {
      lastAudioAt.current = now;
      const px = player.pos.x;
      const pz = player.pos.z;
      const ridingId = phase.phase === "riding" ? phase.ride : null;
      const ferrisDist = Math.hypot(
        px - PARK_FERRIS.hub[0],
        pz - PARK_FERRIS.hub[2],
      );
      const motor = ferrisMotorParams(
        ferrisDist,
        PARK_FERRIS_RANGE,
        ridingId === "ferris-wheel",
        true,
        calm ? 0.35 : 1,
        ferrisParams.current,
      );
      ferrisMotor.current?.update(motor.level, motor.freq);
      const cometDist = Math.hypot(
        px - RIDES.coaster.spot[0],
        pz - RIDES.coaster.spot[1],
      );
      const starDist = Math.hypot(
        px - RIDES.starlight.spot[0],
        pz - RIDES.starlight.spot[1],
      );
      const coaster = coasterLoopParams(
        cometDist,
        starDist,
        ridingId,
        calm,
        coasterParams.current,
      );
      setLoop("coaster-track", coaster.level, coaster.rate);
    }
    // a coaster's lead car (or the flume's lead log) carries the rider:
    // tell its train where she is, as meters along the track (cleared first so
    // a ride that ended stops reserving a seat)
    delete coasterRiders.coaster;
    delete coasterRiders.starlight;
    delete coasterRiders["log-flume"];
    delete coasterRiders["kiddie-train"];
    if (phase.phase === "riding" && isTrackRide(phase.ride)) {
      coasterRiders[phase.ride] =
        rideProgress(now - phase.start, phase.seconds) *
        trackOf(phase.ride).length;
    }
    const at = seatPose(phase, now, calm, seat);
    if (!at) {
      player.seat = null;
      if (cabin.current) cabin.current.visible = false;
      return;
    }
    // eslint-disable-next-line no-restricted-syntax -- one-time lazy init of the player's seat, not per frame
    player.seat ??= { position: new THREE.Vector3(), yaw: 0 };
    player.seat.position.set(at.x, at.y, at.z);
    player.seat.yaw = at.yaw;
    // horses, cups and chairs sit her down until she steps off
    const seated = phase.phase !== "idle" && RIDES[phase.ride].seated;
    // only the ferris wheel gets the glass cabin around the doll
    const standing = phase.phase !== "idle" && phase.ride === "ferris-wheel";
    player.seat.sit = seated && phase.phase === "riding";
    if (cabin.current) {
      // the car is only shown while the doll is strapped in, not while stepping off
      cabin.current.visible = phase.phase === "riding" && standing;
      cabin.current.position.copy(player.seat.position);
      cabin.current.rotation.y = at.yaw;
    }
  });

  return (
    <>
      <color attach="background" args={["#060214"]} />
      <fog attach="fog" args={["#1a0838", 24, 80]} />
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          color="#ff2f9a"
          intensity={3}
          position={[0, 4, -12]}
          scale={[24, 4, 1]}
        />
        <Lightformer
          form="rect"
          color="#3fe0d0"
          intensity={2}
          position={[-10, 6, 4]}
          scale={[8, 3, 1]}
        />
        <Lightformer
          form="rect"
          color="#ffb02e"
          intensity={2}
          position={[10, 6, 4]}
          scale={[8, 3, 1]}
        />
      </Environment>
      <ambientLight color="#5a2c7a" intensity={0.7} />
      <hemisphereLight args={["#4a3aa0", "#ff2f9a", 0.6]} />
      <Bulbs points={STARS} colors={STAR_COLORS} radius={0.1} detail={[5, 4]} />
      <Floor
        width={MIDWAY_FLOOR.width}
        depth={MIDWAY_FLOOR.depth}
        center={MIDWAY_FLOOR.center}
        color="#3d1656"
        map={tiles}
        texture={{ id: "patterned_paving", scale: 0.35 }}
        mirror={0.5}
        onPick={onPick}
      />
      {/* the fairground beyond the rides' back fence */}
      <mesh
        rotation-x={-Math.PI / 2}
        position={[8, -0.02, -30]}
        material={BLACKTOP}
      >
        <planeGeometry args={[110, 60]} />
      </mesh>
      <Beams beams={BEAMS} aim={[0, -12]} aimY={12} spread={[14, 4]} />
      <PortalPads room={ROOMS["amusement-park"]} color="#ffb02e" />
      <Arch sign="THE MIDWAY" position={[0, 0, ENTRANCE_Z]} />
      <Arch
        sign="DAYDAZE CARNIVAL"
        width={9}
        position={[0, 0, -30]}
        color="#ff2f9a"
        accent="#3fe0d0"
      />
      <Midway />
      <PhotoBooth player={player} />
      <Fairground />
      <FerrisWheel />
      <Carousel />
      <Coaster />
      <Starlight />
      <MeshyDecor />
      <PirateShip />
      <HauntedFacade />
      <LogFlume />
      <DropTower />
      <SwingRide />
      <Teacups />
      <Scrambler />
      <Starship />
      <SuperSlide />
      <KiddieLand />
      {RIDE_IDS.map((id, i) => (
        <Ring
          key={id}
          at={RIDES[id].spot}
          color={RING_COLORS[i % RING_COLORS.length]}
          label={RIDES[id].label}
          onBoard={() => board(id)}
        />
      ))}
      {PARK_NPCS.map((npc, i) => (
        <ParkNpc key={npc.id} npc={npc} seed={i + 3} />
      ))}
      {/* the rider's car, shown only while a ride is running */}
      <group ref={cabin} visible={false}>
        <mesh position={[0, 1.15, 0]}>
          <boxGeometry args={[1.3, 2.3, 1.2]} />
          <meshStandardMaterial
            color="#bff6ff"
            transparent
            opacity={0.16}
            roughness={0.1}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[0, 0.07, 0]}>
          <boxGeometry args={[1.3, 0.14, 1.2]} />
          <meshStandardMaterial color="#2b1238" />
        </mesh>
        <mesh position={[0, 2.35, 0]}>
          <boxGeometry args={[1.5, 0.12, 1.4]} />
          <meshStandardMaterial
            color="#ff2f9a"
            emissive="#ff2f9a"
            emissiveIntensity={0.4}
          />
        </mesh>
      </group>
    </>
  );
}
