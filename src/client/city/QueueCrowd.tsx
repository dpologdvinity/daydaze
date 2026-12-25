// The people waiting outside the clubs (src/game/city/queues.ts): doll people
// baked standing by art/crowd/ (the near tier), one instanced mesh per look.
// Only the queues near the player are placed, when the plan reloads; nothing
// runs per frame.

import { useEffect, useLayoutEffect, useMemo, useRef, type JSX } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { playSneeze } from "../../audio/coldSounds.ts";
import {
  coldRoll,
  npcColdSeverity,
  npcCoversSneeze,
  npcHasCold,
  SNEEZE_MAX_DIST,
} from "../../game/cold.ts";
import { coldDesk, isNpcInfected, mountedBystanders } from "../world/cold.ts";
import { getColdLabelMaterial } from "./Pedestrians.tsx";
import { playerSpot } from "../world/playerSpot.ts";
import {
  QUEUE_LOOKS,
  QUEUE_NEAR,
  QUEUE_NEAR_LOW,
  QUEUE_SPOTS,
  type QueueLook,
} from "../../game/city/queues.ts";
import { hash } from "../../game/city/hash.ts";
import { crowdUrl } from "../../game/crowd.ts";
import { usePersonAt } from "../rooms/speedway/peopleModel.ts";
import { useNpcInstances } from "../world/npcSolids.ts";
import { useDetail } from "../world/quality.ts";
import { cityFurniture } from "./CityFurniture.tsx";

/** Standing on the forecourt slab. */
const GROUND = 0.1;

const url = (look: QueueLook) => crowdUrl(look, "idle", "near");
const QUEUE_SPOT_ENTRIES = QUEUE_SPOTS.map((s, i) => ({
  ...s,
  id: `queue-${i}`,
}));
const spotsOf = (look: QueueLook) =>
  QUEUE_SPOT_ENTRIES.filter((s) => s.look === look);
const dummy = new THREE.Object3D();

/** One look: an instanced mesh of the queued people wearing it who are near. */
function Look({
  look,
  near,
  at,
}: {
  look: QueueLook;
  near: number;
  at: readonly [number, number];
}): JSX.Element | null {
  const person = usePersonAt(url(look));
  const mine = useMemo(() => spotsOf(look), [look]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!person) return;
    const added: string[] = [];
    for (const s of mine) {
      if (Math.hypot(s.x - at[0], s.z - at[1]) > near) continue;
      mountedBystanders.set(s.id, { x: s.x, z: s.z });
      added.push(s.id);
    }
    return () => {
      for (const id of added) mountedBystanders.delete(id);
    };
  }, [person, mine, near, at]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    let n = 0;
    for (const s of mine) {
      if (Math.hypot(s.x - at[0], s.z - at[1]) > near) continue;
      dummy.position.set(s.x, GROUND, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      // a little taller or shorter, so a line is not a row of twins
      dummy.scale.setScalar(0.94 + hash(s.x, s.z, 5) * 0.12);
      dummy.updateMatrix();
      mesh.setMatrixAt(n++, dummy.matrix);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  }, [person, mine, near, at]);
  useNpcInstances(ref, person);
  if (!person || mine.length === 0) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[person.geometry, person.material, mine.length]}
      frustumCulled={false}
    />
  );
}

/** Ambient sneeze emitter and dev "COLD" labels for bystanders waiting in club queues. */
function QueueSneezes({
  near,
  at,
}: {
  near: number;
  at: readonly [number, number];
}): JSX.Element {
  const nextCheck = useRef(0);
  const readyTimes = useRef<Map<number, number>>(new Map());
  const heardForceSick = useRef(coldDesk.forceNearestNpcSickAt);
  const labelMat = useMemo(() => getColdLabelMaterial(), []);
  const labelRefs = useRef<Map<number, THREE.Sprite>>(new Map());

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const nowMs = Date.now();
    const hourBucket = Math.floor(nowMs / 3_600_000);
    if (coldDesk.showColdLabels) {
      for (const [i, sprite] of labelRefs.current) {
        const id = `queue-${i}`;
        sprite.visible = isNpcInfected(id, nowMs) || npcHasCold(id, hourBucket);
      }
    } else {
      for (const sprite of labelRefs.current.values()) {
        if (sprite.visible) sprite.visible = false;
      }
    }
    if (coldDesk.forceNearestNpcSickAt !== heardForceSick.current) {
      heardForceSick.current = coldDesk.forceNearestNpcSickAt;
      const forcedId = coldDesk.forcedSickNpcId;
      if (forcedId && forcedId.startsWith("queue-")) {
        const idx = Number(forcedId.slice("queue-".length));
        if (Number.isInteger(idx) && idx >= 0 && idx < QUEUE_SPOTS.length) {
          readyTimes.current.set(idx, t + 0.5);
          nextCheck.current = Math.min(nextCheck.current, t + 0.5);
        }
      }
    }
    if (t < nextCheck.current) return;
    nextCheck.current = t + 0.5;
    for (let i = 0; i < QUEUE_SPOTS.length; i++) {
      const s = QUEUE_SPOTS[i];
      const id = `queue-${i}`;
      const forced = coldDesk.forcedSickNpcId === id;
      const dist = Math.hypot(s.x - playerSpot.x, s.z - playerSpot.z);
      if (!forced && dist > SNEEZE_MAX_DIST) continue;
      if (!isNpcInfected(id, nowMs) && !npcHasCold(id, hourBucket)) continue;
      const readyAt = readyTimes.current.get(i) ?? 0;
      if (t < readyAt) continue;
      readyTimes.current.set(i, t + 25 + ((i * 11) % 20));
      if (forced) coldDesk.forcedSickNpcId = null;
      if (dist <= 10) playSneeze(dist, s.look.startsWith("female-"));
      coldDesk.onExpose?.({
        fromPos: [s.x, s.z],
        fromYaw: s.yaw,
        sneezerMasked: false,
        coverKind: forced
          ? "none"
          : npcCoversSneeze(coldRoll())
            ? "elbow"
            : "none",
        severity: npcColdSeverity(id, hourBucket),
        kind: "sneeze",
        indoor: false,
      });
      break;
    }
  });
  return (
    <>
      {labelMat &&
        QUEUE_SPOTS.map((s, i) => {
          if (Math.hypot(s.x - at[0], s.z - at[1]) > near) return null;
          return (
            <sprite
              key={`queue-cold-${i}`}
              ref={(node) => {
                if (node) labelRefs.current.set(i, node);
                else labelRefs.current.delete(i);
              }}
              material={labelMat}
              position={[s.x, GROUND + 2.05, s.z]}
              scale={[0.6, 0.18, 1]}
              visible={false}
            />
          );
        })}
    </>
  );
}

export function QueueCrowd(): JSX.Element {
  const low = useDetail() === "low";
  const near = low ? QUEUE_NEAR_LOW : QUEUE_NEAR;
  const { at } = cityFurniture.use();
  return (
    <>
      <QueueSneezes near={near} at={at} />
      {QUEUE_LOOKS.map((look) => (
        <Look key={look} look={look} near={near} at={at} />
      ))}
    </>
  );
}
