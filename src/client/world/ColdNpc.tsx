// Joins any NPC to the cold sim. Mounted inside the NPC's own group, it reads
// her live world position each frame, registers her in `mountedBystanders`
// (so she can be infected, healed and shown in the reach overlay), and lets a
// sick NPC sneeze or cough on a nearby player. Venue staff and room crowds use it; the
// street walkers and club queues keep their own batched loops.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import { playCough, playSneeze } from "../../audio/coldSounds.ts";
import {
  coldRoll,
  npcColdSeverity,
  npcCoughsInstead,
  npcCoversSneeze,
  npcHasCold,
  npcSneezeCooldown,
  npcReachDist,
  npcSneezeDue,
  npcWearsMask,
} from "../../game/cold.ts";
import {
  coldDesk,
  healedNpcs,
  isNpcInfected,
  mountedBystanders,
  type NpcSpot,
} from "./cold.ts";
import { getColdLabelMaterial } from "./coldLabel.ts";
import { playerSpot } from "./playerSpot.ts";

// scratch objects for the per-frame world-position read (no allocation in useFrame)
const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, "YXZ");

/** How often a mounted NPC re-checks whether she sneezes, in seconds. */
const CHECK_EVERY = 0.5;

/**
 * A sick NPC sneezes or coughs where she stands: the sound within earshot, then
 * the droplets handed to the player's infection check. A dev-forced sneeze is
 * always an uncovered sneeze; otherwise she sometimes coughs or covers it.
 */
export function npcSneezeOrCough(
  id: string,
  x: number,
  z: number,
  yaw: number,
  dist: number,
  forced: boolean,
  female: boolean,
  indoor: boolean,
): void {
  if (forced) coldDesk.forcedSickNpcId = null;
  const hourBucket = Math.floor(Date.now() / 3_600_000);
  const severity = npcColdSeverity(id, hourBucket);
  const cough = !forced && npcCoughsInstead(severity, coldRoll());
  if (dist <= 10) {
    if (cough) playCough(severity !== "mild", dist, female);
    else playSneeze(dist, female);
  }
  const covered = !forced && npcCoversSneeze(coldRoll());
  coldDesk.onExpose?.({
    fromPos: [x, z],
    fromYaw: yaw,
    sneezerMasked: npcWearsMask(id, hourBucket),
    coverKind: covered ? "elbow" : "none",
    severity,
    kind: cough ? "cough" : "sneeze",
    indoor,
  });
}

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
  const spot = useMemo<NpcSpot>(() => ({ x: 0, z: 0, yaw: 0 }), []);
  const labelMat = useMemo(() => getColdLabelMaterial(), []);
  const readyAt = useRef(0);
  const nextCheck = useRef(0);
  const heardForce = useRef(coldDesk.forceNearestNpcSickAt);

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

    const t = clock.elapsedTime;
    const nowMs = Date.now();
    const hourBucket = Math.floor(nowMs / 3_600_000);
    const sick =
      !healedNpcs.has(id) &&
      (isNpcInfected(id, nowMs) || npcHasCold(id, hourBucket));
    if (label.current) label.current.visible = coldDesk.showColdLabels && sick;

    // the dev panel's "infect nearest" picked her: sneeze half a second later
    if (coldDesk.forceNearestNpcSickAt !== heardForce.current) {
      heardForce.current = coldDesk.forceNearestNpcSickAt;
      if (coldDesk.forcedSickNpcId === id) {
        readyAt.current = t + 0.5;
        nextCheck.current = Math.min(nextCheck.current, t + 0.5);
      }
    }
    if (t < nextCheck.current) return;
    nextCheck.current = t + CHECK_EVERY;

    const forced = coldDesk.forcedSickNpcId === id;
    const dist = npcReachDist(
      spot.x - playerSpot.x,
      pos.y - playerSpot.y,
      spot.z - playerSpot.z,
    );
    if (!npcSneezeDue(forced, sick, dist, t, readyAt.current)) return;
    readyAt.current = t + npcSneezeCooldown(seed);
    npcSneezeOrCough(
      id,
      spot.x,
      spot.z,
      spot.yaw,
      dist,
      forced,
      female,
      indoor,
    );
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
