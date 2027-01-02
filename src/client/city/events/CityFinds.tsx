// The city's permanent collectibles ("finds": pins, postcards, charms ...):
// draws the uncollected ones near the camera as instanced prop sets and
// drives the pickup prompt through `cityFindDesk`. Collection re-reads the live
// walk position, so leaving the item, sitting, riding or driving cancels it.
// Placements and rules are in game/city/events/finds.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../../game/graphics.ts";
import { useModelDistanceTier } from "../../world/quality.ts";
import { AssetSlot } from "../../rooms/shared/AssetBoundary.tsx";
import { HobbyPropSet } from "../../rooms/shared/HobbyProp.tsx";
import { FIND_MODELS } from "../../rooms/shared/hobbyModels.ts";
import {
  CITY_FINDS,
  FIND_SETS,
  FIND_GROUND_Y,
  nearestFind,
  type FindSet,
  type FindName,
} from "../../../game/city/events/finds.ts";
import type { RoomId } from "../../../game/core/roomTypes.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { driving } from "../../world/driving.ts";
import { useWalkInVenue } from "../here.ts";
import { cityFindDesk } from "./cityFindDesk.ts";
import { metalDetectingDesk } from "./metalDetectingDesk.ts";

/** Fallback box color per find set while its model is loading or failed. */
const COLORS: Record<FindSet, string> = {
  pins: "#f2b939",
  postcards: "#e5c18e",
  charms: "#9d6adb",
  tokens: "#b58b44",
  fossils: "#bfa58c",
  buttons: "#b3d1d7",
  miniatures: "#9a5c44",
  stamps: "#5d9c86",
};

/** One instance: x, y, z (m) and yaw (radians). */
type Placement = readonly [number, number, number, number];
/** Every detail tier, so each batch exists per tier even when empty. */
const DETAILS: readonly StaticAssetDetail[] = ["low", "medium", "high"];

/** The mounted variant records its detail after its model has loaded. */
function LoadedFindBatch({
  set,
  name,
  detail,
  at,
}: {
  set: FindSet;
  name: FindName;
  detail: StaticAssetDetail;
  at: readonly Placement[];
}) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const variant = FIND_SETS[set][0] === name ? set : FIND_MODELS[name];
    const attribute = `data-city-find-${variant}-${detail}`;
    canvas.setAttribute(attribute, "true");
    return () => canvas.removeAttribute(attribute);
  }, [canvas, set, name, detail]);
  return <HobbyPropSet model={FIND_MODELS[name]} detail={detail} at={at} />;
}

/** One instanced batch; renders nothing when empty. */
function FindBatch({
  set,
  name,
  detail,
  at,
}: {
  set: FindSet;
  name: FindName;
  detail: StaticAssetDetail;
  at: readonly Placement[];
}) {
  if (at.length === 0) return null;
  return (
    <AssetSlot
      fallback={at.map(([x, y, z, yaw]) => (
        <mesh key={`${x},${z}`} position={[x, y + 0.035, z]} rotation-y={yaw}>
          <boxGeometry args={[0.14, 0.07, 0.14]} />
          <meshStandardMaterial color={COLORS[set]} />
        </mesh>
      ))}
    >
      <LoadedFindBatch set={set} name={name} detail={detail} at={at} />
    </AssetSlot>
  );
}

/**
 * Chooses which uncollected finds to draw. The camera is snapped to a 2 m
 * cell and the batches are rebuilt only when it changes cells. Finds beyond
 * 34 m (squared distance compared) are skipped; detail comes from the
 * squared distance and the model-distance tier.
 */
