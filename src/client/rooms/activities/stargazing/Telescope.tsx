// The Marquise telescope in the physical rooftop scene, part of
// `activities/stargazing` and composed by `../HotelRooftop.tsx`. It draws the
// telescope model and drives the walk-to-telescope handshake with the HUD
// panel (`SkyPanel.tsx`) through `./session.ts`: when asked, it walks the
// player to the stand beside the telescope, opens the journal on arrival, and
// closes it again if she wanders off. Room space (+z south, meters).
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef } from "react";
import {
  TELESCOPE_SITE,
  TELESCOPE_STAND,
} from "../../../../game/minigames/hotelRooftop.ts";
import type { Player } from "../../../world/PlayerController.tsx";
import { CityHobbyProp } from "../../shared/CityHobbyProp.tsx";
import type { PickHandler } from "../../shared/Floor.tsx";
import { useEndOnUnmount } from "../../shared/useNow.ts";
import { telescopeDesk } from "./session.ts";

/** Whether the player is within 2 m of the telescope (the stand is 1.2 m away). */
function nearTelescope(player: Player): boolean {
  return (
    Math.hypot(
      player.pos.x - TELESCOPE_SITE[0],
      player.pos.z - TELESCOPE_SITE[1],
    ) <= 2
  );
}

/**
 * The scene half of the telescope desk. `player` is the shared player handle
 * and `onPick` the room's walk-to-point handler. The model falls back to a
 * plain tripod and tube while the GLB loads or is missing.
 */
export function Telescope({
  player,
  onPick,
}: {
  player: Player;
  onPick: PickHandler;
}) {
  const { requested } = telescopeDesk.use();
  // true once this component has sent the player walking to the stand
  const walking = useRef(false);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    telescopeDesk.set({ readReach: () => nearTelescope(player) });
    return () => telescopeDesk.set({ readReach: null });
  }, [player]);
  // reacts to a walk request: cancel (re-pick her own spot to stop a walk we
  // started), open at once if she is already near, else walk to the stand
  useEffect(() => {
    if (!requested) {
      if (walking.current && !nearTelescope(player))
        onPick([player.pos.x, player.pos.z]);
      walking.current = false;
      return;
    }
    if (nearTelescope(player))
      telescopeDesk.set({ open: true, requested: false });
    else if (!walking.current) {
      walking.current = true;
      onPick(TELESCOPE_STAND);
    }
    invalidate();
  }, [requested, player, onPick, invalidate]);
  // per-frame arrival and departure check: open on reaching the telescope,
  // close on walking away (no allocation: it only reads the store)
  useFrame(() => {
    const current = telescopeDesk.get();
    if (current.requested && nearTelescope(player))
      telescopeDesk.set({ open: true, requested: false });
    if (current.open && !nearTelescope(player))
      telescopeDesk.set({ open: false });
  });
  // Clears the walk only when the scene is really gone: dev StrictMode re-runs
  // effects when Suspense reveals the room again after a slow load, and a plain
  // cleanup wiped a walk request made before the rooftop mounted (#1576).
  const end = useCallback(
    () => telescopeDesk.set({ requested: false, open: false }),
    [],
  );
  useEndOnUnmount(end, telescopeDesk);
  return (
    <group position={[TELESCOPE_SITE[0], 0, TELESCOPE_SITE[1]]}>
      <CityHobbyProp
        model="rooftop-telescope"
        width={1.3}
        depth={1.3}
        height={1.45}
        fallback={
          <group>
            <mesh position={[0, 0.42, 0]}>
              <cylinderGeometry args={[0.08, 0.38, 0.84, 10]} />
              <meshStandardMaterial color="#484b53" />
            </mesh>
            <mesh position={[0, 1, 0]} rotation-z={Math.PI / 3}>
              <cylinderGeometry args={[0.12, 0.16, 0.72, 14]} />
              <meshStandardMaterial color="#b1a99c" />
            </mesh>
          </group>
        }
      />
    </group>
  );
}
