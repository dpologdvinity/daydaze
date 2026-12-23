// Cold status, energy bar, mask toggle, and care actions (medicine, water,
// resting in bed). Mirrors InjuryHud.tsx and reuses the shared Panel kit.

import { useEffect, useState } from "react";
import {
  coldLabel,
  coldStage,
  isForcedDown,
  isSick,
  MEDICINE_COOLDOWN_MS,
  MEDICINE_COST,
  symptomsSuppressed,
  tissueReady,
  TISSUE_COST,
  TISSUE_MAX,
  type ColdSave,
} from "../../game/cold.ts";
import { coldDesk } from "../world/cold.ts";
import { Panel } from "./kit/index.ts";

export function ColdHud({
  cold,
  hospital,
  apartment,
  coins,
  onMedicine,
  onDrink,
  onToggleRest,
  onToggleMask,
  onTissue,
  onBuyTissues,
}: {
  cold: ColdSave;
  hospital: boolean;
  apartment: boolean;
  coins: number;
  onMedicine: () => void;
  onDrink: () => void;
  onToggleRest: () => void;
  onToggleMask: () => void;
  onTissue: () => void;
  onBuyTissues: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const sick = isSick(cold, now);
  const stage = coldStage(cold, now);
  const forced = isForcedDown(cold, now);
  const show =
    sick ||
    cold.resting ||
    cold.passedOut ||
    cold.energy < 95 ||
    cold.masked ||
    hospital;
  if (!show) return null;

  const leftMs =
    sick && cold.endsAt !== null ? Math.max(0, cold.endsAt - now) : 0;
  const medCooldown =
    cold.lastMedicineAt !== null &&
    now - cold.lastMedicineAt < MEDICINE_COOLDOWN_MS;
  const energy = Math.round(cold.energy);
  const eased = symptomsSuppressed(cold, now);
  const buildingUp = now < coldDesk.sneezeBuildUpUntil;

  return (
    <Panel title="Health" className="home-panel injury-hud" aria-label="Health">
      <p role="status" aria-live="polite">
        {buildingUp && !coldDesk.pendingSneezeCovered
          ? "Achoo building up — cover it!"
          : coldLabel(cold, now)}
        {leftMs > 0 ? ` — ${Math.ceil(leftMs / 60_000)}m left` : ""}
        {eased
          ? " (symptoms eased by medicine)"
          : stage === "severe" && !cold.resting
            ? " (sneezing often)"
            : ""}
      </p>
      <p>
        Energy: {energy}%{cold.masked ? " · Mask on" : ""}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
        {buildingUp && !coldDesk.pendingSneezeCovered && (
          <button
            type="button"
            onClick={() => {
              coldDesk.pendingSneezeCovered = true;
              coldDesk.onNotice?.("You covered your sneeze just in time!");
            }}
          >
            Cover sneeze!
          </button>
        )}
        <button
          type="button"
          disabled={cold.tissues < 1 || tissueReady(cold, now)}
          onClick={onTissue}
        >
          {tissueReady(cold, now) ? "Tissue ready" : `Tissue (${cold.tissues})`}
        </button>
        <button
          type="button"
          disabled={coins < TISSUE_COST || cold.tissues >= TISSUE_MAX}
          onClick={onBuyTissues}
        >
          Buy tissues ({TISSUE_COST} coins)
        </button>
        <button type="button" onClick={onToggleMask}>
          {cold.masked ? "Remove mask" : "Wear mask"}
        </button>
        {sick && (
          <button
            type="button"
            disabled={coins < MEDICINE_COST || medCooldown}
            onClick={onMedicine}
          >
            {medCooldown
              ? "Medicine (cooling)"
              : `Medicine (${MEDICINE_COST} coins)`}
          </button>
        )}
        {(sick || cold.energy < 90) && (
          <button type="button" onClick={onDrink}>
            Drink water
          </button>
        )}
        {(sick || apartment || hospital || cold.resting) && (
          <button
            type="button"
            disabled={cold.resting && forced}
            onClick={onToggleRest}
          >
            {cold.resting
              ? forced
                ? "Recovering..."
                : "Get up"
              : apartment
                ? "Rest in bed"
                : "Rest"}
          </button>
        )}
      </div>
    </Panel>
  );
}
