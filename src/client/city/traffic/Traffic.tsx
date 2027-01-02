// Moving lane traffic: downloaded car bodies and procedural jeepneys share one simulation.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { SIGNAL } from "../../../game/city/street/furniture.ts";
import { MIN_HIT_SPEED } from "../../../game/city/traffic/carHits.ts";
import { ROAD_HEIGHT } from "../../../game/city/buildings/ground.ts";
import { clockSynced, wallSeconds } from "../../../game/core/clock.ts";
import { advance, TICK_HZ } from "../../../game/driving/fixedStep.ts";
import { applyRushInput } from "../../../game/effects/rush.ts";
import { liveRush } from "../../effects/rush.ts";
import { stepSupportMotion } from "../../../game/walker.ts";
import {
  carPose,
  createTraffic,
  haltCar,
  TRAFFIC_COUNT,
  TRAFFIC_SEED,
  signalAt,
  syncClock,
  signalledJunctions,
  stepTraffic,
  type Signal,
  type Traffic as TrafficState,
  type TrafficCar,
} from "../../../game/city/traffic/traffic.ts";
import {
  advanceReference,
  catchUpBudget,
  createReference,
  reconcileTraffic,
} from "../../../game/city/traffic/trafficSync.ts";
import {
  parseStreet,
  streetFresh,
} from "../../../game/city/traffic/streetNote.ts";
import { updateAmbientTraffic } from "../../../game/city/traffic/trafficMood.ts";
import { placePlayer, type Player } from "../../world/PlayerController.tsx";
import { foodMotion } from "../street/foodVendors.ts";
import { busMotion } from "./busRide.ts";
import { taxiCab } from "./taxiStore.ts";
import { stepSession } from "../../../game/speedway/session.ts";
import { driving } from "../../world/driving.ts";
import { setData } from "../../world/dataset.ts";
import { FIXED_PAINT, type BodyKey } from "../../../game/driving/bodies.ts";
import {
  BODY_WHEELS,
  JEEPNEY_WHEELS,
  steerAngle,
} from "../../../game/driving/wheels.ts";
import { useTrafficBodies } from "./trafficBodies.ts";
import { TRAFFIC_DRAW_RANGE, carFarAt } from "../../../game/city/lod.ts";
import {
  blankHeist,
  COPS,
  heistFrame,
} from "../../../game/city/events/heist.ts";
import {
  blankChase,
  CHASE_COPS,
  chaseFrame,
} from "../../../game/city/traffic/chase.ts";
import { chaseClock, heistClock } from "../events/eventClocks.ts";
import { readFlags } from "../../flags.ts";
import { useDetail, useGraphics } from "../../world/quality.ts";
import {
  JEEPNEY_CHROME,
  JEEPNEY_WHEEL,
  JEEPNEY_DARK,
  JEEPNEY_SHELL,
  JEEPNEY_TRIM,
} from "./carGeometry.ts";
import { wheelMatrix } from "./wheelPlacement.ts";
import { pursuer } from "./PlayerPursuit.tsx";
import { useCrashVisuals } from "./crashVisuals.ts";
import { playVehicleImpact } from "../../../audio/vehicleImpact.ts";
import { streetHits } from "./streetHits.ts";
import {
  clearTrafficSolids,
  setTrafficSolids,
  type TrafficCarSolidInput,
} from "./carSolidStore.ts";
import { onlineSession } from "../../net/session.ts";
import { isOffFootAction } from "../../../game/social/peerAction.ts";

/** A car stops for another player's hit only if it is this close (meters) to
 * her: the cars are the same fleet, but not to the meter. */
const HALT_RANGE = 12;

/** Remote players the cars brake for: a room seats 60 (server/src/roomCore.ts). */
const REMOTE_SEATS = 60;
/** Radius (m) around the player within which halted/slow traffic publishes solids. */
const TRAFFIC_SOLID_RANGE = 25;
/** Skip support carry when a car jumps farther than this in one frame (reconcile/wrap). */
const MAX_CARRY_STEP = 5;

// Moving traffic and the junction lights. The cars come from the pure
// simulation in src/game/city/traffic/traffic.ts at the fixed 50 Hz step; here
// they are instanced meshes (the downloaded car, cop, taxi, ambulance and
// school bus bodies, one draw per body and level of detail: trafficBodies.ts;
// the procedural jeepneys' shells, trim, chrome, interiors, wheels and lamps)
// plus the signal bulbs, whose colors change only when the phase does (the
// bulbs are currently hidden: MeshyStreet.tsx draws the mast-arm signals).
// The heist's squad cars and getaway car (game/city/events/heist.ts) drive on
// the shared heist clock and the chase's cars (chase.ts) on the chase clock;
// both are drawn with the same bodies, and Heist.tsx / Chase.tsx add their
// light bars. Also publishes the cars' solids and the bus and truck collision
// points for the player's own car.

