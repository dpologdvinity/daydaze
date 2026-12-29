// Sponsor signage along the back-stretch barrier of the Speedway oval, part of
// `activities/speedway` (placed by `../Speedway.tsx`). The banners feature
// made-up brands in the Daydaze universe (`sponsorArt.ts`).

import { useCanvasTexture } from "./canvasTextures.ts";
import { SPONSORS, sponsorBannerPaint } from "./sponsorArt.ts";

/**
 * Six 12 x 1.2 m banners along the back-stretch (south, local z = +47.2)
 * barrier, 20 m apart. z = 47.2 is the barrier's track-side face (the wall
 * runs 47 to 50 m), and yaw PI turns each to face north into the oval, toward
 * the drivers and the infield. The grandstand is south of this wall, so it sees
 * the plane from behind (the material is single-sided) and not the banners.
 */
const WALL_SIGNS = [
  { x: -50, z: 47.2, yaw: Math.PI, sponsor: SPONSORS[0] }, // OCTANE
  { x: -30, z: 47.2, yaw: Math.PI, sponsor: SPONSORS[1] }, // SUPERGRIP
  { x: -10, z: 47.2, yaw: Math.PI, sponsor: SPONSORS[2] }, // VOLT
  { x: 10, z: 47.2, yaw: Math.PI, sponsor: SPONSORS[3] }, // MANGO SPARK
  { x: 30, z: 47.2, yaw: Math.PI, sponsor: SPONSORS[4] }, // THUNDER
  { x: 50, z: 47.2, yaw: Math.PI, sponsor: SPONSORS[5] }, // DAYDAZE
];

/** One banner: its painted texture on a flat plane (unlit so it reads at night). */
function WallSign({ x, z, yaw, sponsor }: (typeof WALL_SIGNS)[number]) {
  const texture = useCanvasTexture(
    `safer-sign:${sponsor.name}`,
    256,
    64,
    sponsorBannerPaint(sponsor),
  );
  return (
    <mesh position={[x, 0.75, z]} rotation-y={yaw}>
      <planeGeometry args={[12, 1.2]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

/**
 * All the wall banners. `origin` is the world x, z of the track's local zero
 * (the Neon Oval's by default).
 */
export function SponsorSignage({
  origin = [0, -84],
}: {
  origin?: readonly [number, number];
}) {
  return (
    <group position={[origin[0], 0, origin[1]]}>
      {WALL_SIGNS.map((s, i) => (
        <WallSign key={`safer-sign-${i}`} {...s} />
      ))}
    </group>
  );
}
