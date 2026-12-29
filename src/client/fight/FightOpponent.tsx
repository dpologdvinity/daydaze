// A stationary sparring trainer or adult-preview club patron. The combat
// engine supplies all movement and recovery clips.
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { playerSpot } from "../world/playerSpot.ts";
import { useFrame } from "@react-three/fiber";
import { DEFAULT_LOOK } from "../../game/avatar/look.ts";
import { reactionClip, type ReactionId } from "../../game/social/reactions.ts";
import type { Vec2 } from "../../game/core/walk.ts";
import { Doll, type WalkState } from "../avatar/Doll.tsx";
import { fighting } from "./state.ts";
import { npcFightReaction } from "./npcPose.ts";
/** Fixed dark outfit so every trainer reads as the same sparring partner. */
const LOOK = { ...DEFAULT_LOOK, outfitColor: "#2d3044" };
/**
 * Doll at `at` (room-local x, z) that faces the player during its bout and
 * mirrors the engine's reaction clips; idles otherwise.
 */
export function FightOpponent({
  index,
  at,
  boxing = false,
}: {
  index: number;
  at: Vec2;
  boxing?: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const target = useMemo(() => new THREE.Vector3(), []);
  const walk = useRef<WalkState>({ speed: 0 });
  const shown = useRef<ReactionId | null>(null);
  const active = fighting.use().npc === index;
  useFrame(() => {
    if (active && group.current?.parent) {
      group.current.parent.worldToLocal(
        target.set(playerSpot.x, 0, playerSpot.z),
      );
      group.current.rotation.y = Math.atan2(target.x - at[0], target.z - at[1]);
    }
    const id = npcFightReaction(index);
    if (id === shown.current) return;
    shown.current = id;
    if (id)
      walk.current.react = {
        id: reactionClip(id),
        n: (walk.current.react?.n ?? 0) + 1,
      };
  });
  return (
    <group ref={group} position={[at[0], 0, at[1]]}>
      <Doll
        look={LOOK}
        mood={active ? "dance" : "idle"}
        dance={active ? "fight-stance" : undefined}
        boxing={boxing}
        walk={walk}
        seed={721}
      />
    </group>
  );
}
