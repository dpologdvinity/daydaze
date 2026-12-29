// The grandstand crowd, part of `activities/speedway` (rendered inside
// `Grandstand.tsx`): baked doll people (`peopleModel.ts`), four looks standing
// or cheering, in six rows. Each of the eight poses is one InstancedMesh, so
// the whole crowd is eight draw calls. Every fan is in the cold sim
// (`ColdCrowd`) and a collision body (`useNpcInstances`). The rows follow
// the grandstand's tiers: 0.9 m higher and 1.1 m farther toward -z each.

import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useNpcInstances } from "../../../world/npcSolids.ts";
import { seeded } from "./canvasTextures.ts";
import { FAN_MODELS, usePersonAt } from "./peopleModel.ts";
import { FAN_LOOKS } from "../../../../game/social/crowd.ts";
import { ColdCrowd, type CrowdSpot } from "../../../world/ColdCrowd.tsx";

// scratch for the stands' world origin, read once per frame by spotAt
const standsAt = new THREE.Vector3();

/** Rows and seats per row (matching the grandstand's six tiers). */
const ROWS = 6;
const COLS = 26;

/** One fan: local position (meters), yaw in radians and a size factor. */
type Seat = { x: number; y: number; z: number; yaw: number; scale: number };

/**
 * Every seat's person, shared out among the eight poses: a seeded plan (the
 * same every visit) where about 8% of seats are empty, each fan gets one of
 * the four looks, and about 28% cheer. Returns the seats per pose, indexed
 * like `FAN_MODELS` (look-major: idle, then cheer).
 */
function seatPlan(): Seat[][] {
  const rand = seeded(42);
  const plan: Seat[][] = FAN_MODELS.map(() => []);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      // an empty seat now and then
      if (rand() < 0.08) continue;
      const look = Math.floor(rand() * FAN_LOOKS.length);
      const cheers = rand() < 0.28 ? 1 : 0;
      plan[look * 2 + cheers]?.push({
        x: -21 + (c / (COLS - 1)) * 42 + (rand() - 0.5) * 0.2,
        y: r * 0.9 + 0.6,
        z: -r * 1.1 + 0.15,
        // turned to face -z (north, the track side), a little each way; note the
        // grandstand's tiers rise toward -z, so this faces up the stand
        yaw: Math.PI + (rand() - 0.5) * 0.4,
        // a little taller or shorter than the next fan
        scale: 0.94 + rand() * 0.12,
      });
    }
  }
  return plan;
}

/** One pose: all the fans sharing a baked mesh, drawn as one instanced mesh. */
function Pose({ url, seats }: { url: string; seats: Seat[] }) {
  const person = usePersonAt(url);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    seats.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.count = seats.length;
    mesh.instanceMatrix.needsUpdate = true;
  }, [person, seats]);
  useNpcInstances(ref, person);
  if (!person || seats.length === 0) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[person.geometry, person.material, seats.length]}
      frustumCulled={false}
    />
  );
}

/**
 * The crowd. `origin` is the stands' [x, z] in the parent's frame (the
 * grandstand nests it at the group's origin, so the default is only for
 * standalone use). The cold sim reads each fan's world position through the
 * group, refreshed once per frame.
 */
export function Crowd({
  origin = [0, -23],
}: {
  origin?: readonly [number, number];
}) {
  const plan = useMemo(seatPlan, []);
  // every fan joins the cold sim: her seat, and whether her look gets the female
  // sneeze recording
  const fans = useMemo(
    () =>
      plan.flatMap((seats, pose) =>
        seats.map((seat) => ({
          seat,
          female: (FAN_LOOKS[Math.floor(pose / 2)] ?? "").startsWith("female-"),
        })),
      ),
    [plan],
  );
  const stands = useRef<THREE.Group>(null);
  const spotAt = useCallback(
    (i: number, out: CrowdSpot): boolean => {
      const fan = fans[i];
      if (!fan || !stands.current) return false;
      if (i === 0) stands.current.getWorldPosition(standsAt);
      out.x = standsAt.x + fan.seat.x;
      out.y = standsAt.y + fan.seat.y;
      out.z = standsAt.z + fan.seat.z;
      out.yaw = fan.seat.yaw;
      return true;
    },
    [fans],
  );
  const female = useCallback((i: number) => fans[i]?.female ?? false, [fans]);
  return (
    <group ref={stands} position={[origin[0], 0, origin[1]]}>
      {FAN_MODELS.map((url, i) => (
        <Pose key={url} url={url} seats={plan[i] ?? []} />
      ))}
      <ColdCrowd
        prefix="fan-stand"
        count={fans.length}
        spotAt={spotAt}
        female={female}
      />
    </group>
  );
}
