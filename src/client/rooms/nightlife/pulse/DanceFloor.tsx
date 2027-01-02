// Pulse's room lights, with a point light that throbs on the beat unless the
// player prefers reduced motion. Mounted by ../Pulse.tsx.
import { setGraded } from "../lightGrade.ts";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type * as THREE from "three";
import { roundAt } from "../../../../game/dance/battle.ts";
import { useReducedMotion } from "../../../motion.ts";
import { battle } from "./battleSession.ts";
import { DANCE } from "./layout.ts";

/**
 * Pulse's three room lights (a violet hemisphere fill, a magenta point over
 * the dance floor that throbs on the beat or spotlights Challenger A/B during
 * a dance battle, and a cyan point by the DJ); the key light comes from the
 * world.
 */
export function ClubLights() {
  const dance = useRef<THREE.PointLight>(null);
  const dj = useRef<THREE.PointLight>(null);
  const calm = useReducedMotion();
  useFrame(({ clock }) => {
    if (calm) return;
    const b = battle.get();
    if (b.phase === "active") {
      const snap = roundAt(b.elapsed);
      const pulse = Math.sin(clock.elapsedTime * 6) * 0.6;
      if (dance.current) {
        const boost =
          snap.spotlight === "a" || snap.spotlight === "both" ? 4.4 : 2.1;
        setGraded(dance.current, boost + pulse);
      }
      if (dj.current) {
        const boost =
          snap.spotlight === "b" || snap.spotlight === "both" ? 4.8 : 2.6;
        setGraded(dj.current, boost - pulse);
      }
      return;
    }
    if (dance.current)
      setGraded(dance.current, 3 + Math.sin(clock.elapsedTime * 4) * 1.2);
    if (dj.current) setGraded(dj.current, 4);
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
        ref={dj}
        position={[0, 2.4, -3.6]}
        color="#3fd8ff"
        intensity={4}
        distance={6}
      />
    </>
  );
}