/** The getaway car: a black sedan. */
const GETAWAY_PAINT = "#141018";
const COP_PAINT = FIXED_PAINT.cop ?? "#d9dce8";

/** The jeepney's frame is a body's turned a quarter, nose on +x instead of +z. */
const JEEPNEY_TURN = new THREE.Matrix4().makeRotationY(Math.PI / 2);
const wheelPose = new THREE.Matrix4();
// A jeepney lamp box, and a traffic-signal bulb disc.
const LAMP = new THREE.BoxGeometry(0.12, 0.16, 0.34);
const BULB = new THREE.CircleGeometry(SIGNAL.radius, 12);

// jeepney-local offsets (nose at +x): head and tail lamps (its wheels: JEEPNEY_WHEELS)
const JEEPNEY_LAMPS: [number, number, number][] = [
  [2.78, 0.8, 0.72],
  [2.78, 0.8, -0.72],
  [-2.84, 0.8, 0.72],
  [-2.84, 0.8, -0.72],
];
// Head lamps (warm white) first, then tail lamps (red), matching JEEPNEY_LAMPS.
const LAMP_COLORS = ["#fff3dc", "#fff3dc", "#ff2040", "#ff2040"];
// Wheels and lamps per jeepney.
const PER_VEHICLE = 4;
/** Jeepney stripes: one of these per jeepney, never its own paint. */
const TRIM_COLORS = ["#ffd84f", "#ff2f4f", "#2f8aff", "#9b5cff", "#7dff6b"];

// Bulb colors when lit, and the unlit color, in red-yellow-green order top down.
const LIT: Record<Signal, string> = {
  red: "#ff3b4f",
  yellow: "#ffd84f",
  green: "#7dff6b",
};
const DARK = "#24161e";
const ORDER: Signal[] = ["red", "yellow", "green"];

// One signal bulb: its world matrix, which street axis reads it and which lens it is.
type Bulb = { matrix: THREE.Matrix4; axis: "ew" | "ns"; light: Signal };

/** Three bulbs on each face of every corner signal head. */
function signalBulbs(): Bulb[] {
  const out: Bulb[] = [];
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [cx] of signalledJunctions()) {
    for (const side of [-1, 1]) {
      const hx = cx + 7;
      const hz = side * 9;
      // faces towards ±z are read by cross-street traffic, ±x by the avenue
      for (const [nx, nz, axis] of [
        [0, 1, "ns"],
        [0, -1, "ns"],
        [1, 0, "ew"],
        [-1, 0, "ew"],
      ] as const) {
        q.setFromAxisAngle(up, Math.atan2(nx, nz));
        ORDER.forEach((light, i) => {
          const m = new THREE.Matrix4().compose(
            new THREE.Vector3(
              hx + nx * SIGNAL.out,
              SIGNAL.top - i * SIGNAL.gap,
              hz + nz * SIGNAL.out,
            ),
            q,
            new THREE.Vector3(1, 1, 1),
          );
          out.push({ matrix: m, axis, light });
        });
      }
    }
  }
  return out;
}

// Scratch objects for the frame loop, reused so it allocates nothing.
const pose = { x: 0, z: 0, yaw: 0 };
const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const scl = new THREE.Vector3();
const yAxis = new THREE.Vector3(0, 1, 0);
const color = new THREE.Color();

/** Seconds between pulls of the unseen cars back onto the shared fleet. */
const RECONCILE_EVERY = 0.5;

/** How fast the front wheels follow the steering the car's path asks for, per second. */
const STEER_EASE = 12;

const carMatrix = new THREE.Matrix4();
const partMatrix = new THREE.Matrix4();
const partPos = new THREE.Vector3();
const partScale = new THREE.Vector3();
const noTurn = new THREE.Quaternion();

/** One car part: its car-local offset and size, on the current car. */
function placePart(
  mesh: THREE.InstancedMesh,
  index: number,
  lx: number,
  ly: number,
  lz: number,
  sx: number,
  sy: number,
  sz: number,
) {
  partMatrix.compose(
    partPos.set(lx, ly, lz),
    noTurn,
    partScale.set(sx, sy, sz),
  );
  mesh.setMatrixAt(index, partMatrix.premultiply(carMatrix));
}

