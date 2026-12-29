// A city hobby prop (a prop for a hobby place in the city, such as an antique
// table or aquarium driftwood) with authored low, medium and source-detail models in
// `public/models/city-hobbies/<model>-<low|medium|high>.glb`. It swaps among
// them by camera distance so a far prop stays cheap and a near one is sharp.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Vector3, type Group } from "three";
import { useModelDistanceTier } from "../../world/quality.ts";
import { AssetSlot } from "./AssetBoundary.tsx";
import { Prop } from "./Prop.tsx";

/** The model variant suffix: `<model>-low`, `-medium` or `-high`. */
type Detail = "low" | "medium" | "high";

/**
 * Fits `model` into `width` x `depth` x `height` meters and picks its variant
 * from the camera's distance, per `useModelDistanceTier`: the source-detail
 * model within 14 m on ultra or 8 m on high; the medium one within 20 m (7 m on
 * the low tier); the low one beyond. (The same ladder as `staticAssetDetail`
 * in `src/game/graphics.ts`, except that one gives ultra a 30 m medium range.) While a variant loads, `fallback` (or the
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
  const quality = useModelDistanceTier();
  const anchor = useRef<Group>(null);
  const position = useMemo(() => new Vector3(), []);
  const active = useRef<Detail>("low");
  const [detail, setDetail] = useState<Detail>("low");
  useFrame(({ camera }) => {
    if (!anchor.current) return;
    const distance = camera.position.distanceToSquared(
      anchor.current.getWorldPosition(position),
    );
    const next =
      (quality === "ultra" && distance <= 14 ** 2) ||
      (quality === "high" && distance <= 8 ** 2)
        ? "high"
        : distance <= (quality === "low" ? 7 : 20) ** 2
          ? "medium"
          : "low";
    if (next === active.current) return;
    active.current = next;
    setDetail(next);
  });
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
