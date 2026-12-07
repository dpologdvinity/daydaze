// SPIKE (throwaway): a first-person "VR" camera for the Starlight. While the
// player rides it, this takes the camera from the orbit rig (cameraHold),
// seats it at the rider's head, points it along the track, rolls it into
// turns, widens the lens with speed and lets her look around by dragging.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  newPose,
  rideProgress,
  RIDES,
  STARLIGHT_PROFILE,
  trackDistance,
  trackOf,
  trackPose,
  type RideState,
} from "../../../game/amusementPark.ts";
import { speedAt } from "../../../game/spikeCoaster.ts";
import { cameraHold } from "../../world/cameraHold.ts";
import type { Player } from "../../world/PlayerController.tsx";

const HOLD = "coaster-eyes";
const G = 9.81;
const EYE_UP = 0.8;
const EYE_FWD = 0.12;
const AHEAD = 2.5;
const UP = new THREE.Vector3(0, 1, 0);

export function CoasterEyes({
  ride,
  player,
  clock,
}: {
  ride: { current: RideState };
  player: Player;
  clock: THREE.Clock;
}) {
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const look = useRef({ yaw: 0, pitch: 0 });
  const roll = useRef(0);
  const s = useMemo(
    () => ({
      a: newPose(),
      b: newPose(),
      fwd: new THREE.Vector3(),
      left: new THREE.Vector3(),
      up: new THREE.Vector3(),
      right: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      base: new THREE.Quaternion(),
      want: new THREE.Quaternion(),
      lookQ: new THREE.Quaternion(),
      euler: new THREE.Euler(0, 0, 0, "YXZ"),
      fov: 70,
      riding: false,
    }),
    [],
  );

  useEffect(() => {
    let drag = false;
    const down = () => (drag = true);
    const up = () => (drag = false);
    const move = (e: PointerEvent) => {
      if (!drag || !s.riding) return;
      look.current.yaw = Math.max(
        -2.6,
        Math.min(2.6, look.current.yaw - e.movementX * 0.005),
      );
      look.current.pitch = Math.max(
        -1.3,
        Math.min(1.3, look.current.pitch - e.movementY * 0.005),
      );
    };
    canvas.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointermove", move);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointermove", move);
      if (cameraHold.by === HOLD) cameraHold.by = null;
    };
  }, [canvas, s]);

  useFrame((_, dt) => {
    const phase = ride.current;
    const on = phase.phase === "riding" && phase.ride === "starlight";
    if (!on) {
      if (s.riding) {
        s.riding = false;
        if (cameraHold.by === HOLD) cameraHold.by = null;
        look.current.yaw = look.current.pitch = roll.current = 0;
      }
      return;
    }
    s.riding = true;
    cameraHold.by = HOLD;
    const p = rideProgress(clock.elapsedTime - phase.start, phase.seconds);
    const d = trackDistance("starlight", p);
    const track = trackOf("starlight");
    // the track a little behind and ahead of her: the heading, and how fast it turns
    trackPose(track, d - AHEAD, s.a);
    trackPose(track, d + AHEAD, s.b);
    s.fwd.set(s.b.x - s.a.x, s.b.y - s.a.y, s.b.z - s.a.z).normalize();
    let dyaw = s.b.yaw - s.a.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    const speed = speedAt(
      STARLIGHT_PROFILE,
      p,
      RIDES.starlight.seconds.normal,
    );
    // banked like a real track: lean toward the inside of the turn so the
    // sideways push goes into the seat
    const aLat = (speed * speed * dyaw) / (2 * AHEAD);
    const wantRoll = Math.max(-1, Math.min(1, Math.atan2(aLat, G))) * 0.9;
    roll.current += (wantRoll - roll.current) * (1 - Math.exp(-dt * 6));
    s.left.crossVectors(UP, s.fwd).normalize();
    s.up
      .copy(UP)
      .multiplyScalar(Math.cos(roll.current))
      .addScaledVector(s.left, Math.sin(roll.current))
      .normalize();
    // keep the head's up perpendicular to the heading
    s.right.crossVectors(s.fwd, s.up).normalize();
    s.up.crossVectors(s.right, s.fwd).normalize();
    s.m.makeBasis(s.right, s.up, s.fwd.clone().negate());
    s.base.setFromRotationMatrix(s.m);
    s.euler.set(look.current.pitch, look.current.yaw, 0);
    s.lookQ.setFromEuler(s.euler);
    s.want.copy(s.base).multiply(s.lookQ);
    const seat = player.seat?.position;
    if (!seat) return;
    camera.position
      .copy(seat)
      .addScaledVector(s.up, EYE_UP)
      .addScaledVector(s.fwd, EYE_FWD);
    camera.quaternion.slerp(s.want, 1 - Math.exp(-dt * 14));
    // speed opens the lens: 70 degrees crawling up the lift, ~100 flat out
    if (camera instanceof THREE.PerspectiveCamera) {
      const target = 70 + Math.min(30, Math.max(0, speed - 5) * 1.4);
      s.fov += (target - s.fov) * (1 - Math.exp(-dt * 4));
      camera.fov = s.fov;
      camera.near = 0.05;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}
