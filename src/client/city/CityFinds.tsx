// Eight instanced groups of small city keepsakes. Collection uses the live
// walk position so leaving the item, sitting or riding cancels the action.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  staticAssetDetail,
  type StaticAssetDetail,
} from "../../game/graphics.ts";
import { useQuality } from "../world/quality.ts";
import { AssetSlot } from "../rooms/shared/AssetBoundary.tsx";
import { FIND_MODELS, HobbyPropSet } from "../rooms/shared/HobbyProp.tsx";
import {
  CITY_FINDS,
  FIND_SETS,
  FIND_GROUND_Y,
  nearestFind,
  type FindSet,
} from "../../game/city/finds.ts";
import { typedKeys } from "../../game/typed.ts";
import type { RoomId } from "../../game/roomTypes.ts";
import type { Player } from "../world/PlayerController.tsx";
import { driving } from "../world/driving.ts";
import { useWalkInVenue } from "./here.ts";
import { cityFindDesk } from "./cityFindDesk.ts";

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
const SETS = typedKeys(FIND_SETS);

type Placement = readonly [number, number, number, number];
const DETAILS: readonly StaticAssetDetail[] = ["low", "medium", "high"];

/** The mounted variant records its detail after its model has loaded. */
function LoadedFindBatch({
  set,
  detail,
  at,
}: {
  set: FindSet;
  detail: StaticAssetDetail;
  at: readonly Placement[];
}) {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const attribute = `data-city-find-${set}-${detail}`;
    canvas.setAttribute(attribute, "true");
    return () => canvas.removeAttribute(attribute);
  }, [canvas, set, detail]);
  return <HobbyPropSet model={FIND_MODELS[set]} detail={detail} at={at} />;
}

function FindBatch({
  set,
  detail,
  at,
}: {
  set: FindSet;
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
      <LoadedFindBatch set={set} detail={detail} at={at} />
    </AssetSlot>
  );
}

function FindModels({ found }: { found: readonly string[] }) {
  const quality = useQuality();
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
    return SETS.flatMap((set) => {
      const at: Record<StaticAssetDetail, Placement[]> = {
        low: [],
        medium: [],
        high: [],
      };
      for (const item of CITY_FINDS) {
        if (item.set !== set || collected.has(item.id)) continue;
        const distance =
          (item.position[0] - x) ** 2 + (item.position[1] - z) ** 2 + y ** 2;
        if (distance > 34 ** 2) continue;
        at[staticAssetDetail(quality, distance)].push([
          item.position[0],
          FIND_GROUND_Y,
          item.position[1],
          item.position[0] * 0.73,
        ]);
      }
      return DETAILS.map((detail) => ({ set, detail, at: at[detail] }));
    });
  }, [cell, found, quality]);
  return (
    <>
      {batches.map(({ set, detail, at }) => (
        <FindBatch key={`${set}-${detail}`} set={set} detail={detail} at={at} />
      ))}
    </>
  );
}

function canCollect(player: Player, venue: RoomId | null): boolean {
  return (
    !venue &&
    !player.seat &&
    !player.ride &&
    !driving.session &&
    !driving.passenger
  );
}

export function CityFinds({ player }: { player: Player }) {
  const { found } = cityFindDesk.use();
  const venue = useWalkInVenue();
  const near = useRef<string | null>(null);
  useEffect(() => {
    const take = () => {
      const current = cityFindDesk.get();
      if (!canCollect(player, venue) || !current.near) return;
      const item = nearestFind(current.found, player.walk.pos);
      if (item?.id !== current.near) return;
      cityFindDesk.set({ near: null });
      current.collect?.(item.id, player.walk.pos);
    };
    cityFindDesk.set({ take });
    return () => cityFindDesk.set({ near: null, take: null });
  }, [player, venue]);
  useFrame(() => {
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
