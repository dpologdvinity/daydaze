// A city hobby prop with authored low, medium, and source-detail models.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Vector3, type Group } from "three";
import { useModelDistanceTier } from "../../world/quality.ts";
import { AssetSlot } from "./AssetBoundary.tsx";
import { Prop } from "./Prop.tsx";

type Detail = "low" | "medium" | "high";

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
