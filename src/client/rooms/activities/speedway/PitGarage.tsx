// The Speedway pit garage, part of `activities/speedway` (mounted by
// `../Speedway.tsx`): an open-front shell with its bench and fittings, behind
// the apron's left corner, and the bay lines painted on the apron in front of
// it. Room coordinates: meters, +z south; the garage's back wall is north
// (-z) and its open front faces south toward the apron.
import type { Vec2 } from "../../../../game/core/walk.ts";
import { Boxes } from "./Boxes.tsx";
import { useCanvasTexture } from "./canvasTextures.ts";
import { NEON } from "./neon.ts";
import { pitMarkingPaint, posterPaint } from "./speedwayArt.ts";
import type { Box } from "./strips.ts";
import { SHELL, TYRES } from "./pitGarageLayout.ts";
import { Tyres } from "./Tyres.tsx";

/** Where the garage's local origin (its floor center) sits in the room: x -15.5, z -12. */
export const GARAGE_ORIGIN: Vec2 = [-15.5, -12];

/** Wall and bench color, and the darker trim for the door housing and bench. */
const PAINT = "#17132e";

/** Unlit neon pieces (door edges, ceiling strips, roof sign strip). */
const GLOW: Box[] = [
  // pink door edges and the rolled door's lit bottom bar
  {
    x: -2.85,
    y: 0,
    z: 2.5,
    yaw: 0,
    length: 0.12,
    height: 3.5,
    depth: 0.1,
    color: NEON.pink,
  },
  {
    x: 2.85,
    y: 0,
    z: 2.5,
    yaw: 0,
    length: 0.12,
    height: 3.5,
    depth: 0.1,
    color: NEON.pink,
  },
  {
    x: 0,
    y: 3.5,
    z: 2.5,
    yaw: 0,
    length: 5.6,
    height: 0.1,
    depth: 0.1,
    color: NEON.pink,
  },
  // ceiling strip lights, unlit boxes so they cost no real light
  {
    x: -1.2,
    y: 3.78,
    z: 0.5,
    yaw: 0,
    length: 1.6,
    height: 0.05,
    depth: 0.2,
    color: NEON.cyan,
  },
  {
    x: 1.6,
    y: 3.78,
    z: -0.6,
    yaw: 0,
    length: 1.6,
    height: 0.05,
    depth: 0.2,
    color: NEON.pink,
  },
  // sign strip on the roof
  {
    x: 0,
    y: 4.2,
    z: 2.2,
    yaw: 0,
    length: 5.6,
    height: 0.3,
    depth: 0.1,
    color: NEON.cyan,
  },
];
/**
 * A dark garage with an open front: a bench, tires and a poster inside, the
 * door rolled up; and the 12 x 6 m bay-line decal (bays 7 to 9) painted on
 * the apron 3.5 to 9.5 m south of the garage's center.
 */
export function PitGarage() {
  const poster = useCanvasTexture("poster", 256, 256, posterPaint);
  const markings = useCanvasTexture("pit-markings", 768, 384, pitMarkingPaint);
  return (
    <group position={[GARAGE_ORIGIN[0], 0, GARAGE_ORIGIN[1]]}>
      <Boxes boxes={SHELL} color={PAINT} />
      <Boxes boxes={GLOW} glow />
      <Tyres tyres={TYRES} />
      <mesh position={[0, 2.1, -2.26]}>
        <planeGeometry args={[2.6, 2.6]} />
        <meshBasicMaterial map={poster} toneMapped={false} />
      </mesh>
      {/* bay lines painted on the apron in front of the garage */}
      <mesh position={[0, 0.02, 6.5]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[12, 6]} />
        <meshStandardMaterial
          map={markings}
          transparent
          depthWrite={false}
          roughness={0.6}
        />
      </mesh>
    </group>
  );
}
