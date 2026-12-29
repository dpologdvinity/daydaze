// Lathed clay: the 3D pot on the Clay Day wheel (and on the shelf preview).
// The geometry is rebuilt only when the clay changes, replaced geometry is
// disposed, and a spinning pot rotates in place. Used by `../Pottery.tsx`;
// the clay model and thickness rules are in
// `src/game/minigames/pottery.ts`.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { thicknessAt, type Clay } from "../../../../game/minigames/pottery.ts";

/**
 * A pot lathed from the mean of the left and right radius samples.
 * `clay` supplies 8 radius bands from base (0) to rim (7) and the height;
 * `color` is the glaze; `spin` turns it on the wheel (and gives the matte,
 * unfired clay look instead of the glossy glazed one).
 */
export function PotMesh({
  clay,
  color,
  spin = false,
}: {
  clay: Clay;
  color: string;
  spin?: boolean;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    // Lathe profile, as (radius, height) pairs: base center, up the outside
    // band by band, then back down the inside (outer radius less the wall
    // thickness, floored so the wall never inverts) to a floor 6 cm up.
    const points = [new THREE.Vector2(0.001, 0)];
    for (let i = 0; i < 8; i++)
      points.push(
        new THREE.Vector2(
          (clay.left[i] + clay.right[i]) / 2,
          (i * clay.height) / 7,
        ),
      );
    for (let i = 7; i >= 0; i--)
      points.push(
        new THREE.Vector2(
          Math.max(
            0.03,
            (clay.left[i] + clay.right[i]) / 2 - thicknessAt(clay, i),
          ),
          Math.max(0.06, (i * clay.height) / 7),
        ),
      );
    points.push(new THREE.Vector2(0.001, 0.06));
    // 40 segments around the axis
    return new THREE.LatheGeometry(points, 40);
  }, [clay]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((_, dt) => {
    // two radians a second; dt capped so a stalled frame does not jump
    if (spin && mesh.current) mesh.current.rotation.y += Math.min(dt, 0.1) * 2;
  });
  return (
    <mesh ref={mesh} geometry={geometry}>
      <meshStandardMaterial
        color={color}
        roughness={spin ? 0.72 : 0.24}
        metalness={spin ? 0 : 0.12}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
