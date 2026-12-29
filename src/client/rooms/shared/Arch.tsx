// A carnival entrance arch: two neon tubes, outer and inner, rising from the
// ground and over the top, with a marquee neon sign above. The arch's size is
// fixed; `width` only sizes the sign. Built from `Neon.tsx` pieces for the
// amusement park and the plaza's amusement gate; it lies flat in the local XY
// plane.

import { useMemo } from "react";
import * as THREE from "three";
import { MARQUEE, Neon, NeonText } from "./Neon.tsx";

/**
 * Arch radius and the height where the curve springs from its posts, both in
 * meters at scale 1.
 */
const RADIUS = 1.5;
const SPRING = 3.2;

// A round arch in the local XY plane: up from the ground at x = -r, a 16-step
// half circle centered at height SPRING (so the posts are straight lines from
// y = 0 to SPRING), down to the ground at x = +r. `scale` shrinks the radius
// only; SPRING stays fixed so the inner tube nests inside the outer one.
function archPoints(scale: number): THREE.Vector3[] {
  const r = RADIUS * scale;
  const points = [new THREE.Vector3(-r, 0, 0)];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI - (i / 16) * Math.PI;
    points.push(
      new THREE.Vector3(Math.cos(a) * r, SPRING + Math.sin(a) * r, 0),
    );
  }
  points.push(new THREE.Vector3(r, 0, 0));
  return points;
}

/**
 * A lit carnival arch with a neon sign over it. The sign reads from +z. `sign`
 * is the marquee text, `position` the arch's ground center, `width` the sign's
 * width in meters, `color` the outer tube and `accent` the inner tube and sign.
 */
export function Arch({
  sign,
  position,
  width = 3.8,
  color = "#ffb02e",
  accent = "#ff2f9a",
}: {
  sign: string;
  position: [number, number, number];
  width?: number;
  color?: string;
  accent?: string;
}) {
  const outer = useMemo(() => archPoints(1), []);
  const inner = useMemo(() => archPoints(0.78), []);
  return (
    <group position={position}>
      <Neon points={outer} color={color} k={4} radius={0.035} />
      <Neon points={inner} color={accent} k={3.5} radius={0.025} />
      <NeonText
        text={sign}
        color={accent}
        font={MARQUEE}
        width={width}
        position={[0, SPRING + RADIUS + 0.75, 0]}
        flicker
      />
    </group>
  );
}
