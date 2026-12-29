// The breathing floor ring at every portal of a room, placed from the room's
// portal data (`src/game/rooms.ts`). Hidden when the room is drawn inside the
// city, where the doorway is the way out.
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type * as THREE from "three";
import type { RoomDefinition } from "../../../game/rooms.ts";
import { useReducedMotion } from "../../motion.ts";
import { hdr } from "./materials.ts";
import { useEmbedded } from "./embedded.ts";

/** A breathing ring on the floor at every portal (a ring of the portal's
 * radius, 18 percent thick, 1.5 cm above the floor), pulsing by 6 percent
 * unless reduced motion is on. `color` is a CSS color, boosted to HDR. */
export function PortalPads({
  room,
  color = "#ffb02e",
}: {
  room: RoomDefinition;
  color?: string;
}) {
  const group = useRef<THREE.Group>(null);
  const calm = useReducedMotion();
  // inside the city the doorway is the way out: no exit pads
  const embedded = useEmbedded();
  useFrame(({ clock }) => {
    if (!group.current || calm) return;
    const s = 1 + Math.sin(clock.elapsedTime * 2.4) * 0.06;
    for (const ring of group.current.children) ring.scale.set(s, s, 1);
  });
  if (embedded) return null;
  return (
    <group ref={group}>
      {room.portals.map((p) => (
        <mesh
          key={p.id}
          position={[p.position[0], 0.015, p.position[1]]}
          rotation-x={-Math.PI / 2}
        >
          <ringGeometry args={[p.radius * 0.82, p.radius, 48]} />
          <meshBasicMaterial
            color={hdr(color, 3)}
            toneMapped={false}
            transparent
            opacity={0.85}
          />
        </mesh>
      ))}
    </group>
  );
}
