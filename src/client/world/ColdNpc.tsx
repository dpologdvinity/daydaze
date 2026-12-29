// Joins any NPC to the cold sim. Mounted inside the NPC's own group, it reads
// her live world position each frame and registers her in `mountedBystanders`
// (so she can be infected, healed and shown in the reach overlay). Each frame
// stepNpcCold lets a sick NPC sneeze or cough on a nearby player and a healthy
// one catch a cold from a lingering germ cloud. Venue staff and room crowds
// mount ColdNpc; batched crowds share stepNpcCold through ColdCrowd.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import { coldDesk, mountedBystanders, type NpcSpot } from "./cold.ts";
import { getColdLabelMaterial } from "./coldLabel.ts";
import { newNpcColdTimer, stepNpcCold } from "./npcCold.ts";

// scratch objects for the per-frame world-position read (no allocation in useFrame)
const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, "YXZ");

/**
 * Cold-sim hook-up for one NPC: renders a group (put it inside the NPC's own
 * group) and, for a sick NPC, the dev "COLD" label when `coldDesk.showColdLabels`
 * is on. The label sprite hangs 2.05 m above her feet.
 */
export function ColdNpc({
  id,
  female,
  seed = 0,
  indoor = true,
}: {
  /** Stable cold id, shared with `infectedNpcs` and `npcHasCold`. */
  id: string;
  /** Picks the female or male sneeze recording. */
  female: boolean;
  /** Spreads her sneeze cooldown so a room never sneezes in unison. */
  seed?: number | undefined;
  /** Indoors, droplets linger longer in the infection model. */
  indoor?: boolean | undefined;
}): JSX.Element {
  const group = useRef<THREE.Group>(null);
  const label = useRef<THREE.Sprite>(null);
  // her live position, shared (by reference) with mountedBystanders
  const spot = useMemo<NpcSpot>(() => ({ x: 0, z: 0, yaw: 0 }), []);
  const labelMat = useMemo(() => getColdLabelMaterial(), []);
  const timer = useMemo(newNpcColdTimer, []);

  useEffect(() => {
    mountedBystanders.set(id, spot);
    return () => {
      // a remount under the same id may already have replaced this entry
      if (mountedBystanders.get(id) === spot) mountedBystanders.delete(id);
    };
  }, [id, spot]);

  useFrame(({ clock }) => {
    const node = group.current;
    if (!node) return;
    node.getWorldPosition(pos);
    node.getWorldQuaternion(quat);
    euler.setFromQuaternion(quat);
    spot.x = pos.x;
    spot.z = pos.z;
    spot.yaw = euler.y;

    const sick = stepNpcCold(
      id,
      spot.x,
      pos.y,
      spot.z,
      spot.yaw,
      female,
      seed,
      indoor,
      clock.elapsedTime,
      timer,
    );
    if (label.current) label.current.visible = coldDesk.showColdLabels && sick;
  });

  return (
    <group ref={group}>
      {labelMat && (
        <sprite
          ref={label}
          material={labelMat}
          position={[0, 2.05, 0]}
          scale={[0.6, 0.18, 1]}
          visible={false}
        />
      )}
    </group>
  );
}
