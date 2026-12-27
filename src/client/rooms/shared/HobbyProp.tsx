// Source-detail hobby models with distance-based quality and a loading fallback.
import type { ReactNode } from "react";
import type { StaticAssetDetail } from "../../../game/core/graphics.ts";
import { AssetSlot } from "./AssetBoundary.tsx";
import { Prop, PropSet } from "./Prop.tsx";
import { useStaticAssetDetail } from "./useStaticAssetDetail.ts";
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
  const { group, detail } = useStaticAssetDetail();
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
