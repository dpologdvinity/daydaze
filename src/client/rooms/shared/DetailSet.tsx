// Room props with a high-resolution source variant (`<model>-hi.glb`) and a
// smaller distant variant (`<model>.glb`) in the same folder, both instanced
// through `PropSet`.
// Keep the distant model visible while the close model is fetched. With the
// High-quality models setting on, the source variant is used at any distance.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState, type ComponentProps } from "react";
import * as THREE from "three";
import { useDetail } from "../../world/quality.ts";
import { AssetSlot } from "./AssetBoundary.tsx";
import { PropSet } from "./Prop.tsx";

type Props = Omit<ComponentProps<typeof PropSet>, "allParts">;

/**
 * `PropSet` with all parts that swaps to `<model>-hi` once the camera is
 * within 7 m of any instance (back to the plain model beyond 10 m), or always
 * when `useDetail()` is "high". The camera is sampled every 15th frame.
 */
export function DetailSet(props: Props) {
  const high = useDetail() === "high";
  const [near, setNear] = useState(false);
  const root = useRef<THREE.Group>(null);
  const scratch = useMemo(() => new THREE.Vector3(), []);
  const samples = useRef(0);
  useFrame(({ camera }) => {
    if (high || !root.current || ++samples.current % 15 !== 0) return;
    let closest = Infinity;
    for (const [x, y, z] of props.at) {
      root.current.localToWorld(scratch.set(x, y, z));
      closest = Math.min(closest, scratch.distanceToSquared(camera.position));
    }
    const next = closest < (near ? 10 * 10 : 7 * 7);
    if (next !== near) setNear(next);
  });
  const fallback = (
    <AssetSlot>
      <PropSet {...props} allParts />
    </AssetSlot>
  );
  return (
    <group ref={root} name={`detail-${props.model}`}>
      {high || near ? (
        <AssetSlot fallback={fallback}>
          <PropSet {...props} model={`${props.model}-hi`} allParts />
        </AssetSlot>
      ) : (
        fallback
      )}
    </group>
  );
}
