// Infield for the Speedway oval, part of `activities/speedway`: a lawn with
// mowing stripes inside the inner wall, and three sponsor billboards (a Kenney
// model with a painted banner) facing south toward the grandstand. In the
// oval's local frame (meters, +z south) offset by `origin`.

import type * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { useCanvasTexture } from "./canvasTextures.ts";
import { SPONSORS, sponsorBannerPaint } from "./sponsorArt.ts";

const BILLBOARD_URL = "/models/speedway/billboard.glb";
useGLTF.preload(BILLBOARD_URL);

/**
 * One billboard at `pos` turned `rot` radians about +y (0 faces south, +z).
 * `model` is the shared glTF scene, cloned here; the banner is a flat plane
 * 0.15 m in front of the board.
 */
function InfieldBillboard({
  sponsor,
  pos,
  rot,
  model,
}: {
  sponsor: (typeof SPONSORS)[number];
  pos: readonly [number, number, number];
  rot: number;
  model: THREE.Group;
}) {
  const tex = useCanvasTexture(
    `infield-bb:${sponsor.name}`,
    256,
    96,
    sponsorBannerPaint(sponsor),
  );
  return (
    <group position={pos} rotation-y={rot}>
      <primitive
        object={model.clone(true)}
        scale={[3, 3, 3]}
        position={[0, 0, 0]}
      />
      <mesh position={[0, 3.6, 0.15]}>
        <planeGeometry args={[7.2, 2.8]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * The infield lawn (a 180 x 60 m plane at the oval's center; the lawn is a
 * plain rectangle, so it also lies under the barrier and curve corners where
 * the road sits higher) and its billboards. `origin` is the world x, z of the
 * track's local zero (the Neon Oval's by default).
 */
export function Infield({
  origin = [0, -84],
}: {
  origin?: readonly [number, number];
}) {
  const { scene: billboardScene } = useGLTF(BILLBOARD_URL);

  // Mowed grass pattern: eight vertical bands alternating two greens, stretched
  // once over the whole lawn (so each band is 22.5 m wide)
  const grassTex = useCanvasTexture(
    "infield-grass",
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#1e4d28";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#255c32";
      const stripe = w / 8;
      for (let x = 0; x < w; x += stripe * 2) {
        ctx.fillRect(x, 0, stripe, h);
      }
    },
    true,
  );

  // Billboards in the infield, all facing south (yaw 0) toward the grandstand;
  // [x, y, z] local meters, sponsor from the shared list
  const billboardSponsors = [
    { pos: [-30, 0, 0] as const, rot: 0, sponsor: SPONSORS[0] }, // OCTANE
    { pos: [0, 0, 10] as const, rot: 0, sponsor: SPONSORS[1] }, // SUPERGRIP
    { pos: [30, 0, 0] as const, rot: 0, sponsor: SPONSORS[2] }, // VOLT
  ];

  return (
    <group position={[origin[0], 0, origin[1]]}>
      {/* Infield grass lawn: rounded stadium infield inside inner wall */}
      <mesh position={[0, 0.005, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[180, 60]} />
        <meshStandardMaterial map={grassTex} roughness={0.8} />
      </mesh>

      {/* Sponsor billboards in the infield */}
      {billboardSponsors.map((b, i) => (
        <InfieldBillboard
          key={`bb-${i}`}
          sponsor={b.sponsor}
          pos={b.pos}
          rot={b.rot}
          model={billboardScene}
        />
      ))}
    </group>
  );
}
