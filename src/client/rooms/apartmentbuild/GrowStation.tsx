// Two private grow pots atop the fixed apartment shelf, using licensed plant models.
import { Suspense } from "react";
import { growStatus, GROW_WAIT_MS } from "../../../game/home/grow.ts";
import { pouchDesk } from "../../inventory/pouchDesk.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";
import { useWorkClip } from "../shared/game3d/workClip.ts";
import { useGrowClock } from "./growClock.ts";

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
                  <Prop
                    dir="home-grow"
                    model="cannabis-mature"
                    width={0.38}
                    depth={0.38}
                    height={0.56}
                    position={[0, 0, 0]}
                  />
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
