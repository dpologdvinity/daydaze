// A city hobby prop (a prop for a hobby place in the city, such as an antique
// table or aquarium driftwood) with authored low, medium and source-detail models in
// `public/models/city-hobbies/<model>-<low|medium|high>.glb`. It swaps among
// them by camera distance so a far prop stays cheap and a near one is sharp.
import type { ReactNode } from "react";
import { AssetSlot } from "./AssetBoundary.tsx";
import { Prop } from "./Prop.tsx";
import { useStaticAssetDetail } from "./useStaticAssetDetail.ts";
import type { StaticAssetDetail } from "../../../game/graphics.ts";

/** The model variant suffix: `<model>-low`, `-medium` or `-high`. */
type Detail = StaticAssetDetail;

/**
 * Fits `model` into `width` x `depth` x `height` meters and picks its variant
 * from the camera's distance with the shared `staticAssetDetail` ladder
 * (`src/game/graphics.ts`, through `useStaticAssetDetail`). While a variant loads, `fallback` (or the
 * low variant, for medium and high) stands in; a failed load shows `fallback`.
 * `shade` multiplies the model's colors (see `Prop`).
 */
export function CityHobbyProp({
  model,
  width,
  depth,
  height,
  fallback = null,
  shade,
}: {
  model: string;
  width: number;
  depth: number;
  height: number;
  fallback?: ReactNode;
  shade?: string | undefined;
}) {
  const { group: anchor, detail } = useStaticAssetDetail();
  const render = (tier: Detail) => (
    <Prop
      dir="city-hobbies"
      model={`${model}-${tier}`}
      width={width}
      depth={depth}
      height={height}
      shade={shade}
    />
  );
  return (
    <group ref={anchor}>
      <AssetSlot
        key={detail}
        fallback={
          detail === "low" ? (
            fallback
          ) : (
            <AssetSlot fallback={fallback}>{render("low")}</AssetSlot>
          )
        }
      >
        {render(detail)}
      </AssetSlot>
    </group>
  );
}
