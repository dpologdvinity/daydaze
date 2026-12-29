// Hobby models (public/models/hobbies/<model>-<low|medium|high>.glb: collectible
// finds such as pins, tokens, fossils and stamps, plus the fishing reel and
// bobber and a few kitchen props) with a quality chosen
// by `useStaticAssetDetail` and a loading fallback. Each is fitted into a cube
// of `HOBBY_MODEL_SIZE` meters (or `size`).
import type { ReactNode } from "react";
import type { StaticAssetDetail } from "../../../game/graphics.ts";
import { AssetSlot } from "./AssetBoundary.tsx";
import { Prop, PropSet } from "./Prop.tsx";
import { useStaticAssetDetail } from "./useStaticAssetDetail.ts";
import { HOBBY_MODEL_SIZE, type HobbyModel } from "./hobbyModels.ts";

/** A cube fit box `size` meters on a side (the tightest side wins in `Prop`). */
function fit(model: HobbyModel, size = HOBBY_MODEL_SIZE[model]) {
  return { width: size, height: size, depth: size };
}

/**
 * One hobby model at `position` (default the origin), `yaw` radians about +y.
 * While a better variant loads, the low one shows; a failed load shows
 * `fallback`.
 */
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

/** Instanced copies of a hobby model at one fixed `detail`; `at` is [x, y, z, yaw]. */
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
