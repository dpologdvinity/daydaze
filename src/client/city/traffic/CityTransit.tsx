// Downloaded Line 1 bus and stops. The pure timetable owns motion; this scene
// validates requests, carries the existing ride seat, and follows with a camera.
import { Html, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { HIDE_FOR_SHOT } from "./Traffic.tsx";
import * as THREE from "three";
import {
  BUS_STOPS,
  busAt,
  busRiderAt,
  busRiderScheduled,
  BUS_CYCLE,
  busStopPhase,
  canBoard,
  canGetOff,
  nextBusIn,
} from "../../../game/city/traffic/transit.ts";
import { placePlayer, type Player } from "../../world/PlayerController.tsx";
import { cameraHold } from "../../world/cameraHold.ts";
import { driving } from "../../world/driving.ts";
import { isSceneReady } from "../../world/ready.ts";
import { useDetail } from "../../world/quality.ts";
import { playSoundFile, setLoop } from "../../../audio/soundFiles.ts";
import {
  busAudioFrame,
  type BusAudioState,
} from "../../../audio/streetAudio.ts";
import { Doll } from "../../avatar/Doll.tsx";
import { PEDESTRIANS } from "../../../game/city/crowd/pedestrians.ts";
import { partsOf, dimMeshes } from "../street/CityFurniture.tsx";
import { useCityHour, useDaylight } from "../weather/daylight.ts";
import { busMotion, busRide } from "./busRide.ts";
import {
  useTransitModels,
  resetTransit,
  placeTransit,
  updateTransit,
  type TransitModel,
} from "./transitModels.ts";
import { setData } from "../../world/dataset.ts";

// The one instanced transit model drawn here (the stop shelter loads separately).
const KINDS: readonly TransitModel[] = ["bus"];
// Public URL of the bus shelter model, instanced at every stop.
const STOP_URL = "/models/street/busstop.glb";

/**
 * A waiting or alighting passenger at bus stop `stop`: a doll that walks to or
 * from the shelter in step with the bus's arrival and appears only on the
 * cycles `busRiderScheduled` picks for the `hour`. `origin` is the timestamp
 * (seconds) the bus clock started at.
 */
function Rider({
  stop,
  leaving,
  origin,
  hour,
}: {
  stop: number;
  leaving: boolean;
  origin: React.RefObject<number | null>;
  hour: number;
}) {
  const group = useRef<THREE.Group>(null);
  const pose = useMemo(() => ({ x: 0, z: 0, yaw: 0, stop: -1, next: 0 }), []);
  const walk = useMemo(() => ({ current: { speed: 1.2 } }), []);
  const scheduled = useRef({ cycle: -Infinity, visible: false });
  useFrame(() => {
    if (!group.current || origin.current === null) return;
    const seconds = performance.now() / 1000 - origin.current;
    const moving = busRiderAt(seconds, stop, leaving, pose);
    if (moving) {
      const phase = busStopPhase(seconds, stop);
      const arrival = seconds - phase + (phase > BUS_CYCLE - 5 ? BUS_CYCLE : 0);
      const cycle = Math.round(arrival / BUS_CYCLE);
      if (scheduled.current.cycle !== cycle) {
        scheduled.current.cycle = cycle;
        scheduled.current.visible = busRiderScheduled(
          cycle,
          stop,
          leaving,
          hour,
        );
      }
    }
    const visible = moving && scheduled.current.visible;
    group.current.visible = visible;
    if (visible) {
      group.current.position.set(pose.x, 0, pose.z);
      group.current.rotation.y = pose.yaw;
    }
  });
  return (
    <group ref={group} visible={false}>
      <Doll
        look={
          PEDESTRIANS[(stop * 2 + Number(leaving)) % PEDESTRIANS.length].look
        }
        mood="idle"
        walk={walk}
        seed={220 + stop * 2 + Number(leaving)}
      />
    </group>
  );
}
/**
 * The Line 1 bus, its stops and passengers. Each frame it advances the bus
 * along the pure timetable, handles board and leave requests from BusPanel
 * (`busMotion.request`), carries and films her while she rides, and publishes
 * `busRide` for the panel. The bus clock starts when this mounts (per player,
 * not shared across the network).
 */
export function CityTransit({ player }: { player: Player }) {
  const low = useDetail() === "low";
  const { models, all } = useTransitModels(KINDS, 4);
  const shelter = useGLTF(STOP_URL);
  const stopMeshes = useMemo(
    () => partsOf(shelter.scene, null, BUS_STOPS.length),
    [shelter],
  );
  const { neon } = useDaylight();
  const hour = useCityHour();
  useEffect(() => dimMeshes(stopMeshes, 1 - 0.55 * neon), [stopMeshes, neon]);
  useEffect(() => {
    const matrix = new THREE.Matrix4(),
      p = new THREE.Vector3(),
      q = new THREE.Quaternion();
    for (const mesh of stopMeshes) {
      BUS_STOPS.forEach((stop, i) => {
        matrix.compose(
          p.set(stop.at[0], 0, stop.at[1]),
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), stop.yaw),
          new THREE.Vector3(1, 1, 1),
        );
        mesh.setMatrixAt(i, matrix);
      });
      mesh.count = BUS_STOPS.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
    return () => {
      for (const mesh of stopMeshes) {
        mesh.geometry.dispose();
        for (const m of [mesh.material].flat()) m.dispose();
        mesh.dispose();
      }
    };
  }, [stopMeshes]);
  const origin = useRef<number | null>(null);
  const riding = useRef(false);
  const lastStop = useRef(0);
  const seat = useMemo(
    () => ({ position: new THREE.Vector3(), yaw: 0, sit: true }),
    [],
  );
  const eye = useMemo(() => new THREE.Vector3(), []);
  const aim = useMemo(() => new THREE.Vector3(), []);
  const at = useMemo<[number, number]>(() => [0, 0], []);
  const carried = useMemo<[number, number]>(() => [0, 0], []);
  const shown = busRide.use();
  useEffect(() => {
    const audio: BusAudioState = { stop: null };
    const timer = window.setInterval(() => {
      const pose = busMotion.pose;
      const distance = Math.hypot(player.pos.x - pose.x, player.pos.z - pose.z);
      const frame = busAudioFrame(
        audio,
        busMotion.active,
        pose.stop,
        distance,
        riding.current,
      );
      setLoop("bus-idle-recording", frame.idle);
      setLoop("bus-moving-recording", frame.moving);
      if (frame.door > 0) {
        if (frame.cue === "arrive") {
          void playSoundFile("transit-air-brake", frame.door * 0.75);
          void playSoundFile("transit-door-open", frame.door);
        } else if (frame.cue === "depart") {
          void playSoundFile("transit-door-close", frame.door);
        }
      }
    }, 250);
    return () => {
      window.clearInterval(timer);
      setLoop("bus-idle-recording", 0);
      setLoop("bus-moving-recording", 0);
    };
  }, [player]);

  useEffect(
    () => () => {
      riding.current = false;
      if (player.seat === seat) player.seat = null;
      if (cameraHold.by === "city-bus") cameraHold.by = null;
      busMotion.active = false;
      busMotion.request = null;
      busRide.set({ riding: false, near: -1, stop: -1 });
    },
    [player, seat],
  );
  useFrame(({ camera, gl }) => {
    if (!isSceneReady()) return;
    const now = performance.now() / 1000;
    if (origin.current === null) origin.current = now;
    const t = now - origin.current;
    busMotion.active = true;
    busMotion.seconds = t;
    const pose = busMotion.pose;
    at[0] = player.pos.x;
    at[1] = player.pos.z;
    let near = -1,
      distance = 10;
    for (let i = 0; i < BUS_STOPS.length; i++) {
      const s = BUS_STOPS[i];
      const d = Math.hypot(at[0] - s.at[0], at[1] - s.at[1]);
      if (d < distance) {
        near = i;
        distance = d;
      }
    }
    const request = busMotion.request;
    busMotion.request = null;
    if (
      request === "board" &&
      near >= 0 &&
      canBoard(
        pose,
        near,
        at,
        !!driving.session ||
          !!driving.passenger ||
          !!player.seat ||
          player.walk.leaving,
      )
    ) {
      riding.current = true;
      player.walk.target = null;
      player.sitting = false;
      player.seat = seat;
      cameraHold.by = "city-bus";
    }
    if (riding.current && pose.stop >= 0) lastStop.current = pose.stop;
    if (request === "leave" && riding.current && canGetOff(pose)) {
      riding.current = false;
      player.seat = null;
      player.walk.target = null;
      const s = BUS_STOPS[pose.stop];
      placePlayer(player, s.at[0], s.at[1]);
      cameraHold.by = null;
      near = pose.stop;
    }
    // Honor the stop the player saw when clicking, before advancing its clock.
    busAt(t, pose);
    if (riding.current) {
      // A fresh arrival or another interaction releasing the seat ends the ride.
      if (player.seat !== seat) {
        riding.current = false;
        cameraHold.by = null;
        const s = BUS_STOPS[lastStop.current];
        placePlayer(player, s.at[0], s.at[1]);
      } else {
        carried[0] = pose.x;
        carried[1] = pose.z;
        player.walk.pos = carried;
        player.before.pos = carried;
        player.pos.set(pose.x, 0, pose.z);
        player.acc = 0;
        seat.position.set(pose.x, 1.1, pose.z);
        seat.yaw = pose.yaw + Math.PI / 2;
        const dx = Math.cos(pose.yaw),
          dz = -Math.sin(pose.yaw);
        eye.set(pose.x - dx * 13 - dz * 6, 7, pose.z - dz * 13 + dx * 6);
        aim.set(pose.x + dx * 3, 1.7, pose.z + dz * 3);
        camera.position.copy(eye);
        camera.lookAt(aim);
      }
    }
    if (driving.session || driving.passenger) near = -1;
    // A readable sign within reach; boarding itself is restricted to four meters.
    if (near >= 0 && distance > 4 && !riding.current) near = -1;
    const eta = near < 0 ? 0 : Math.ceil(nextBusIn(t, near));
    const state = busRide.get();
    if (
      state.riding !== riding.current ||
      state.near !== near ||
      state.stop !== pose.stop ||
      state.next !== pose.next ||
      state.eta !== eta
    )
      busRide.set({
        riding: riding.current,
        near,
        stop: pose.stop,
        next: pose.next,
        eta,
      });
    resetTransit(all);
    placeTransit(
      models,
      0,
      pose.x,
      pose.z,
      pose.yaw,
      Math.hypot(pose.x - player.pos.x, pose.z - player.pos.z),
      low,
    );
    updateTransit(all);
    const dom = gl.domElement.dataset;
    setData(dom, "busRide", riding.current ? "riding" : "on-foot");
    setData(dom, "busStop", String(pose.stop));
    setData(dom, "busX", pose.x.toFixed(2));
    setData(dom, "busZ", pose.z.toFixed(2));
  });
  const stop = BUS_STOPS[shown.near];
  return (
    <>
      {stopMeshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      {BUS_STOPS.map((_, i) => (
        <Rider key={i} stop={i} leaving={false} origin={origin} hour={hour} />
      ))}
      {BUS_STOPS.map((_, i) => (
        <Rider
          key={`leave-${i}`}
          stop={i}
          leaving
          origin={origin}
          hour={hour}
        />
      ))}
      <group visible={!HIDE_FOR_SHOT}>
        {all.map((mesh) => (
          <primitive key={mesh.uuid} object={mesh} />
        ))}
      </group>
      {stop && !shown.riding && (
        <Html
          position={[stop.at[0], 3.6, stop.at[1]]}
          center
          distanceFactor={18}
          zIndexRange={[10, 0]}
        >
          <div className="bus-stop-sign">
            1 · {stop.name}
            <br />
            {shown.stop === shown.near
              ? "Doors open"
              : `Next bus in ${shown.eta} s`}
          </div>
        </Html>
      )}
    </>
  );
}

useGLTF.preload(STOP_URL);
