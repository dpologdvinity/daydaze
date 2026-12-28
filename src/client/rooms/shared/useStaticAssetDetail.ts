// Selects source detail from the camera distance to an asset's world position.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import { Vector3, type Group } from "three";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../../game/graphics.ts";
import { useModelDistanceTier } from "../../world/quality.ts";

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
