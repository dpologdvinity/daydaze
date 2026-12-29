// The substation the grid crew works at while a blackout is on (game/city/
// events/blackout.ts, `SUBSTATION`): a transformer cabinet under a flickering
// blue-white emergency beacon, so a player in the dark can find where to help
// out. It mounts only during a blackout (two meshes, no real light: the
// beacon is an unlit material), and the flicker stands still under reduced
// motion. The city's sagging signs and windows are in CityScene.tsx.

import { useFrame } from "@react-three/fiber";
import { useRef, useState, type ReactElement } from "react";
import * as THREE from "three";
import {
  SUBSTATION,
  blackoutInto,
  emergencyFlicker,
} from "../../../game/city/events/blackout.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import { useReducedMotion } from "../../motion.ts";
import { blackoutClock } from "./eventClocks.ts";

/** Cabinet size (m): wide, deep, tall. */
const CABINET: readonly [number, number, number] = [3, 2.4, 2];
/** The beacon column's height and radius, m. */
/** (m) */
const BEACON_HEIGHT = 9;
const BEACON_RADIUS = 0.18;

/** The substation cabinet and its beacon, present only during a blackout. */
export function GridEvents(): ReactElement | null {
  const calm = useReducedMotion();
  const [on, setOn] = useState(false);
  const beacon = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    const t = blackoutClock();
    const live = blackoutInto(t) !== null;
    if (live !== on) setOn(live);
    if (beacon.current)
      beacon.current.opacity = calm ? 0.7 : emergencyFlicker(wallSeconds());
  });
  if (!on) return null;
  return (
    <group position={[SUBSTATION[0], 0, SUBSTATION[1]]} name="substation">
      <mesh position={[0, CABINET[1] / 2, 0]}>
        <boxGeometry args={CABINET} />
        <meshStandardMaterial color="#59606b" roughness={0.7} />
      </mesh>
      <mesh position={[0, CABINET[1] + BEACON_HEIGHT / 2, 0]}>
        <cylinderGeometry
          args={[BEACON_RADIUS, BEACON_RADIUS, BEACON_HEIGHT, 8]}
        />
        <meshBasicMaterial
          ref={beacon}
          color="#a8ccff"
          transparent
          opacity={0.7}
          depthWrite={false}
          fog={false}
        />
      </mesh>
    </group>
  );
}
