// The cars parked along Downtown's curbs (PARKED_CARS in
// src/game/city/street/dressing.ts), drawn from the same downloaded bodies as the
// traffic (trafficBodies.ts): one instanced draw per body and level of detail,
// only the cars within range of the player, repacked when she has moved.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  PARKED_CARS,
  parkedRange,
} from "../../../game/city/street/dressing.ts";
import { PARKED_RANGE_SCALE, carFarAt } from "../../../game/city/lod.ts";
import { inWalkInSightline } from "../../../game/city/buildings/walkIns.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { useDetail, useGraphics } from "../../world/quality.ts";
import { useIndoorWalkIn } from "../here.ts";
import { useTrafficBodies } from "./trafficBodies.ts";

/** She must move this far (meters) before the cars are repacked. */
const REPACK = 2;
/** Camera movement (meters) that triggers a repack so LOD picks track the lens. */
const CAM_REPACK = 3;

/**
 * Draws the parked cars near her. Sets `data-parked-cars="ready"` on the
 * canvas after the first pack (tests wait on it); inside a walk-in on the low
 * tier only the cars in its sightline are drawn.
 */
export function ParkedCars({ player }: { player: Player }) {
  const tier = useDetail();
  const indoor = useIndoorWalkIn(tier === "low");
  const { lod } = useGraphics();
  const bodies = useTrafficBodies(PARKED_CARS.length);
  const colors = useMemo(
    () => PARKED_CARS.map((car) => new THREE.Color(car.color)),
    [],
  );
  // what the last repack was made for, to skip frames when nothing changed
  const packed = useRef({
    x: Infinity,
    z: Infinity,
    cx: Infinity,
    cy: Infinity,
    cz: Infinity,
    tier: "",
    lod: "",
    indoor: "",
  });
  const canvas = useThree((state) => state.gl.domElement);
  const camera = useThree((state) => state.camera);
  // the bodies download behind Suspense: tests wait on data-parked-cars
  useEffect(
    () => () => {
      delete canvas.dataset.parkedCars;
    },
    [canvas],
  );

  useFrame(() => {
    const { x, z } = player.pos;
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const last = packed.current;
    const indoorKey = indoor?.venue ?? "";
    if (
      Math.hypot(x - last.x, z - last.z) < REPACK &&
      Math.hypot(cx - last.cx, cy - last.cy, cz - last.cz) < CAM_REPACK &&
      last.tier === tier &&
      last.lod === lod &&
      last.indoor === indoorKey
    )
      return;
    last.x = x;
    last.z = z;
    last.cx = cx;
    last.cy = cy;
    last.cz = cz;
    last.tier = tier;
    last.lod = lod;
    last.indoor = indoorKey;
    const rangeScale = PARKED_RANGE_SCALE[lod][tier];
    bodies.reset();
    PARKED_CARS.forEach((car, i) => {
      if (indoor && !inWalkInSightline(indoor, car.x, car.z)) return;
      const distance = Math.hypot(car.x - x, car.z - z);
      if (distance > parkedRange(car, tier) * rangeScale) return;
      const camDistance = Math.hypot(car.x - cx, -cy, car.z - cz);
      bodies.put(
        car.body,
        colors[i],
        car.x,
        car.z,
        car.yaw,
        carFarAt(tier, lod, camDistance),
      );
    });
    bodies.flush();
    canvas.dataset.parkedCars = "ready";
  });

  return (
    <>
      {bodies.all.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  );
}
