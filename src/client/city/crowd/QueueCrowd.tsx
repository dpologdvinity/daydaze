// The people waiting outside the clubs (src/game/city/crowd/queues.ts): doll people
// baked standing by art/crowd/ (the near tier), one instanced mesh per look.
// Only the queues near the player are placed, and only when the plan reloads
// (`cityFurniture.at` changes); the one per-frame job is the dev "COLD" label
// visibility, plus whatever ColdCrowd does for the cold sim.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type JSX,
} from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { npcHasCold } from "../../../game/health/cold.ts";
import { coldDesk, healedNpcs, isNpcInfected } from "../../world/cold.ts";
import { getColdLabelMaterial } from "../../world/coldLabel.ts";
import { ColdCrowd, type CrowdSpot } from "../../world/ColdCrowd.tsx";
import {
  QUEUE_LOOKS,
  QUEUE_NEAR,
  QUEUE_NEAR_LOW,
  QUEUE_SPOTS,
  type QueueLook,
} from "../../../game/city/crowd/queues.ts";
import { hash } from "../../../game/city/hash.ts";
import {
  inWalkInSightline,
  type WalkIn,
} from "../../../game/city/buildings/walkIns.ts";
import { crowdUrl } from "../../../game/social/crowd.ts";
import { usePersonAt } from "../../rooms/activities/speedway/peopleModel.ts";
import { useNpcInstances } from "../../world/npcSolids.ts";
import { useDetail } from "../../world/quality.ts";
import { cityFurniture } from "../street/CityFurniture.tsx";
import { useIndoorWalkIn } from "../here.ts";

/** Height (meters) of the forecourt slab the queued people stand on. */
const GROUND = 0.1;

const url = (look: QueueLook) => crowdUrl(look, "idle", "near");
const QUEUE_SPOT_ENTRIES = QUEUE_SPOTS.map((s, i) => ({
  ...s,
  id: `queue-${i}`,
}));
const spotsOf = (look: QueueLook) =>
  QUEUE_SPOT_ENTRIES.filter((s) => s.look === look);
const dummy = new THREE.Object3D();

// looks whose model has loaded: only their figures stand in the queue, so
// only they join the cold sim (a failed or loading model shows nobody)
const shownLooks = new Set<QueueLook>();

/**
 * One look: an instanced mesh of the queued people wearing it who are within
 * `near` meters of `at` (and, inside a walk-in, in its sightline).
 */
function Look({
  look,
  near,
  at,
  indoor,
}: {
  look: QueueLook;
  near: number;
  at: readonly [number, number];
  indoor: WalkIn | null;
}): JSX.Element | null {
  const person = usePersonAt(url(look));
  const mine = useMemo(() => spotsOf(look), [look]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!person) return;
    shownLooks.add(look);
    return () => {
      shownLooks.delete(look);
    };
  }, [person, look]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    let n = 0;
    for (const s of mine) {
      if (Math.hypot(s.x - at[0], s.z - at[1]) > near) continue;
      if (indoor && !inWalkInSightline(indoor, s.x, s.z)) continue;
      dummy.position.set(s.x, GROUND, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      // a little taller or shorter, so a line is not a row of twins
      dummy.scale.setScalar(0.94 + hash(s.x, s.z, 5) * 0.12);
      dummy.updateMatrix();
      mesh.setMatrixAt(n++, dummy.matrix);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  }, [person, mine, near, at, indoor]);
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

// Whether queue spot `i` wears a female look (picks the cough and sneeze voice).
const queueFemale = (i: number): boolean =>
  QUEUE_SPOTS[i].look.startsWith("female-");

/**
 * Club-queue bystanders in the cold sim (ColdCrowd: infection, germ clouds,
 * sneezes and coughs) plus their dev "COLD" labels. Only spots whose model has
 * loaded and that are near (and visible from inside a walk-in) take part.
 */
function QueueSneezes({
  near,
  at,
  indoor,
}: {
  near: number;
  at: readonly [number, number];
  indoor: WalkIn | null;
}): JSX.Element {
  const labelMat = useMemo(() => getColdLabelMaterial(), []);
  const labelRefs = useRef<Map<number, THREE.Sprite>>(new Map());
  const spotAt = useCallback(
    (i: number, out: CrowdSpot): boolean => {
      const s = QUEUE_SPOTS[i];
      if (!shownLooks.has(s.look)) return false;
      if (Math.hypot(s.x - at[0], s.z - at[1]) > near) return false;
      if (indoor && !inWalkInSightline(indoor, s.x, s.z)) return false;
      out.x = s.x;
      out.y = GROUND;
      out.z = s.z;
      out.yaw = s.yaw;
      return true;
    },
    [near, at, indoor],
  );

  useFrame(() => {
    const nowMs = Date.now();
    const hourBucket = Math.floor(nowMs / 3_600_000);
    for (const [i, sprite] of labelRefs.current) {
      const id = `queue-${i}`;
      const s = QUEUE_SPOTS[i];
      sprite.visible =
        coldDesk.showColdLabels &&
        shownLooks.has(s.look) &&
        (!indoor || inWalkInSightline(indoor, s.x, s.z)) &&
        !healedNpcs.has(id) &&
        (isNpcInfected(id, nowMs) || npcHasCold(id, hourBucket));
    }
  });
  return (
    <>
      <ColdCrowd
        prefix="queue"
        count={QUEUE_SPOTS.length}
        spotAt={spotAt}
        female={queueFemale}
      />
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

/** Mounts every club queue near the player: the figures and their cold sim. */
export function QueueCrowd(): JSX.Element {
  const low = useDetail() === "low";
  const indoor = useIndoorWalkIn(low);
  const near = low ? QUEUE_NEAR_LOW : QUEUE_NEAR;
  const { at } = cityFurniture.use();
  return (
    <>
      <QueueSneezes near={near} at={at} indoor={indoor} />
      {QUEUE_LOOKS.map((look) => (
        <Look key={look} look={look} near={near} at={at} indoor={indoor} />
      ))}
    </>
  );
}
