// Selects source detail from the camera distance to an asset's world position.
// Shared by `HobbyProp` and the static-asset users that swap low, medium and
// high models by distance (thresholds in `staticAssetDetail`, game/graphics.ts).
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import { Vector3, type Group } from "three";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../../game/graphics.ts";
import { useModelDistanceTier } from "../../world/quality.ts";

/**
 * Returns a `group` ref to put on the asset's root and the `detail` its model
 * should use now. The camera distance is checked every frame without
 * allocating; React state changes only when the detail does. Starts at "low"
 * until the first frame so a far asset never fetches the heavy model.
 */
export function useStaticAssetDetail() {
  const group = useRef<Group>(null);
  const center = useMemo(() => new Vector3(), []);
  const quality = useModelDistanceTier();
  const [detail, setDetail] = useState<StaticAssetDetail>("low");
  const active = useRef<StaticAssetDetail>("low");
  useFrame(({ camera }) => {
    if (!group.current) return;
    group.current.getWorldPosition(center);
    const next = staticAssetDetail(
      quality,
      camera.position.distanceToSquared(center),
    );
    if (next === active.current) return;
    active.current = next;
    setDetail(next);
  });
  return { group, detail };
}
