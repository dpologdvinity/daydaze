// The walk-in venues' real rooms inside their city storefronts (#669): the
// nearest one or two pilot rooms near the player are drawn as children of
// their placement (game/city/walkIns.ts), so they show through the glass and
// she walks in among their tables, NPCs and seats. Each is the same room
// component its standalone scene uses (World passes `renderRoom`, so the
// city never imports SCENES), drawn under EmbeddedRoom so it leaves the
// sky, environment, mirror floor and exit pads to the city; any real light
// it still mounts is switched off before it is drawn, so the city keeps
// its light rig and its four-light cap.
import { useFrame } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from "react";
import * as THREE from "three";
import type { RoomId } from "../../game/roomTypes.ts";
import { WALK_INS, interiorsToMount } from "../../game/city/walkIns.ts";
import { AssetBoundary } from "../rooms/shared/AssetBoundary.tsx";
import { EmbeddedRoom } from "../rooms/shared/embedded.ts";
import { createStore } from "../rooms/shared/store.ts";
import type { Player } from "../world/PlayerController.tsx";
import { useQuality } from "../world/quality.ts";

/** The venues whose rooms are drawn right now; WalkInShells hides their
 * furnishing proxies. */
export const mountedInteriors = createStore<{ venues: readonly RoomId[] }>({
  venues: [],
});

/** `?interiors=0` leaves the shells empty, to compare budgets. */
const NO_INTERIORS =
  new URLSearchParams(location.search).get("interiors") === "0";

/** The low tier mounts a room only this near (meters). */
const LOW_REACH = 25;

/** Frames between picks: a walk covers well under a meter between them. */
const PICK_EVERY = 12;

/**
 * The room's contents a touch inside the shell (0.4% smaller across the
 * floor), so its wall boxes' outer faces clear the facade planes they
 * would otherwise share; seats and NPCs move by under 3 cm.
 */
const INSET: readonly [number, number, number] = [0.996, 1, 0.996];

/** Switches a light off; bound once, so the per-frame walk allocates nothing. */
function quench(o: THREE.Object3D): void {
  if (o instanceof THREE.Light) o.visible = false;
}

/** One venue's room at its placement, with its lights quenched. */
function Interior({
  venue,
  children,
}: {
  venue: RoomId;
  children: ReactNode;
}): JSX.Element | null {
  const group = useRef<THREE.Group>(null);
  // before every draw: a light mounted late (after a Suspense) never lights
  // the city for even one frame
  useFrame(() => group.current?.traverse(quench));
  const w = WALK_INS.find((p) => p.venue === venue);
  if (!w) return null;
  return (
    <group
      ref={group}
      name={`walk-in-${venue}`}
      position={[...w.floor.origin]}
      rotation-y={w.floor.yaw}
      scale={[...INSET]}
    >
      <AssetBoundary>
        <Suspense fallback={null}>{children}</Suspense>
      </AssetBoundary>
    </group>
  );
}

/** The nearest walk-in rooms: one within 25 m on the low tier, two within
 * 60 m otherwise. */
export function WalkInInteriors({
  player,
  renderRoom,
}: {
  player: Player;
  renderRoom: (venue: RoomId) => ReactNode;
}): JSX.Element {
  const tier = useQuality();
  const max = NO_INTERIORS ? 0 : tier === "low" ? 1 : 2;
  const [venues, setVenues] = useState<readonly RoomId[]>([]);
  const frame = useRef(0);
  useEffect(() => () => mountedInteriors.set({ venues: [] }), []);
  useFrame(() => {
    if (frame.current++ % PICK_EVERY) return;
    const next = interiorsToMount(
      player.pos.x,
      player.pos.z,
      venues,
      max,
      // the low tier pays for a room only up close
      tier === "low" ? LOW_REACH : undefined,
    );
    if (next.join() === venues.join()) return;
    setVenues(next);
    mountedInteriors.set({ venues: next });
  });
  return (
    <EmbeddedRoom.Provider value>
      {venues.map((venue) => (
        <Interior key={venue} venue={venue}>
          {renderRoom(venue)}
        </Interior>
      ))}
    </EmbeddedRoom.Provider>
  );
}
