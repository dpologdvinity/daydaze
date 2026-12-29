// Two private grow pots atop the fixed apartment shelf, using licensed plant models.
// Adult content: this file does not check the age tier itself; its only caller,
// `Apartment.tsx`, mounts it behind `ADULT_OK` and only for the owner.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3, type Group } from "three";
import { useDetail } from "../../../world/quality.ts";
import { growStatus, GROW_WAIT_MS } from "../../../../game/home/grow.ts";
import { pouchDesk } from "../../../inventory/pouchDesk.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";
import { useWorkClip } from "../../shared/game3d/workClip.ts";
import { useGrowClock } from "./growClock.ts";

/** The camera distance (3 m, squared) inside which the detailed plant shows. */
const DETAIL_DISTANCE_SQUARED = 3 * 3;

/** Show a small pot while its own model is unavailable. */
function PotFallback() {
  return (
    <mesh position-y={0.09}>
      <cylinderGeometry args={[0.13, 0.1, 0.18, 12]} />
      <meshStandardMaterial color="#a56c4a" roughness={0.85} />
    </mesh>
  );
}

/** The full plant is drawn close to the camera or when the High-quality
 * models setting is on (`useDetail`). Keep the low model visible until the
 * detailed model has loaded. */
function MaturePlant() {
  const quality = useDetail();
  const camera = useThree((state) => state.camera);
  const low = useRef<Group>(null);
  const high = useRef<Group>(null);
  const position = useMemo(() => new Vector3(), []);
  const [hasBeenNear, setHasBeenNear] = useState(false);
  const wantsHigh = quality !== "low" || hasBeenNear;

  // Only request the detailed file when required. Once a close view requests
  // it, keep it mounted so zooming back and forth is instant.
  useEffect(() => {
    if (wantsHigh) return;
    const timer = setInterval(() => {
      if (!low.current) return;
      low.current.getWorldPosition(position);
      if (camera.position.distanceToSquared(position) < DETAIL_DISTANCE_SQUARED)
        setHasBeenNear(true);
    }, 200);
    return () => clearInterval(timer);
  }, [wantsHigh, camera, position]);

  useFrame(() => {
    if (!low.current) return;
    low.current.getWorldPosition(position);
    const near =
      camera.position.distanceToSquared(position) < DETAIL_DISTANCE_SQUARED;
    const detailed = high.current !== null && (quality !== "low" || near);
    if (high.current) high.current.visible = detailed;
    low.current.visible = !detailed;
  });
  return (
    <>
      <group ref={low} name="home-grow-mature-low">
        <AssetSlot fallback={<PotFallback />}>
          <Prop
            name="home-grow-mature-low-model"
            dir="home-grow"
            model="cannabis-mature"
            width={0.38}
            depth={0.38}
            height={0.56}
          />
        </AssetSlot>
      </group>
      {wantsHigh && (
        <AssetSlot>
          <group ref={high} visible={false} name="home-grow-mature-high">
            <Prop
              name="home-grow-mature-high-model"
              dir="home-grow"
              model="cannabis-mature-hq"
              width={0.38}
              depth={0.38}
              height={0.56}
            />
          </group>
        </AssetSlot>
      )}
    </>
  );
}

/**
 * The grow pots, one per plot in the pouch's grow state, at x 3.17 and 3.59 on
 * the shelf top (y 2.2, z -2.2). A planted pot grows through four stages by
 * the time left; the last shows the mature plant. A wilted plant leans. The
 * clock refreshes each second; the chore clip plays on the doll through
 * `useWorkClip`.
 */
export function GrowStation() {
  const { grow } = pouchDesk.use();
  const now = useGrowClock();
  useWorkClip("home-grow");
  return (
    <>
      {grow.map((plot, index) => {
        const status = growStatus(plot, now);
        const stage = Math.max(
          1,
          Math.ceil((1 - status.remainingMs / GROW_WAIT_MS) * 4),
        );
        return (
          <group
            key={index}
            position={[3.17 + index * 0.42, 2.2, -2.2]}
            name={`home-grow-pot-${index + 1}`}
          >
            {plot && stage === 4 ? (
              <group rotation-z={status.stage === "wilted" ? 0.14 : 0}>
                <MaturePlant />
              </group>
            ) : (
              <AssetSlot fallback={<PotFallback />}>
                <Prop
                  dir="shops"
                  model="planter_pot_clay"
                  width={0.26}
                  depth={0.26}
                  height={0.18}
                  position={[0, 0, 0]}
                />
                {plot && (
                  <group
                    position-y={0.14}
                    rotation-z={status.stage === "wilted" ? 0.28 : 0}
                  >
                    <Prop
                      key={stage}
                      dir="home-grow"
                      model="cannabis-young"
                      paint={status.stage === "wilted" ? "#9b9855" : "#719b4d"}
                      width={0.1 + stage * 0.08}
                      depth={0.1 + stage * 0.08}
                      height={0.12 + stage * 0.09}
                      position={[0, 0, 0]}
                    />
                  </group>
                )}
              </AssetSlot>
            )}
          </group>
        );
      })}
    </>
  );
}
