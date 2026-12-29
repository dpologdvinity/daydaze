// A mirror ball kept for the roller rink and Sugar Rush, which still hang it
// (RollerRink.tsx and SugarRush.tsx). Pulse itself, La Noche and the Karaoke
// Loft use the near-identical MirrorBall in ./Set.tsx (it takes a position and
// has a longer pole); the club's own walls and LED wall are in ./build.ts.
// Materials are module-level and shared.

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { useReducedMotion } from "../../../motion.ts";
import { canvasTex, neonMat } from "../../shared/materials.ts";

// the mirror ball's facets, as a scatter of bright and dim squares
const DISCO = new THREE.MeshBasicMaterial({
  map: canvasTex(64, 64, (ctx) => {
    for (let x = 0; x < 64; x += 4)
      for (let y = 0; y < 64; y += 4) {
        const v = (x * 7 + y * 13) % 11;
        ctx.fillStyle = v > 6 ? "#ffffff" : v > 3 ? "#9fb8ff" : "#33304a";
        ctx.fillRect(x, y, 4, 4);
      }
  }),
  toneMapped: false,
});

/** A mirror ball fixed at [0, 3.2, 1.2] over the dance floor, its facets turning in the light (still under reduced motion). */
export function MirrorBall() {
  const ball = useRef<THREE.Mesh>(null);
  const calm = useReducedMotion();
  useFrame(({ clock }) => {
    if (ball.current && !calm)
      ball.current.rotation.y = clock.elapsedTime * 0.5;
  });
  return (
    <group position={[0, 3.2, 1.2]}>
      <mesh ref={ball} material={DISCO}>
        <sphereGeometry args={[0.38, 14, 10]} />
      </mesh>
      <mesh position-y={0.55} material={neonMat("#c9b7d8", 0.6)}>
        <cylinderGeometry args={[0.012, 0.012, 0.6, 6]} />
      </mesh>
    </group>
  );
}
