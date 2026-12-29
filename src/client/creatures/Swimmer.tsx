// A fish, shark or ray following a path that is a pure function of time
// (`path(t, pose)`): the caller says where it is and which way it faces, the
// swim clip does the rest. Time runs slower under reduced motion. Used by the
// aquarium, marina and ocean (`../rooms/water/`) and the home aquascape tank.

import { useRef, type JSX } from "react";
import type {
  FishKind,
  SeaKind,
} from "../../game/venues/outdoors/creatures.ts";
import { useReducedMotion } from "../motion.ts";
import { Creature, type CreaturePose } from "./Creature.tsx";

/** One swimmer. `kind` picks the model; `scale` multiplies its usual size. Its
 * private clock (seconds on the path) runs at 0.3 speed under reduced motion. */
export function SwimmingCreature({
  kind,
  path,
  scale,
  glow,
}: {
  kind: FishKind | SeaKind;
  /** Fills in x, y, z and yaw for `t` seconds on this swimmer's own clock; should not allocate (called every frame). */
  path: (t: number, pose: CreaturePose) => void;
  scale?: number;
  /** Self-light, for creatures in a lit tank (see Creature). */
  glow?: number;
}): JSX.Element {
  const calm = useReducedMotion();
  // seconds along the path, advanced by the frame delta
  const clock = useRef(0);
  return (
    <Creature
      kind={kind}
      scale={scale}
      glow={glow}
      drive={(dt, pose) => {
        clock.current += dt * (calm ? 0.3 : 1);
        path(clock.current, pose);
        pose.clip = "swim";
      }}
    />
  );
}
