// Your own car on the city streets: parked from the save, entered on the Drive
// request or a tap (walking you over first), driven on a fixed-step session
// with interpolated rendering, and parked back into the save when you leave.
// Owns driving.session while you drive; also writes data-city-car, data-car-x
// and data-car-z on the canvas for tests.

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useCrashVisuals } from "./crashVisuals.ts";
import { carExtras } from "./carExtras.ts";
import {
  advanceCarApproach,
  approachStillOwned,
  cancelCarApproach,
  startCarApproach,
  stopCarApproach,
  type CarApproach,
} from "./carApproach.ts";
import { useEffect, useRef } from "react";
import type { Group } from "three";
import { clampToArea } from "../../../game/area.ts";
import {
  exitPoint,
  modsOf,
  REACH,
  type ParkedCar,
} from "../../../game/city/traffic/drive.ts";
import { CITY_AREA } from "../../../game/city/layout.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import { advance } from "../../../game/driving/fixedStep.ts";
import { applyRushInput } from "../../../game/effects/rush.ts";
import { liveRush } from "../../effects/rush.ts";
import { playSoundFile } from "../../../audio/soundFiles.ts";
import { playVehicleImpact } from "../../../audio/vehicleImpact.ts";
import { carById, ROAD_CARS } from "../../../game/driving/roster.ts";
import {
  startCity,
  stepSession,
  stepCrashScene,
  type CitySession,
} from "../../../game/speedway/session.ts";
import {
  fishing,
  leave as leaveFishing,
} from "../../rooms/water/marina/session.ts";
import { CarMesh } from "../../rooms/activities/speedway/CarMesh.tsx";
import { ChaseCamera } from "../../rooms/activities/speedway/ChaseCamera.tsx";
import { driving, releaseControls } from "../../world/driving.ts";
import {
  placePlayer,
  walkTo,
  type Player,
} from "../../world/PlayerController.tsx";
import { courierImpact } from "../events/courierDesk.ts";
import { crashHeat } from "../../world/heat.ts";
import { setData } from "../../world/dataset.ts";
import { reactingNow } from "../../world/reaction.ts";
import {
  CHECKPOINT_INTERVAL_MS,
  shouldSaveCarCheckpoint,
} from "../../../game/city/traffic/carCheckpoint.ts";
import { useCityWeather } from "../weather/daylight.ts";
import { injuryDesk } from "../../world/injury.ts";

// Scratch input mutated each frame with active rush scaling (zero alloc).
const rushInput = { throttle: 0, brake: 0, steer: 0 };

// The car drawn when the saved car id is no longer on the roster.
const FALLBACK = ROAD_CARS[0];

// The save-file form of a driving session: where the car stands, its fuel and wear.
function parkedSession(s: CitySession): ParkedCar {
  return {
    ...s.mods,
    id: s.spec.id,
    color: s.color,
    at: [s.car.position[0], s.car.position[1]],
    yaw: s.car.yaw,
    fuel: s.fuel,
    damage: s.damage,
  };
}

// Hands a session's pending crash results to the rest of the game once: courier
// cargo damage, impact sounds, the injury cue and police heat, then clears them.
function publishCrashEffects(s: CitySession): void {
  if (s.cargoDamage > 0) {
    courierImpact.report?.(s.cargoDamage);
    s.cargoDamage = 0;
  }
  if (s.parkedCrashSound || s.trafficCrashSound) {
    const parked = s.parkedCrashSound >= s.trafficCrashSound;
    playVehicleImpact(
      Math.max(s.parkedCrashSound, s.trafficCrashSound),
      parked && s.parkedCrashScrape,
    );
    s.parkedCrashSound = 0;
    s.parkedCrashScrape = false;
    s.trafficCrashSound = 0;
  }
  if (s.injuryImpact) {
    s.injuryImpact = false;
    injuryDesk.onImpact?.();
  }
  if (s.crashHeat <= 0) return;
  crashHeat(s.crashHeat);
  s.crashHeat = 0;
}

/**
 * Your own car on the city streets: parked where you left it until the
 * dock's Drive button (or a tap on it) walks you over and puts you behind
 * the wheel. The chase camera follows; Leave the car parks it where it
 * stands and you step out onto the sidewalk side.
 */
