// Two private grow pots atop the fixed apartment shelf, using licensed plant models.
import { Suspense, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Group } from "three";
import { useQuality } from "../../world/quality.ts";
import { growStatus, GROW_WAIT_MS } from "../../../game/home/grow.ts";
import { pouchDesk } from "../../inventory/pouchDesk.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";
import { useWorkClip } from "../shared/game3d/workClip.ts";
import { useGrowClock } from "./growClock.ts";

/** The full plant is drawn close to the camera or on Balanced/Realistic.
 * Keep the low model visible until the detailed model has loaded. */
function MaturePlant() {
  const quality = useQuality();
  const low = useRef<Group>(null);
  const high = useRef<Group>(null);
  const position = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    if (!low.current || !high.current) return;
    low.current.getWorldPosition(position);
    const near = camera.position.distanceToSquared(position) < 3 * 3;
    const detailed = quality !== "low" || near;
    high.current.visible = detailed;
    low.current.visible = !detailed;
  });
  return (
    <>
      <group ref={low} name="home-grow-mature-low">
        <Prop
          dir="home-grow"
          model="cannabis-mature"
          width={0.38}
          depth={0.38}
          height={0.56}
        />
      </group>
      <AssetBoundary fallback={null}>
        <Suspense fallback={null}>
          <group ref={high} visible={false} name="home-grow-mature-high">
            <Prop
              dir="home-grow"
              model="cannabis-mature-hq"
              width={0.38}
              depth={0.38}
              height={0.56}
            />
          </group>
        </Suspense>
      </AssetBoundary>
    </>
  );
}

export function GrowStation() {
  const { grow } = pouchDesk.use();
  const now = useGrowClock();
  useWorkClip("home-grow");
  return (
    <AssetBoundary fallback={null}>
      <Suspense fallback={null}>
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
                <>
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
                        width={0.1 + stage * 0.08}
                        depth={0.1 + stage * 0.08}
                        height={0.12 + stage * 0.09}
                        position={[0, 0, 0]}
                      />
                    </group>
                  )}
                </>
              )}
            </group>
          );
        })}
      </Suspense>
    </AssetBoundary>
  );
}