function FindModels({ found }: { found: readonly string[] }) {
  const quality = useModelDistanceTier();
  const [cell, setCell] = useState<readonly [number, number, number] | null>(
    null,
  );
  const active = useRef<readonly [number, number, number] | null>(null);
  useFrame(({ camera }) => {
    const x = Math.round(camera.position.x / 2) * 2;
    const z = Math.round(camera.position.z / 2) * 2;
    const y = Math.round(camera.position.y / 2) * 2;
    const previous = active.current;
    if (previous?.[0] === x && previous[1] === y && previous[2] === z) return;
    // A new render cell is needed only after the camera crosses its boundary.
    const next = [x, y, z] as const;
    active.current = next;
    setCell(next);
  });
  const batches = useMemo(() => {
    if (!cell) return [];
    const [x, y, z] = cell;
    const collected = new Set(found);
    const groups = new Map<
      FindName,
      { set: FindSet; at: Record<StaticAssetDetail, Placement[]> }
    >();
    for (const item of CITY_FINDS) {
      if (collected.has(item.id)) continue;
      const distance =
        (item.position[0] - x) ** 2 + (item.position[1] - z) ** 2 + y ** 2;
      if (distance > 34 ** 2) continue;
      let group = groups.get(item.name);
      if (!group) {
        group = { set: item.set, at: { low: [], medium: [], high: [] } };
        groups.set(item.name, group);
      }
      group.at[staticAssetDetail(quality, distance)].push([
        item.position[0],
        FIND_GROUND_Y,
        item.position[1],
        item.position[0] * 0.73, // deterministic pseudo-random yaw
      ]);
    }
    return [...groups].flatMap(([name, { set, at }]) =>
      DETAILS.map((detail) => ({ set, name, detail, at: at[detail] })),
    );
  }, [cell, found, quality]);
  return (
    <>
      {batches.map(({ set, name, detail, at }) => (
        <FindBatch
          key={`${name}-${detail}`}
          set={set}
          name={name}
          detail={detail}
          at={at}
        />
      ))}
    </>
  );
}

/** Pickup is allowed on foot outside any walk-in venue, not seated or riding. */
function canCollect(player: Player, venue: RoomId | null): boolean {
  return (
    !venue &&
    !player.seat &&
    !player.ride &&
    !driving.session &&
    !driving.passenger
  );
}

/** Draws the finds and keeps `cityFindDesk.near`/`take` current for the HUD. */
export function CityFinds({ player }: { player: Player }) {
  const { found } = cityFindDesk.use();
  const venue = useWalkInVenue();
  const near = useRef<string | null>(null);
  const lastDetectorPos = useRef<[number, number]>([NaN, NaN]);
  useEffect(() => {
    const detectorPosition = lastDetectorPos.current;
    const take = () => {
      const current = cityFindDesk.get();
      if (!canCollect(player, venue) || !current.near) return;
      const item = nearestFind(current.found, player.walk.pos);
      if (item?.id !== current.near) return;
      cityFindDesk.set({ near: null });
      current.collect?.(item.id, player.walk.pos);
    };
    cityFindDesk.set({ take });
    metalDetectingDesk.set({
      readPosition: () => (canCollect(player, venue) ? player.walk.pos : null),
    });
    return () => {
      cityFindDesk.set({ near: null, take: null });
      detectorPosition[0] = NaN;
      metalDetectingDesk.set({
        open: false,
        position: null,
        readPosition: null,
      });
    };
  }, [player, venue]);
  useFrame(() => {
    const px = player.walk.pos[0];
    const pz = player.walk.pos[1];
    const detector = metalDetectingDesk.get();
    const eligible = detector.open && canCollect(player, venue);
    if (!eligible && detector.position) {
      lastDetectorPos.current[0] = NaN;
      metalDetectingDesk.set({ position: null });
    } else if (
      eligible &&
      (Math.abs(px - lastDetectorPos.current[0]) > 0.25 ||
        Math.abs(pz - lastDetectorPos.current[1]) > 0.25 ||
        Number.isNaN(lastDetectorPos.current[0]))
    ) {
      lastDetectorPos.current[0] = px;
      lastDetectorPos.current[1] = pz;
      metalDetectingDesk.set({ position: [px, pz] });
    }
    const state = cityFindDesk.get();
    const item = canCollect(player, venue)
      ? nearestFind(state.found, player.walk.pos)
      : null;
    const id = item?.id ?? null;
    if (id !== near.current || id !== state.near) {
      near.current = id;
      cityFindDesk.set({ near: id });
    }
  });
  return <FindModels found={found} />;
}
