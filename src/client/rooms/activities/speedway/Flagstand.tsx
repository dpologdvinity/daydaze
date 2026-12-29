// Start/finish line and flagstand for the Speedway oval, part of
// `activities/speedway` (placed by `../Speedway.tsx`): a checkered start line,
// an overhead gantry with lights, and a scoring pylon with a checkered flag
// (Kenney models in `public/models/speedway/`). Everything is in the oval's
// local frame (meters, +z south, the cars run along +x at the line) and offset
// by `origin`.

import { useEffect } from "react";
import { useGLTF } from "@react-three/drei";
import { useCanvasTexture } from "./canvasTextures.ts";

/** The Kenney models (preloaded on import). */
const OVERHEAD_URL = "/models/speedway/overhead-lights.glb";
const FLAG_URL = "/models/speedway/flag-checkers.glb";
const PYLON_URL = "/models/speedway/pylon.glb";

useGLTF.preload(OVERHEAD_URL);
useGLTF.preload(FLAG_URL);
useGLTF.preload(PYLON_URL);

/**
 * The start/finish line (at x 0, z -40 in the track's local frame, spanning
 * the 14 m road), the gantry over it and the flagstand beside the road.
 * `origin` is the world x, z of the track's local zero (the Neon Oval's by
 * default). The models are cloned, so the shared cached glTFs stay intact.
 */
export function Flagstand({
  origin = [0, -84],
}: {
  origin?: readonly [number, number];
}) {
  const { scene: overhead } = useGLTF(OVERHEAD_URL);
  const { scene: flag } = useGLTF(FLAG_URL);
  const { scene: pylon } = useGLTF(PYLON_URL);

  // Checkered start/finish line texture (4x4 cells per tile, repeated to keep cells square)
  const checkered = useCanvasTexture(
    "start-finish",
    64,
    64,
    (ctx, w, h) => {
      const size = 16;
      for (let x = 0; x < w; x += size) {
        for (let y = 0; y < h; y += size) {
          ctx.fillStyle =
            (x / size + y / size) % 2 === 0 ? "#ffffff" : "#111111";
          ctx.fillRect(x, y, size, size);
        }
      }
    },
    true,
  );
  useEffect(() => {
    checkered.repeat.set(1, 14 / 2.4);
  }, [checkered]);

  return (
    <group position={[origin[0], 0, origin[1]]}>
      {/* Checkered start/finish line strip */}
      <mesh position={[0, 0.02, -40]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.4, 14]} />
        <meshBasicMaterial map={checkered} toneMapped={false} />
      </mesh>

      {/* Overhead truss spanning across the track */}
      <primitive
        object={overhead.clone(true)}
        position={[0, 0, -40]}
        scale={[7, 7, 7]}
        rotation={[0, Math.PI / 2, 0]}
      />

      {/* the flagstand stands behind the inner wall, off the racing surface */}
      <group position={[-4, 0, -28.5]}>
        <primitive
          object={pylon.clone(true)}
          scale={[0.15, 0.22, 0.15]}
          position={[0, 0, 0]}
        />
        <primitive
          object={flag.clone(true)}
          scale={[1.5, 1.5, 1.5]}
          position={[0, 0.9, 0]}
        />
      </group>
    </group>
  );
}
