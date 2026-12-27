// Room-to-room doors: which portal a point stands in, and where a traveler
// lands in the target room (clamped onto its walkable area).

import { areaOf, clampToArea } from "./area.ts";
import type { Portal, RoomDefinition, Spawn } from "../core/rooms.ts";
import type { Vec2 } from "./walk.ts";

/** The first portal whose circle contains `p` (edge included), or null. */
export function portalAt(
  room: Pick<RoomDefinition, "portals">,
  p: Vec2,
): Portal | null {
  return (
    room.portals.find(
      ({ position: [x, z], radius }) =>
        (p[0] - x) ** 2 + (p[1] - z) ** 2 <= radius ** 2,
    ) ?? null
  );
}

/**
 * The spawn to use in `target`: the position pulled onto its walkable area, and
 * a non-finite yaw replaced by 0.
 */
export function arrive(target: RoomDefinition, spawn: Spawn): Spawn {
  return {
    position: clampToArea(areaOf(target), spawn.position),
    yaw: Number.isFinite(spawn.yaw) ? spawn.yaw : 0,
  };
}
