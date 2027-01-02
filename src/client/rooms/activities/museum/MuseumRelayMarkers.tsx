// The room-owned relay objective is a floor marker, not a new collider or
// teleport. Clicking it or the keyboard-accessible panel action follows the
// ordinary city walk target; only accepted server movement completes it.
import { useEffect, type JSX } from "react";
import { ACTIVITY_CHECKPOINTS } from "../../../../net/activityProtocol.ts";
import {
  WALK_INS,
  cityPoint,
  walkInAt,
} from "../../../../game/city/buildings/walkIns.ts";
import { relayScene } from "../../../net/museumRelay.ts";
import type { PickHandler } from "../../shared/Floor.tsx";
import type { Player } from "../../../world/PlayerController.tsx";
import { look } from "./tour.ts";

/** A single marker for the player's assigned role, including its completion
 * state. Only the embedded museum registers world-space walking. */
export function MuseumRelayMarkers({
  embedded,
  onPick,
  player,
}: {
  embedded: boolean;
  onPick: PickHandler;
  player: Player;
}): JSX.Element | null {
  const { role, completed } = relayScene.use();
  const museum = WALK_INS.find((w) => w.venue === "museum");
  useEffect(() => {
    if (!embedded || !museum || !role || completed) return;
    const walk = () => {
      if (walkInAt(player.pos.x, player.pos.z)?.venue !== "museum") return;
      look(null);
      onPick(cityPoint(museum.floor, ACTIVITY_CHECKPOINTS[role]));
    };
    relayScene.set({ walk });
    return () => {
      if (relayScene.get().walk === walk) relayScene.set({ walk: null });
    };
  }, [embedded, museum, role, completed, onPick, player]);
  if (!embedded || !role) return null;
  const [x, z] = ACTIVITY_CHECKPOINTS[role];
  const color = completed
    ? "#5cde96"
    : role === "west-gallery"
      ? "#f7cf72"
      : "#6cc9eb";
  return (
    <group
      name={`museum-relay-${role}`}
      position={[x, 0.035, z]}
      onClick={(event) => {
        if (completed || event.delta > 6) return;
        event.stopPropagation();
        relayScene.get().walk?.();
      }}
    >
      <mesh rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.88, 1.08, 24]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.84, 24]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.22}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
