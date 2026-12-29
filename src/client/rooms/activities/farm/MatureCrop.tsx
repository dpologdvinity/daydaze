// A mature crop in one farm plot: a few ripe-crop models instanced in a row
// (PropSet), with the model detail picked by the camera's distance and the
// quality setting. Farm.tsx renders one per ripe plot, with `fallback` shown
// while the models load or if they fail. LoadedCrop also stamps a
// `data-farm-crop-<plot>-<crop>-<detail>` attribute on the canvas so tests can
// tell which detail loaded.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { CropId } from "../../../../game/venues/outdoors/farm.ts";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../../../game/graphics.ts";
import { useModelDistanceTier } from "../../../world/quality.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { PropSet } from "../../shared/Prop.tsx";

/** One crop model's place in a plot: [x, y, z, yaw], in meters from the plot's center and radians. */
type Placement = readonly [number, number, number, number];

/**
 * How each crop fills a plot: the model's `height` and `width` (also its
 * depth) in meters, and where its copies stand. Carrot roots are sunk 0.34 m
 * so only the leafy crown shows.
 */
const ROWS: Record<
  CropId,
  { height: number; width: number; at: readonly Placement[] }
> = {
  carrot: {
    height: 0.75,
    width: 0.85,
    // The tapered root is buried in the soil; the leafy crown sits above it.
    at: [
      [-0.85, -0.34, -0.42, 0.2],
      [0, -0.34, -0.42, 1.1],
      [0.85, -0.34, -0.42, 2.3],
      [-0.85, -0.34, 0.42, 3.2],
      [0, -0.34, 0.42, 1.9],
      [0.85, -0.34, 0.42, 0.7],
    ],
  },
  tomato: {
    height: 1.0,
    width: 1.3,
    at: [
      [-0.65, 0.06, -0.5, 0.3],
      [0.65, 0.06, -0.5, 2.2],
      [-0.65, 0.06, 0.5, 1.5],
      [0.65, 0.06, 0.5, 3.5],
    ],
  },
  corn: {
    height: 1.6,
    width: 1.0,
    at: [
      [-0.9, 0.06, -0.35, 2.1],
      [0, 0.06, 0.35, 0.8],
      [0.9, 0.06, -0.35, 3.3],
    ],
  },
  wheat: {
    height: 0.85,
    width: 1.2,
    at: [
      [-0.95, 0.06, -0.55, 0.2],
      [-0.48, 0.06, -0.55, 1.3],
      [0, 0.06, -0.55, 2.4],
      [0.48, 0.06, -0.55, 1.8],
      [0.95, 0.06, -0.55, 0.5],
      [-0.95, 0.06, 0, 3.4],
      [-0.48, 0.06, 0, 0.9],
      [0, 0.06, 0, 2.8],
      [0.48, 0.06, 0, 1.2],
      [0.95, 0.06, 0, 2],
      [-0.95, 0.06, 0.55, 1.0],
      [-0.48, 0.06, 0.55, 2.2],
      [0, 0.06, 0.55, 0.4],
      [0.48, 0.06, 0.55, 3.1],
      [0.95, 0.06, 0.55, 1.6],
    ],
  },
};

/** The loaded crop models at one detail level, tagged on the canvas for tests. */
function LoadedCrop({
  crop,
  plot,
  detail,
}: {
  crop: CropId;
  plot: number;
  detail: StaticAssetDetail;
}) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const attribute = `data-farm-crop-${plot}-${crop}-${detail}`;
    canvas.setAttribute(attribute, "true");
    return () => canvas.removeAttribute(attribute);
  }, [canvas, crop, plot, detail]);
  const { height, width, at } = ROWS[crop];
  return (
    <PropSet
      model={`${crop}-ripe-${detail}`}
      dir="farm"
      height={height}
      width={width}
      depth={width}
      at={at}
      allParts
    />
  );
}

/**
 * A ripe crop at `position` in plot number `plot`. Each frame it checks the
 * camera distance and swaps to the model detail for it (re-requesting a frame
 * on change, for the on-demand render loop); `fallback` shows while loading.
 */
export function MatureCrop({
  crop,
  plot,
  position,
  fallback,
}: {
  crop: CropId;
  plot: number;
  position: [number, number, number];
  fallback: ReactNode;
}) {
  const group = useRef<THREE.Group>(null);
  // scratch for the plot's world position, so useFrame allocates nothing
  const center = useMemo(() => new THREE.Vector3(), []);
  const quality = useModelDistanceTier();
  const invalidate = useThree((state) => state.invalidate);
  const [detail, setDetail] = useState<StaticAssetDetail>("low");
  // the detail last applied, so a frame that changes nothing skips setState
  const current = useRef<StaticAssetDetail>("low");
  useEffect(() => invalidate(), [detail, invalidate, quality]);
  useFrame(({ camera }) => {
    if (!group.current) return;
    group.current.getWorldPosition(center);
    const next = staticAssetDetail(
      quality,
      camera.position.distanceToSquared(center),
    );
    if (next === current.current) return;
    current.current = next;
    setDetail(next);
  });
  return (
    <group ref={group} position={position}>
      <AssetSlot
        key={`${crop}-${detail}`}
        fallback={<AssetSlot>{fallback}</AssetSlot>}
      >
        <LoadedCrop crop={crop} plot={plot} detail={detail} />
      </AssetSlot>
    </group>
  );
}
