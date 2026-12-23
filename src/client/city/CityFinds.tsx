// Eight instanced groups of small city keepsakes. Collection uses the live
// walk position so leaving the item, sitting or riding cancels the action.
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  CITY_FINDS,
  FIND_SETS,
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

function FindBatch({ set, found }: { set: FindSet; found: readonly string[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(
    () => CITY_FINDS.filter((item) => item.set === set),
    [set],
  );
  const geometry = useMemo(() => {
    if (set === "postcards" || set === "stamps")
      return new THREE.BoxGeometry(0.28, 0.025, 0.2);
    if (set === "tokens" || set === "pins" || set === "buttons")
      return new THREE.CylinderGeometry(0.12, 0.12, 0.045, 20);
    if (set === "charms") return new THREE.OctahedronGeometry(0.15);
    if (set === "fossils") return new THREE.DodecahedronGeometry(0.14, 1);
    return new THREE.BoxGeometry(0.18, 0.24, 0.18);
  }, [set]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    const scratch = new THREE.Object3D();
    const collected = new Set(found);
    let index = 0;
    for (const item of items) {
      if (collected.has(item.id)) continue;
      const y =
        set === "postcards" || set === "stamps"
          ? 0.09
          : set === "tokens" || set === "pins" || set === "buttons"
            ? 0.1
            : 0.18;
      scratch.position.set(item.position[0], y, item.position[1]);
      scratch.rotation.y = index * 0.73;
      scratch.updateMatrix();
      mesh.current.setMatrixAt(index++, scratch.matrix);
    }
    mesh.current.count = index;
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [found, items, set]);
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, items.length]}
      raycast={() => {}}
    >
      <meshStandardMaterial
        color={COLORS[set]}
        roughness={0.5}
        metalness={set === "tokens" || set === "pins" ? 0.55 : 0.1}
      />
    </instancedMesh>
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
  return (
    <>
      {SETS.map((set) => (
        <FindBatch key={set} set={set} found={found} />
      ))}
    </>
  );
}