// A `?still=1` shot at a chosen spot hides moving traffic, so a bus passing the
// lens at the instant of capture can't change the frame (parked cars stay).
const FLAGS = readFlags();
export const HIDE_FOR_SHOT = FLAGS.still && FLAGS.at !== null;

/**
 * Mounts every traffic mesh and runs the simulation each frame (priority -1,
 * before other frame callbacks). `quiet` (0..1, from the hour) thins the
 * ambient cars; the count and draw range come from the detail tier and LOD.
 */
export function Traffic({ player, quiet }: { player: Player; quiet: number }) {
  const tier = useDetail();
  const { lod } = useGraphics();
  const count = TRAFFIC_COUNT[tier];
  const bodies = useTrafficBodies(count);
  const crashVisuals = useCrashVisuals(count + 1);
  const { traffic, fleet } = useMemo(() => {
    const traffic = createTraffic(count, TRAFFIC_SEED);
    return { traffic, fleet: traffic.cars.slice() };
  }, [count]);
  const started = useRef<TrafficState | null>(null);
  const drawRange = TRAFFIC_DRAW_RANGE[lod][tier];
  const ambientLimit = Math.round(count * (1 - 0.75 * quiet));
  const clock = useRef({ accumulator: 0 });
  // online, the shared reference fleet (src/game/city/traffic/trafficSync.ts), and
  // when the visible fleet was last pulled onto it
  const reference = useMemo(createReference, []);
  const reconciled = useRef<{
    fleet: TrafficState | null;
    since: number;
    lastWall: number | null;
  }>({
    fleet: null,
    since: 0,
    lastWall: null,
  });
  const here = useRef<[number, number]>([0, 0]);
  const busPosition = useRef<[number, number]>([0, 0]);
  const truckPosition = useRef<[number, number]>([0, 0]);
  // remote players' ground positions for the cars to brake for: one pooled
  // pair per room seat, and the list handed to stepTraffic, refilled each
  // frame without allocating
  const remotePool = useMemo<[number, number][]>(
    () => Array.from({ length: REMOTE_SEATS }, () => [0, 0]),
    [],
  );
  const remoteWalkers = useMemo<[number, number][]>(() => [], []);
  // The active roster can grow into slots used by service vehicles last frame.
  const busCollision = useMemo<[number, number][]>(
    () => [
      [0, 0],
      [0, 0],
      [0, 0],
    ],
    [],
  );
  const truckCollision = useMemo<[number, number][]>(
    () => [
      [0, 0],
      [0, 0],
      [0, 0],
    ],
    [],
  );
  // what each car's wheels need: the road rolled, the last heading (NaN until
  // seen) and the front wheels' eased steering; one slot per car plus the cab
  const rolled = useMemo(
    () => ({
      travel: new Float64Array(count + 1),
      yaw: new Float64Array(count + 1).fill(Number.NaN),
      steer: new Float64Array(count + 1),
    }),
    [count],
  );
  // Preallocated scratch slots for slow/halted traffic solids and per-car
  // previous positions for moving-support carry/knock-off (zero allocs/frame).
  const trafficSolidSlots = useMemo(
    () =>
      Array.from(
        { length: count + 1 },
        (
          _,
          i,
        ): {
          id: string;
          x: number;
          z: number;
          yaw: number;
          body: BodyKey | "jeepney";
          baseY: number;
        } => ({
          id: `traffic-${i}`,
          x: 0,
          z: 0,
          yaw: 0,
          body: "sedan",
          baseY: ROAD_HEIGHT,
        }),
      ),
    [count],
  );
  const trafficScratch = useMemo<TrafficCarSolidInput[]>(() => [], []);
  const prevCarPos = useMemo(
    () => ({
      x: new Float64Array(count + 1).fill(Number.NaN),
      z: new Float64Array(count + 1).fill(Number.NaN),
    }),
    [count],
  );
  // `?debug=1` publishes the cars near the player as data-traffic-probe
  // ("x,z,yaw,speed,kind" each (c a body, j a jeepney), ";" between), for the screenshot script to find a
  // car to photograph; off by default, so the frame loop allocates nothing
  const canvas = useThree((s) => s.gl.domElement);
  const camera = useThree((s) => s.camera);
  const probing = useMemo(
    () => new URLSearchParams(location.search).has("debug"),
    [],
  );
  const phase = useRef("");
  const bulbs = useMemo(signalBulbs, []);
  // the heist's cars: where they are, the meters their wheels have rolled,
  // and the points your own car bumps into
  const heist = useMemo(blankHeist, []);
  const heistTravel = useMemo(() => new Float64Array(COPS + 1), []);
  const heistPoints = useMemo(
    () => Array.from({ length: COPS + 1 }, (): [number, number] => [0, 0]),
    [],
  );
  // the police chase cars: fleeing sports car and squad cars
  const chase = useMemo(blankChase, []);
  const chaseTravel = useMemo(() => new Float64Array(CHASE_COPS + 1), []);
  const chasePoints = useMemo(
    () =>
      Array.from({ length: CHASE_COPS + 1 }, (): [number, number] => [0, 0]),
    [],
  );

  // Capacity stays fixed; each frame packs only the visible jeepneys (cars
  // and heavy vehicles are the downloaded bodies, drawn by useTrafficBodies).
  const slots = useMemo(
    () => ({
      jeepneys: traffic.cars.filter((car) => car.kind === "jeepney").length,
    }),
    [traffic],
  );

  const meshes = useMemo(() => {
    const jeepneys = Math.max(1, slots.jeepneys);
    const shell = new THREE.InstancedMesh(
      JEEPNEY_SHELL,
      new THREE.MeshStandardMaterial({
        roughness: 0.35,
        metalness: 0.2,
        emissive: "#202030",
        emissiveIntensity: 0.6,
      }),
      jeepneys,
    );
    const trim = new THREE.InstancedMesh(
      JEEPNEY_TRIM,
      new THREE.MeshStandardMaterial({
        roughness: 0.4,
        emissive: "#303040",
        emissiveIntensity: 0.6,
      }),
      jeepneys,
    );
    const chrome = new THREE.InstancedMesh(
      JEEPNEY_CHROME,
      new THREE.MeshStandardMaterial({
        color: "#e8ecf4",
        roughness: 0.15,
        metalness: 0.9,
        emissive: "#4a4a5a",
        emissiveIntensity: 0.5,
      }),
      jeepneys,
    );
    const dark = new THREE.InstancedMesh(
      JEEPNEY_DARK,
      new THREE.MeshStandardMaterial({
        color: "#2a2038",
        roughness: 0.2,
        metalness: 0.4,
      }),
      jeepneys,
    );
    for (const mesh of [shell, trim, chrome, dark]) mesh.count = slots.jeepneys;
    const wheels = new THREE.InstancedMesh(
      JEEPNEY_WHEEL,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
      jeepneys * PER_VEHICLE,
    );
    const lamps = new THREE.InstancedMesh(
      LAMP,
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      jeepneys * PER_VEHICLE,
    );
    const signals = new THREE.InstancedMesh(
      BULB,
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      bulbs.length,
    );
    for (let i = 0; i < jeepneys; i++)
      LAMP_COLORS.forEach((c, k) =>
        lamps.setColorAt(i * PER_VEHICLE + k, color.set(c).multiplyScalar(2)),
      );
    bulbs.forEach((b, i) => signals.setMatrixAt(i, b.matrix));
    // the kit's signal heads are gone (MeshyStreet.tsx draws mast-arm
    // signals); the bulbs still drive the phases but no longer float in the air
    signals.visible = false;
    const all = { shell, trim, chrome, dark, wheels, lamps };
    for (const mesh of [...Object.values(all), signals])
      mesh.frustumCulled = false;
    return { ...all, signals };
  }, [bulbs, slots]);

  // `?debug=1` puts `daydazeStepOut(meters)` on the page, for tests: the
  // player steps into the lane that many meters ahead of the fastest car
  // near her, one heading toward the camera if any is (true), or there is
  // none moving (false); `daydazeStepOut(5, true)` only asks. The camera
  // keeps its offset from her, so a car driving away from it stops right on it.
  useEffect(() => {
    if (!probing) return;
    const stepOut = (ahead: unknown, dry?: unknown) => {
      if (typeof ahead !== "number" || !Number.isFinite(ahead)) return false;
      let fastest: TrafficCar | null = null;
      let toward: TrafficCar | null = null;
      const ox = camera.position.x - player.pos.x;
      const oz = camera.position.z - player.pos.z;
      for (const car of traffic.cars) {
        carPose(car, pose);
        const d = Math.hypot(pose.x - player.pos.x, pose.z - player.pos.z);
        // not one about to turn at a junction: it would curve past her
        if (car.next || d > 120 || car.speed <= 5) continue;
        if (car.speed > (fastest?.speed ?? 0)) fastest = car;
        const facing = Math.cos(pose.yaw) * ox - Math.sin(pose.yaw) * oz > 0;
        if (facing && car.speed > (toward?.speed ?? 0)) toward = car;
      }
      const pick = toward ?? fastest;
      // `dry`: only say whether there is a car to step out in front of
      if (!pick || dry === true) return pick !== null;
      carPose(pick, pose);
      placePlayer(
        player,
        pose.x + Math.cos(pose.yaw) * ahead,
        pose.z - Math.sin(pose.yaw) * ahead,
      );
      // facing the car (walk.ts yaw: 0 faces +z; traffic's: 0 faces +x)
      player.yaw =
        player.walk.yaw =
        player.before.yaw =
          Math.atan2(-Math.cos(pose.yaw), Math.sin(pose.yaw));
      return true;
    };
    Object.assign(window, { daydazeStepOut: stepOut });
    return () => {
      Object.assign(window, { daydazeStepOut: undefined });
    };
  }, [probing, traffic, player, camera]);

  // online, a car that hit another player on foot stops here too: the hit is
  // theirs to call, the halt is only played (src/game/city/traffic/streetSync.ts)
  useEffect(() => {
    const session = onlineSession();
    if (!session) return;
    return session.on("street", ({ id, data }) => {
      const note = parseStreet(data);
      const at = session.remotePlayers.get(id)?.next;
      const now = wallSeconds();
      if (!note || note.k !== "car" || !at || !streetFresh(note, now)) return;
      const car = traffic.cars.find((c) => c.id === note.i && !c.trip);
      if (!car) return;
      carPose(car, pose);
      if (Math.hypot(pose.x - at.x, pose.z - at.z) <= HALT_RANGE)
        haltCar(car, note.speed, now - note.t);
    });
  }, [traffic]);

  useEffect(
    () => () => {
      clearTrafficSolids();
      for (const mesh of Object.values(meshes)) {
        [mesh.material].flat().forEach((mat) => mat.dispose());
        mesh.dispose();
      }
    },
    [meshes],
  );

  useFrame((_, dt) => {
    // the hailed taxi drives in the same lanes as everyone else
    const cab = taxiCab.car;
    // a rider on a seat (the El, a bus) is not in the road, whatever the
    // walker's ground position says
    here.current[0] = player.pos.x;
    here.current[1] = player.pos.z;
    updateAmbientTraffic(
      traffic,
      fleet,
      ambientLimit,
      here.current,
      started.current === traffic ? drawRange + 20 : -1,
      cab,
    );
    started.current = traffic;
    const onFoot = player.seat === null;
    // in a car (hers or a friend's) traffic yields to the car; on foot it
    // brakes for her like for anyone, and may not stop in time
    const inCar =
      driving.session?.kind === "city" || driving.passenger !== null;
    busPosition.current[0] = busMotion.pose.x;
    busPosition.current[1] = busMotion.pose.z;
    truckPosition.current[0] = foodMotion.pose.x;
    truckPosition.current[1] = foodMotion.pose.z;
    // offline the session is null and the list stays empty. A remote
    // player's newest known spot is used as is: it is at most one network
    // tick ahead, so the cars brake a little early, never late
    remoteWalkers.length = 0;
    const session = onlineSession();
    if (session) {
      for (const remote of session.remotePlayers.values()) {
        const at = remote.next;
        // a seated, riding or driving player is not on foot in the road
        if (
          !at ||
          isOffFootAction(at.action) ||
          remoteWalkers.length >= remotePool.length
        )
          continue;
        const slot = remotePool[remoteWalkers.length];
        slot[0] = at.x;
        slot[1] = at.z;
        remoteWalkers.push(slot);
      }
    }
    const wall = wallSeconds();
    // online (the server clock has arrived): once the reference fleet has
    // caught up with shared time, cars out of step that nobody can see go
    // back onto it. The cars are hidden until they have all been adopted
    // once (about a second after joining), so that one big correction is
    // never seen
    const memo = reconciled.current;
    const synced = clockSynced();
    const budget = catchUpBudget(
      memo.lastWall === null ? 0 : wall - memo.lastWall,
    );
    memo.lastWall = wall;
    if (synced && advanceReference(reference, wall, budget)) {
      const first = memo.fleet !== traffic;
      memo.since += dt;
      if (first || memo.since >= RECONCILE_EVERY) {
        memo.fleet = traffic;
        memo.since = 0;
        reconcileTraffic(
          traffic,
          reference,
          here.current,
          // the farthest a car is drawn, and a margin
          drawRange + 20,
          first,
        );
        // for the online test: both players are on the same traffic era
        setData(canvas.dataset, "trafficEra", String(reference.era));
      }
    }
    const awaitingFleet = synced && memo.fleet !== traffic;
    const { shell, trim, chrome, dark, wheels, lamps, signals } = meshes;
    const city = driving.session?.kind === "city" ? driving.session : null;
    // pinned again before every tick: how many ticks a frame runs differs per
    // client and must not move the lights
    if (city) city.fleet = awaitingFleet ? null : traffic;
    const alpha = advance(clock.current, dt, () => {
      if (city) {
        here.current[0] = city.car.position[0];
        here.current[1] = city.car.position[1];
      }
      syncClock(traffic, wall);
      const hit = stepTraffic(
        traffic,
        1 / TICK_HZ,
        onFoot || inCar ? here.current : null,
        busMotion.active ? busPosition.current : null,
        foodMotion.active ? truckPosition.current : null,
        inCar,
        true,
        here.current,
        remoteWalkers,
      );
      // CarHits.tsx knocks her down and lets the driver shout
      if (hit && !HIDE_FOR_SHOT) streetHits.hit ??= hit;
      if (city) {
        city.steerScale = liveRush.steerScale;
        applyRushInput(driving.input, liveRush, city.pedals);
        stepSession(city, city.pedals);
      }
    });
    if (city) city.trafficAlpha = alpha;
    streetHits.alarms = traffic.alarms;
    const impact = traffic.crashSound;
    if (impact.energy > 0) {
      playVehicleImpact(
        impact.energy,
        false,
        Math.hypot(impact.x - here.current[0], impact.z - here.current[1]),
      );
      impact.energy = 0;
    }
    syncClock(traffic, wall);
    bodies.reset();
    crashVisuals.reset();
    if (pursuer.cruiser) {
      bodies.put(
        "cop",
        color.set(COP_PAINT),
        pursuer.x,
        pursuer.z,
        pursuer.yaw,
        carFarAt(
          tier,
          lod,
          Math.hypot(
            pursuer.x - camera.position.x,
            -camera.position.y,
            pursuer.z - camera.position.z,
          ),
        ),
        pursuer.travel,
        0,
        true,
      );
    }
    // the heist's cars go first, so a busy street never crowds them out
    heistFrame(heistClock(), heist);
    streetHits.heist = heist;
    let heistCars = 0;
    for (let k = 0; k <= COPS; k++) {
      const car = k < COPS ? heist.cops[k] : heist.getaway;
      if (!car.visible) continue;
      heistTravel[k] += car.speed * dt;
      const point = heistPoints[heistCars++];
      point[0] = car.x;
      point[1] = car.z;
      const distance = Math.hypot(car.x - player.pos.x, car.z - player.pos.z);
      if (distance > drawRange) continue;
      bodies.put(
        k < COPS ? "cop" : "sedan",
        color.set(k < COPS ? COP_PAINT : GETAWAY_PAINT),
        car.x,
        car.z,
        car.yaw,
        carFarAt(
          tier,
          lod,
          Math.hypot(
            car.x - camera.position.x,
            -camera.position.y,
            car.z - camera.position.z,
          ),
        ),
        heistTravel[k],
        0,
        true,
      );
    }
    // the police chase cars: fleeing sports car and squad cars
    chaseFrame(chaseClock(), chase);
    streetHits.chase = chase;
    let chaseCars = 0;
    for (let k = 0; k <= CHASE_COPS; k++) {
      const car = k < CHASE_COPS ? chase.cops[k] : chase.fleeing;
      if (!car.visible) continue;
      chaseTravel[k] += car.speed * dt;
      const point = chasePoints[chaseCars++];
      point[0] = car.x;
      point[1] = car.z;
      const distance = Math.hypot(car.x - player.pos.x, car.z - player.pos.z);
      if (distance > drawRange) continue;
      bodies.put(
        k < CHASE_COPS ? "cop" : "sports",
        color.set(k < CHASE_COPS ? COP_PAINT : chase.fleeingColor),
        car.x,
        car.z,
        car.yaw,
        carFarAt(
          tier,
          lod,
          Math.hypot(
            car.x - camera.position.x,
            -camera.position.y,
            car.z - camera.position.z,
          ),
        ),
        chaseTravel[k],
        0,
        true,
      );
    }
    let jeepCount = 0;
    let probe = "";
    trafficScratch.length = 0;
    let activeSupport = player.walk.grounded ? player.walk.supportId : null;
    for (let i = 0; i < traffic.cars.length; i++) {
      const car = traffic.cars[i];
      carPose(car, pose);
      const wheelSlot = car === cab ? count : car.id;
      const distance = Math.hypot(pose.x - player.pos.x, pose.z - player.pos.z);
      if (wheelSlot < trafficSolidSlots.length) {
        const px = prevCarPos.x[wheelSlot];
        const pz = prevCarPos.z[wheelSlot];
        prevCarPos.x[wheelSlot] = pose.x;
        prevCarPos.z[wheelSlot] = pose.z;
        if (
          !Number.isNaN(px) &&
          !awaitingFleet &&
          !HIDE_FOR_SHOT &&
          activeSupport !== null
        ) {
          const slotId = trafficSolidSlots[wheelSlot].id;
          if (
            activeSupport === slotId ||
            (activeSupport.startsWith(slotId) &&
              activeSupport.charCodeAt(slotId.length) === 45)
          ) {
            const dx = pose.x - px;
            const dz = pose.z - pz;
            const inSolidRange =
              distance <= drawRange && distance <= TRAFFIC_SOLID_RANGE;
            if (!inSolidRange || Math.hypot(dx, dz) > MAX_CARRY_STEP) {
              stepSupportMotion(
                player.walk,
                activeSupport,
                0,
                0,
                MIN_HIT_SPEED,
                MIN_HIT_SPEED,
              );
            } else if (
              !stepSupportMotion(
                player.walk,
                activeSupport,
                dx,
                dz,
                Math.abs(car.speed),
                MIN_HIT_SPEED,
              )
            ) {
              player.pos.x += dx;
              player.pos.z += dz;
              player.before.pos = player.walk.pos;
            }
            activeSupport = null;
          }
        }
      }
      // the wheels keep rolling and steering out of sight, so a car coming
      // into range is not at a standstill with its wheels askew
      let travel = 0;
      let steer = 0;
      if (wheelSlot < rolled.travel.length) {
        const wheels = car.body ? BODY_WHEELS[car.body] : JEEPNEY_WHEELS;
        const ds = car.speed * dt;
        const dYaw = Number.isNaN(rolled.yaw[wheelSlot])
          ? 0
          : pose.yaw - rolled.yaw[wheelSlot];
        rolled.yaw[wheelSlot] = pose.yaw;
        rolled.travel[wheelSlot] += ds;
        rolled.steer[wheelSlot] +=
          (steerAngle(wheels.frontZ - wheels.rearZ, dYaw, ds) -
            rolled.steer[wheelSlot]) *
          Math.min(1, dt * STEER_EASE);
        travel = rolled.travel[wheelSlot];
        steer = rolled.steer[wheelSlot];
      }
      if (probing && distance < 60)
        probe += `${pose.x.toFixed(1)},${pose.z.toFixed(1)},${pose.yaw.toFixed(2)},${car.speed.toFixed(1)},${car.body ? "c" : "j"};`;
      if (awaitingFleet || distance > drawRange) continue;
      if (
        !HIDE_FOR_SHOT &&
        distance <= TRAFFIC_SOLID_RANGE &&
        Math.abs(car.speed) < MIN_HIT_SPEED &&
        wheelSlot < trafficSolidSlots.length
      ) {
        const solidSlot = trafficSolidSlots[wheelSlot];
        solidSlot.x = pose.x;
        solidSlot.z = pose.z;
        solidSlot.yaw = pose.yaw;
        solidSlot.body = car.body ?? "jeepney";
        solidSlot.baseY = ROAD_HEIGHT;
        trafficScratch.push(solidSlot);
      }
      const crash = car.crash;
      if (crash && (crash.hold > 0 || crash.damage >= 0.05)) {
        crashVisuals.put(
          pose.x,
          pose.z,
          pose.yaw + Math.PI / 2,
          crash.body.halfLength,
          crash.body.halfWidth,
          crash.damage,
          crash.hold > 0 && Math.floor(wall * 3) % 2 === 0,
          wall % 120,
        );
      }
      if (car.body) {
        // a downloaded body: the taxi, cop car, ambulance and school bus wear
        // their own paint, everyone else the car's
        const paint = FIXED_PAINT[car.body] ?? car.color;
        bodies.put(
          car.body,
          color.set(paint),
          pose.x,
          pose.z,
          pose.yaw,
          carFarAt(
            tier,
            lod,
            Math.hypot(
              pose.x - camera.position.x,
              -camera.position.y,
              pose.z - camera.position.z,
            ),
          ),
          travel,
          steer,
          true,
        );
        continue;
      }
      const slot = jeepCount++;
      shell.setColorAt(slot, color.set(car.color));
      const n = TRIM_COLORS.length;
      let stripe = TRIM_COLORS[car.id % n];
      if (stripe === car.color) stripe = TRIM_COLORS[(car.id + 1) % n];
      trim.setColorAt(slot, color.set(stripe));
      // the jeepney's own matrix once; its parts are modeled full size, and
      // the wheels and lamps are offsets on it
      carMatrix.compose(
        pos.set(pose.x, 0, pose.z),
        quat.setFromAxisAngle(yAxis, pose.yaw),
        scl.set(1, 1, 1),
      );
      for (const mesh of [shell, trim, chrome, dark])
        mesh.setMatrixAt(slot, carMatrix);
      for (let k = 0; k < PER_VEHICLE; k++) {
        // the wheel at its axle, rolled and (at the front) steered, in a body's
        // frame, then turned onto the jeepney and carried with it
        wheelMatrix(wheelPose, JEEPNEY_WHEELS, k, travel, steer);
        wheels.setMatrixAt(
          slot * PER_VEHICLE + k,
          wheelPose.premultiply(JEEPNEY_TURN).premultiply(carMatrix),
        );
        const [lx, ly, lz] = JEEPNEY_LAMPS[k];
        placePart(lamps, slot * PER_VEHICLE + k, lx, ly, lz, 1, 1, 1);
      }
    }
    setTrafficSolids(trafficScratch);
    if (city) {
      // Three collision points cover the bus's full length for your own car.
      const bus = busMotion.pose;
      const n = 0;
      const truckStart = n + (busMotion.active ? 3 : 0);
      const truckActive = foodMotion.active;
      city.traffic.length = truckStart + (truckActive ? 3 : 0);
      if (truckActive) {
        const truck = foodMotion.pose;
        for (let k = 0; k < 3; k++) {
          const offset = (k - 1) * 1.5;
          const point = truckCollision[k];
          point[0] = truck.x + Math.cos(truck.yaw) * offset;
          point[1] = truck.z - Math.sin(truck.yaw) * offset;
          city.traffic[truckStart + k] = point;
        }
      }
      if (busMotion.active)
        for (let k = 0; k < 3; k++) {
          const offset = (k - 1) * 3;
          const x = bus.x + Math.cos(bus.yaw) * offset;
          const z = bus.z - Math.sin(bus.yaw) * offset;
          const point = busCollision[k];
          point[0] = x;
          point[1] = z;
          city.traffic[n + k] = point;
        }
      const heistAt = city.traffic.length;
      for (let k = 0; k < heistCars; k++)
        city.traffic[heistAt + k] = heistPoints[k];
      const chaseAt = city.traffic.length;
      for (let k = 0; k < chaseCars; k++)
        city.traffic[chaseAt + k] = chasePoints[k];
    }
    shell.count = trim.count = chrome.count = dark.count = jeepCount;
    wheels.count = lamps.count = jeepCount * PER_VEHICLE;
    bodies.flush();
    crashVisuals.flush();
    if (probing) setData(canvas.dataset, "trafficProbe", probe);
    for (const mesh of [shell, trim, chrome, dark, wheels, lamps]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // the bulbs only change with the light phase (skip while hidden)
    if (signals.visible) {
      const ew = signalAt(traffic.time, "ew");
      const ns = signalAt(traffic.time, "ns");
      const key = ew + ns;
      if (key !== phase.current) {
        phase.current = key;
        bulbs.forEach((b, i) => {
          const on = (b.axis === "ew" ? ew : ns) === b.light;
          signals.setColorAt(
            i,
            on ? color.set(LIT[b.light]).multiplyScalar(2.5) : color.set(DARK),
          );
        });
        if (signals.instanceColor) signals.instanceColor.needsUpdate = true;
      }
    }
  }, -1);

  return (
    <group visible={!HIDE_FOR_SHOT}>
      {crashVisuals.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      {bodies.all.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      {Object.entries(meshes).map(([name, mesh]) => (
        <primitive key={name} object={mesh} />
      ))}
    </group>
  );
}
