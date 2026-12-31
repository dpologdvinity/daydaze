// Pulse's set as a component: the merged shell and fixtures (see ./build.ts),
// the bar-back's bottles, the neon logo, the LED wall behind the DJ and the
// mirror ball. Only the LED wall (one scrolling texture offset) and the ball
// move (both hold still under reduced motion). Mounted by ../Pulse.tsx; the
// MirrorBall here is also used by La Noche, the Karaoke Loft, the roller rink
// and Sugar Rush.

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useReducedMotion } from "../../../motion.ts";
import { Kit } from "../../shops/food/real/kit.ts";
import { Bottles, type ShelfRow } from "../../shared/Bottles.tsx";
import { DECO, NeonText } from "../../shared/Neon.tsx";
import { canvasTex, neonMat } from "../../shared/materials.ts";
import { buildPulse } from "./build.ts";
import { BACK_Z, WALL_X } from "./layout.ts";

// the mirror ball's facets, as a scatter of bright and dim squares
const DISCO = new THREE.MeshBasicMaterial({
  map: canvasTex(64, 64, (ctx) => {
    for (let x = 0; x < 64; x += 4)
      for (let y = 0; y < 64; y += 4) {
        const v = (x * 7 + y * 13) % 11;
        ctx.fillStyle = v > 6 ? "#e8d8ff" : v > 3 ? "#8f9fe0" : "#2a2840";
        ctx.fillRect(x, y, 4, 4);
      }
  }),
  toneMapped: false,
});

// the bar-back's two shelves, in the frame of <Bottles>: x runs along the
// wall (minus room z), z out from it
// y (meters) of each shelf row
const SHELVES = [1.5, 2.1];
const ROWS: readonly ShelfRow[] = SHELVES.map((y) => ({
  x0: -2.7,
  x1: 2.7,
  y,
  z: 0.15,
  count: 12,
}));

/** A wall of LED pixels behind the DJ (7.2 x 2.1 m, flat on the back wall), scrolling sideways: one texture offset. */
function LedWall() {
  const calm = useReducedMotion();
  const tex = useMemo(
    () =>
      canvasTex(
        512,
        128,
        (ctx) => {
          // flowing magenta, violet and cyan bands, like a visualizer loop
          ctx.fillStyle = "#06060a";
          ctx.fillRect(0, 0, 512, 128);
          const bands: readonly [string, number, number][] = [
            ["#ff2f9a", 0.3, 0.9],
            ["#9b5cff", 0.5, 0.7],
            ["#3fd8ff", 0.7, 0.55],
          ];
          bands.forEach(([hex, y0, amp], k) => {
            ctx.strokeStyle = hex;
            ctx.lineWidth = 9;
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            for (let x = 0; x <= 512; x += 4) {
              const y =
                128 * y0 +
                Math.sin((x / 512) * Math.PI * 4 + k * 2) * 128 * 0.22 * amp;
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          });
          ctx.globalAlpha = 1;
          // the pixel grid: dark gaps every 4 px, as on a real LED panel
          ctx.fillStyle = "#06060a";
          for (let x = 0; x < 512; x += 4) ctx.fillRect(x, 0, 1, 128);
          for (let y = 0; y < 128; y += 4) ctx.fillRect(0, y, 512, 1);
        },
        [1, 1],
      ),
    [],
  );
  useFrame(({ clock }) => {
    if (!calm) tex.offset.x = (clock.elapsedTime * 0.05) % 1;
  });
  return (
    <mesh position={[0, 2.5, BACK_Z + 0.12]}>
      <planeGeometry args={[7.2, 2.1]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

/** The static room, the bar-back's bottles, the LED wall and the neon logo. */
export function PulseSet() {
  const set = useMemo(() => {
    const kit = new Kit();
    buildPulse(kit);
    return kit.build();
  }, []);
  return (
    <>
      <primitive object={set} />
      <group position={[-(WALL_X - 0.1), 0, 0]} rotation-y={Math.PI / 2}>
        <Bottles rows={ROWS} seed={5} />
      </group>
      <LedWall />
      <NeonText
        text="PULSE"
        color="#ff4fb3"
        font={DECO}
        width={3.2}
        k={4}
        position={[0, 4.15, BACK_Z + 0.14]}
      />
    </>
  );
}

/** A mirror ball hung over a dance floor: `position` is its center. */
export function MirrorBall({
  position = [0, 3.2, 1.2],
  pole = 1.1,
}: {
  position?: [number, number, number];
  /** Length of the hanging pole above the ball, meters (shorter under a low ceiling). */
  pole?: number;
}) {
  const ball = useRef<THREE.Mesh>(null);
  const calm = useReducedMotion();
  useFrame(({ clock }) => {
    if (ball.current && !calm)
      ball.current.rotation.y = clock.elapsedTime * 0.5;
  });
  return (
    <group position={position}>
      <mesh ref={ball} material={DISCO}>
        <sphereGeometry args={[0.38, 14, 10]} />
      </mesh>
      <mesh position-y={pole / 2} material={neonMat("#9a96ac", 0.6)}>
        <cylinderGeometry args={[0.012, 0.012, pole, 6]} />
      </mesh>
    </group>
  );
}
