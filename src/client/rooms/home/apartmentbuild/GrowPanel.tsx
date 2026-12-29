// The private apartment grow station's panel (adult content). It shares the
// pouch's live saved state (`pouchDesk`); the plots and their timing rules are
// in `src/game/home/grow.ts`. This file does not check the age tier itself:
// the only caller, `ui/panels/ApartmentPanel.tsx`, mounts it behind `ADULT_OK`.
import { useState } from "react";
import { useGrowClock } from "./growClock.ts";
import { BASE_STRAINS } from "../../../../game/effects/substances.ts";
import {
  GROW_SEED_PRICE,
  GROW_YIELD,
  growStatus,
  type GrowAction,
} from "../../../../game/home/grow.ts";
import { addItem } from "../../../../game/economy/inventory.ts";
import { pouchDesk, tendGrow } from "../../../inventory/pouchDesk.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { doWork } from "../../shared/game3d/workClip.ts";

/**
 * One fieldset per pot: choose a seed to plant (costs coins), water a dry or
 * wilted plant, or harvest a ready one (blocked while the pouch is full). Each
 * action goes through `tendGrow`; its result is shown as a status note and
 * plays the matching chore clip. `onClose` closes the panel.
 */
export function GrowPanel({ onClose }: { onClose: () => void }) {
  const { grow, coins, inventory, growPending } = pouchDesk.use();
  const now = useGrowClock();
  const [note, setNote] = useState("");
  const act = async (action: GrowAction) => {
    if (!(await tendGrow(action))) {
      setNote("Could not complete that action.");
      return;
    }
    switch (action.kind) {
      case "plant":
        doWork("farm-plant", "grow");
        setNote("Planted.");
        break;
      case "water":
        doWork("farm-water", "grow");
        setNote("Watered.");
        break;
      case "harvest":
        doWork("farm-harvest", "grow");
        setNote(`Added ${GROW_YIELD} items to your pouch.`);
        break;
    }
  };
  return (
    <Panel
      title="Home grow garden"
      aria-label="Home grow garden"
      className="home-panel"
      onClose={onClose}
      closeLabel="Close grow garden"
    >
      <p role="status">{note}</p>
      {grow.map((plot, index) => {
        const status = growStatus(plot, now);
        const number = index + 1;
        const canHarvest =
          plot &&
          addItem(inventory, `joint-${plot.strain}`, GROW_YIELD) !== null;
        return (
          <fieldset key={number}>
            <legend>Pot {number}</legend>
            {!plot ? (
              <>
                <p>Choose a seed · {GROW_SEED_PRICE} coins</p>
                {BASE_STRAINS.map((strain) => (
                  <button
                    key={strain}
                    type="button"
                    disabled={growPending || coins < GROW_SEED_PRICE}
                    aria-label={`Plant ${strain} in pot ${number}`}
                    onClick={() =>
                      void act({ kind: "plant", plot: index, strain })
                    }
                  >
                    {strain}
                  </button>
                ))}
              </>
            ) : (
              <>
                <p>
                  {plot.strain} ·{" "}
                  {status.stage === "growing"
                    ? `${Math.ceil(status.remainingMs / 1000)}s left`
                    : status.stage}
                </p>
                {(status.stage === "unwatered" ||
                  status.stage === "wilted") && (
                  <button
                    type="button"
                    disabled={growPending}
                    onClick={() => void act({ kind: "water", plot: index })}
                  >
                    Water pot {number}
                  </button>
                )}
                {status.stage === "ready" && (
                  <>
                    <button
                      type="button"
                      disabled={growPending || !canHarvest}
                      onClick={() => void act({ kind: "harvest", plot: index })}
                    >
                      Harvest pot {number}
                    </button>
                    {!canHarvest && (
                      <p>
                        Your pouch is full. Make room for {GROW_YIELD} items.
                      </p>
                    )}
                  </>
                )}
              </>
            )}
          </fieldset>
        );
      })}
    </Panel>
  );
}
