// Source-detail hobby models with distance-based quality and a loading fallback.
import type { ReactNode } from "react";
import type { FindSet } from "../../../game/city/finds.ts";
import type { StaticAssetDetail } from "../../../game/graphics.ts";
import { AssetSlot } from "./AssetBoundary.tsx";
import { Prop, PropSet } from "./Prop.tsx";
import { useStaticAssetDetail } from "./useStaticAssetDetail.ts";

const SIZE = {
  token: 0.16,
  fossil: 0.22,
  pin: 0.15,
  button: 0.14,
  charm: 0.16,
  camera: 0.2,
  stamps: 0.18,
  postcard: 0.24,
  basket: 0.38,
  "tea-cup": 0.12,
  pot: 0.28,
  "cutting-board": 0.38,
  bobber: 0.1,
  reel: 0.22,
};

export type HobbyModel = keyof typeof SIZE;
export const FIND_MODELS: Record<FindSet, HobbyModel> = {
  tokens: "token",
  fossils: "fossil",
  pins: "pin",
  buttons: "button",
  charms: "charm",
  miniatures: "camera",
  stamps: "stamps",
  postcards: "postcard",
};

function fit(model: HobbyModel, size = SIZE[model]) {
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
