// The people waiting outside the clubs (src/game/city/queues.ts): doll people
// baked standing by art/crowd/ (the near tier), one instanced mesh per look.
// Only the queues near the player are placed, when the plan reloads; nothing
// runs per frame.

import { useLayoutEffect, useMemo, useRef, type JSX } from "react";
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
import { coldDesk } from "../world/cold.ts";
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
import { useQuality } from "../world/quality.ts";
import { cityFurniture } from "./CityFurniture.tsx";

/** Standing on the forecourt slab. */
const GROUND = 0.1;

const url = (look: QueueLook) => crowdUrl(look, "idle", "near");
const spotsOf = (look: QueueLook) => QUEUE_SPOTS.filter((s) => s.look === look);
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

/** Ambient sneeze emitter for sick bystanders waiting in club queues. */
function QueueSneezes(): null {
  const nextCheck = useRef(0);
  const readyTimes = useRef<Map<number, number>>(new Map());
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (t < nextCheck.current) return;
    nextCheck.current = t + 1;
    const hourBucket = Math.floor(Date.now() / 3_600_000);
    for (let i = 0; i < QUEUE_SPOTS.length; i++) {
      const s = QUEUE_SPOTS[i];
      const dist = Math.hypot(s.x - playerSpot.x, s.z - playerSpot.z);
      if (dist > SNEEZE_MAX_DIST) continue;
      if (!npcHasCold(`queue-${i}`, hourBucket)) continue;
      const readyAt = readyTimes.current.get(i) ?? 0;
      if (t < readyAt) continue;
      readyTimes.current.set(i, t + 25 + ((i * 11) % 20));
      playSneeze(dist);
      coldDesk.onExpose?.({
        fromPos: [s.x, s.z],
        fromYaw: s.yaw,
        sneezerMasked: npcCoversSneeze(coldRoll()),
        severity: npcColdSeverity(`queue-${i}`, hourBucket),
      });
      break;
    }
  });
  return null;
}

export function QueueCrowd(): JSX.Element {
  const low = useQuality() === "low";
  const { at } = cityFurniture.use();
  return (
    <>
      <QueueSneezes />
      {QUEUE_LOOKS.map((look) => (
        <Look
          key={look}
          look={look}
          near={low ? QUEUE_NEAR_LOW : QUEUE_NEAR}
          at={at}
        />
      ))}
    </>
  );
}
