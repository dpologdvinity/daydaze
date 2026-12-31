// Pulse's room lights, with a point light that throbs on the beat unless the
// player prefers reduced motion. Mounted by ../Pulse.tsx.
import { setGraded } from "../lightGrade.ts";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type * as THREE from "three";
import { useReducedMotion } from "../../../motion.ts";
import { DANCE } from "./layout.ts";

/**
 * Pulse's three room lights (a violet hemisphere fill, a magenta point over
 * the dance floor that throbs 3 +/- 1.2 four times every 2 pi seconds, and a
 * cyan point by the DJ); the key light comes from the world.
 */
export function ClubLights() {
  const dance = useRef<THREE.PointLight>(null);
  const calm = useReducedMotion();
  useFrame(({ clock }) => {
    if (dance.current && !calm)
      setGraded(dance.current, 3 + Math.sin(clock.elapsedTime * 4) * 1.2);
  });
  return (
    <>
      <hemisphereLight args={["#5a3cc0", "#40103a", 0.22]} />
      <pointLight
        ref={dance}
        position={[DANCE.x, 2.6, DANCE.y]}
        color="#ff2fa8"
        intensity={3}
        distance={8}
      />
      <pointLight
        position={[0, 2.4, -3.6]}
        color="#3fd8ff"
        intensity={4}
        distance={6}
      />
    </>
  );
}
