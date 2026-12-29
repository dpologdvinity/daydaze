// Measures, once a frame, whether the player is within reach of a vending
// machine (the room's own, or the avenue's from the city plan) and tells the
// panel. The machine lists are built once; the per-frame work is a distance
// test against them (`machineNear`), with no list building. Mounted by the
// world scene for the current room.

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, type JSX } from "react";
import { FURNITURE } from "../../game/city/street/dressing.ts";
import type { RoomId } from "../../game/rooms.ts";
import {
  ROOM_MACHINES,
  machineNear,
  type Machine,
} from "../../game/economy/vending.ts";
import { driving } from "../world/driving.ts";
import type { Player } from "../world/PlayerController.tsx";
import { vendingNear } from "./vendingNear.ts";

// The avenue's machines, from the city plan's street furniture (built once).
const STREET: readonly Machine[] = FURNITURE.filter(
  (f) => f.kind === "vending",
);

/** The machines in `room`: the city's along its avenues, else the venue's own. */
export function machinesIn(room: RoomId): readonly Machine[] {
  if (room === "city") return STREET;
  return Object.entries(ROOM_MACHINES).find(([id]) => id === room)?.[1] ?? [];
}

/** Publishes `vendingNear` for the local player: near a machine on foot (not
 * seated, driving or riding as a passenger). Renders nothing; clears the flag
 * when the room changes or it unmounts. */
export function VendingWatch({
  room,
  player,
}: {
  room: RoomId;
  player: Player;
}): JSX.Element | null {
  const machines = useMemo(() => machinesIn(room), [room]);
  // leaving a room (or unmounting) must not leave the menu open
  useEffect(() => () => vendingNear.set({ near: false }), [machines]);
  useFrame(() => {
    if (machines.length === 0) return;
    const near =
      !player.seat &&
      !driving.session &&
      !driving.passenger &&
      machineNear(machines, player.pos.x, player.pos.z);
    if (near !== vendingNear.get().near) vendingNear.set({ near });
  });
  return null;
}