export function PlayerCar({
  player,
  parked,
  onPark,
}: {
  player: Player;
  parked: ParkedCar;
  onPark: (car: ParkedCar) => void;
}) {
  const crashVisuals = useCrashVisuals(1);
  const { rain } = useCityWeather();
  const { lights } = carExtras.use();
  const canvas = useThree((s) => s.gl.domElement);
  const group = useRef<Group>(null);
  const spec = carById(parked.id) ?? FALLBACK;
  // walking over to the car, to get in on arrival
  const approach = useRef<CarApproach | null>(null);
  const session = useRef<CitySession | null>(null);
  const live = useRef(false);
  const onFootIncident = useRef<CitySession | null>(null);
  const onParkRef = useRef(onPark);
  onParkRef.current = onPark;
  const lastSaved = useRef<{ car: ParkedCar; at: number } | null>(null);

  useEffect(() => {
    live.current = true;
    const flushCheckpoint = () => {
      const s = session.current;
      if (!s) return;
      const snap = parkedSession(s);
      lastSaved.current = { car: snap, at: performance.now() };
      onParkRef.current(snap);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushCheckpoint();
    };
    window.addEventListener("pagehide", flushCheckpoint);
    window.addEventListener("beforeunload", flushCheckpoint);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      live.current = false;
      window.removeEventListener("pagehide", flushCheckpoint);
      window.removeEventListener("beforeunload", flushCheckpoint);
      document.removeEventListener("visibilitychange", onVisibility);
      stopCarApproach();
      approach.current = null;
      flushCheckpoint();
      if (driving.session?.kind === "city") driving.session = null;
      // a request kept for a knock-down must not outlive the city
      if (driving.request === "city-drive") driving.request = null;
      session.current = null;
      lastSaved.current = null;
      releaseControls();
    };
  }, []);

  // made once per render so the frame loop allocates no callback
  const walkToCar = (pt: Vec2) => walkTo(player, CITY_AREA, pt);

  // Starts a driving session from the parked car (unless she sits in a bus or taxi seat).
  const getIn = () => {
    if (!spec || (player.seat && !player.sitting)) return;
    player.seat = null;
    player.sitting = false;
    const s = startCity(
      spec,
      parked.color,
      parked.at,
      parked.yaw,
      parked.fuel,
      modsOf(parked),
      parked.damage,
    );
    const stopped = onFootIncident.current;
    if (stopped?.incident) {
      Object.assign(s.incidentBuffer, stopped.incident);
      s.incident = s.incidentBuffer;
    }
    onFootIncident.current = null;
    session.current = s;
    driving.session = s;
    void playSoundFile("car-door-close", 0.75);
    lastSaved.current = { car: parkedSession(s), at: performance.now() };
    stopCarApproach();
    approach.current = null;
    releaseControls();
  };

  // Ends the session: parks the car where it stands and puts her on the sidewalk side.
  const getOut = (s: CitySession) => {
    publishCrashEffects(s);
    driving.session = null;
    session.current = null;
    releaseControls();
    const [x, z] = clampToArea(CITY_AREA, exitPoint(s.car));
    placePlayer(player, x, z);
    void playSoundFile("car-door-open", 0.75);
    if (s.incident) onFootIncident.current = s;
    lastSaved.current = null;
    onParkRef.current(parkedSession(s));
  };

  // Draws the scuffs and smoke for the car's damage at its pose; `yaw` is the
  // walk convention (0 faces +z), like the car group's rotation.
  function drawDamage(
    x: number,
    z: number,
    yaw: number,
    damage: number,
    time: number,
  ): void {
    crashVisuals.reset();
    crashVisuals.put(
      x,
      z,
      yaw,
      spec.length / 2,
      spec.width / 2,
      damage,
      false,
      time,
    );
    crashVisuals.flush();
  }

  useFrame(({ clock }, dt) => {
    if (!live.current) return;
    const stopped = onFootIncident.current;
    if (stopped) {
      advance(stopped.clock, dt, () =>
        stepCrashScene(
          stopped,
          player.pos.x,
          player.pos.z,
          player.walk.target === null,
        ),
      );
      publishCrashEffects(stopped);
      if (!stopped.incident) onFootIncident.current = null;
    }
    const g = group.current;
    const near =
      Math.hypot(
        player.walk.pos[0] - parked.at[0],
        player.walk.pos[1] - parked.at[1],
      ) <= REACH;
    const request = driving.request;
    if (fishing.get().phase !== "off") {
      cancelCarApproach(player.walk, approach.current?.target ?? null);
      // the walk target may already be gone, so drop the door guard too
      if (approach.current) stopCarApproach();
      approach.current = null;
      if (request === "city-drive") {
        leaveFishing();
        return;
      }
    }
    if (request === "city-drive" || request === "leave") {
      driving.request = null;
      if (request === "leave") {
        if (session.current) getOut(session.current);
      } else if (!session.current) {
        if (reactingNow()) {
          // knocked down: the reaction drops every walk target while it plays,
          // so keep the request until she is back on her feet
          driving.request = request;
        } else if (near) getIn();
        else {
          approach.current = startCarApproach(
            player.walk,
            exitPoint({ position: parked.at, yaw: parked.yaw, speed: 0 }),
            walkToCar,
          );
        }
      }
    }
    // follow planned street waypoints to the car
    if (approach.current && !session.current) {
      // a click near the car replaces the approach instead of boarding
      if (near && approachStillOwned(player.walk, approach.current.target)) {
        approach.current = null;
        // getIn can decline (a bus or taxi seat), so drop the door guard here
        stopCarApproach();
        getIn();
      } else if (
        !advanceCarApproach(player.walk, approach.current, walkToCar)
      ) {
        approach.current = null;
      }
    }
    setData(canvas.dataset, "cityCar", session.current ? "driving" : "parked");
    const s = session.current;
    if (s) s.wetness = rain;
    if (!g) return;
    if (!s) {
      g.visible = true;
      g.position.set(parked.at[0], 0, parked.at[1]);
      g.rotation.y = parked.yaw;
      drawDamage(
        parked.at[0],
        parked.at[1],
        parked.yaw,
        parked.damage ?? 0,
        clock.elapsedTime,
      );
      return;
    }
    let alpha = s.trafficAlpha;
    s.trafficAlpha = null;
    // Traffic can still be suspended while its models load.
    if (alpha === null) {
      s.fleet = null;
      s.steerScale = liveRush.steerScale;
      applyRushInput(driving.input, liveRush, rushInput);
      alpha = advance(s.clock, dt * liveRush.timescale, () =>
        stepSession(s, rushInput),
      );
    }
    publishCrashEffects(s);
    const nowMs = performance.now();
    const prevSaved = lastSaved.current;
    if (!prevSaved || nowMs - prevSaved.at >= CHECKPOINT_INTERVAL_MS) {
      const snap = parkedSession(s);
      const elapsed = prevSaved ? nowMs - prevSaved.at : CHECKPOINT_INTERVAL_MS;
      if (shouldSaveCarCheckpoint(prevSaved?.car ?? null, snap, elapsed)) {
        lastSaved.current = { car: snap, at: nowMs };
        onParkRef.current(snap);
      }
    }
    const a = s.prev;
    const b = s.car;
    const x = a.position[0] + (b.position[0] - a.position[0]) * alpha;
    const z = a.position[1] + (b.position[1] - a.position[1]) * alpha;
    const turn = b.yaw - a.yaw;
    g.visible = true;
    g.position.set(x, 0, z);
    g.rotation.y = a.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * alpha;
    drawDamage(x, z, g.rotation.y, s.damage, clock.elapsedTime);
    // the city streams around (and traffic yields to) wherever the car is
    placePlayer(player, x, z);
    canvas.dataset.carX = x.toFixed(1);
    canvas.dataset.carZ = z.toFixed(1);
  });

  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || session.current) return;
    e.stopPropagation();
    driving.request = "city-drive";
  };

  return (
    <group onClick={tap}>
      {spec && (
        <CarMesh
          key={`${spec.id}${parked.color}`}
          spec={spec}
          color={parked.color}
          mods={parked}
          beams={lights}
          ref={group}
        />
      )}
      {crashVisuals.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <ChaseCamera target={group} />
    </group>
  );
}
