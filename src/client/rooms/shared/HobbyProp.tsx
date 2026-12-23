// Source-detail hobby models with distance-based quality and a loading fallback.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../../game/graphics.ts";
import { useQuality } from "../../world/quality.ts";
import { AssetSlot } from "./AssetBoundary.tsx";
import { Prop, PropSet } from "./Prop.tsx";

import { HOBBY_MODEL_SIZE, type HobbyModel } from "./hobbyModels.ts";

function fit(model: HobbyModel, size = HOBBY_MODEL_SIZE[model]) {
  return { width: size, height: size, depth: size };
}

export function HobbyProp({
  model,
  position,
  yaw = 0,
  size,
  fallback,
}: {
  model: HobbyModel;
  position?: readonly [number, number, number];
  yaw?: number;
  size?: number;
  fallback?: ReactNode;
}) {
  const group = useRef<THREE.Group>(null);
  const center = useMemo(() => new THREE.Vector3(), []);
  const quality = useQuality();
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
  const low = (
    <Prop
      model={`${model}-low`}
      dir="hobbies"
      {...fit(model, size)}
      yaw={yaw}
    />
  );
  return (
    <group
      ref={group}
      position={position ? [position[0], position[1], position[2]] : [0, 0, 0]}
    >
      <AssetSlot
        key={detail}
        fallback={
          detail === "low" ? (
            fallback
          ) : (
            <AssetSlot fallback={fallback}>{low}</AssetSlot>
          )
        }
      >
        {detail === "low" ? (
          low
        ) : (
          <Prop
            model={`${model}-${detail}`}
            dir="hobbies"
            {...fit(model, size)}
            yaw={yaw}
          />
        )}
      </AssetSlot>
    </group>
  );
}

export function HobbyPropSet({
  model,
  detail,
  at,
}: {
  model: HobbyModel;
  detail: StaticAssetDetail;
  at: readonly (readonly [number, number, number, number])[];
}) {
  return (
    <PropSet
      model={`${model}-${detail}`}
      dir="hobbies"
      {...fit(model)}
      at={at}
      allParts
    />
  );
}
