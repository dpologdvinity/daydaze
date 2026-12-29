// The Health panel: cold status line, energy percentage, mask toggle and care
// actions (tissues, cough drops, fever patches, flu test, medicine, water,
// resting). It only displays and requests: rules, timers and costs come from
// `src/game/health/cold.ts`, and purchases and item use go through the
// `coldDesk` bridge (`../../world/cold.ts`) or the callbacks `App.tsx`
// passes in. Mirrors InjuryHud.tsx and reuses the kit Panel.

import { useEffect, useState } from "react";
import {
  COUGH_DROP_COST,
  COUGH_DROP_MAX,
  FEVER_PATCH_COST,
  FEVER_PATCH_MAX,
  FLU_TEST_COST,
  coldLabel,
  coldStage,
  coughSuppressed,
  feverPatchActive,
  feverTempF,
  isForcedDown,
  isImmune,
  isSick,
  MEDICINE_COOLDOWN_MS,
  MEDICINE_COST,
  symptomPhase,
  symptomsSuppressed,
  tissueReady,
  TISSUE_COST,
  TISSUE_MAX,
  type ColdSave,
} from "../../../game/health/cold.ts";
import { coldDesk } from "../../world/cold.ts";
import { Panel } from "../kit/index.ts";

/**
 * Props: `cold` is the saved cold state; `hospital` and `apartment` say where
 * the player stands (they unlock the flu test and "Rest in bed"); `coins` gates
 * every purchase button. Renders nothing while healthy (see `show` below).
 */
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
  // Wall-clock "now", refreshed every 350 ms so the time-based helpers from
  // game/health/cold.ts (cooldowns, effect timers) re-evaluate; they take `now` as an argument.
  const [now, setNow] = useState(() => Date.now());
  // The player collapsed the panel to a "Health" chip.
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 350);
    return () => window.clearInterval(timer);
  }, []);

  const sick = isSick(cold, now);
  const stage = coldStage(cold, now);
  const forced = isForcedDown(cold, now);
  // Visible while ill, resting, passed out, below 95% energy, masked or in a hospital.
  const show =
    sick ||
    cold.resting ||
    cold.passedOut ||
    cold.energy < 95 ||
    cold.masked ||
    hospital;
  if (!show) return null;

  // Milliseconds of illness left (0 when healthy or no end time is set).
  const leftMs =
    sick && cold.endsAt !== null ? Math.max(0, cold.endsAt - now) : 0;
  const medCooldown =
    cold.lastMedicineAt !== null &&
    now - cold.lastMedicineAt < MEDICINE_COOLDOWN_MS;
  const energy = Math.round(cold.energy);
  const eased = symptomsSuppressed(cold, now);
  const dropOn = coughSuppressed(cold, now);
  const patchOn = feverPatchActive(cold, now);
  const tempF = feverTempF(cold, now);
  const immune = isImmune(cold, now);
  const phase = symptomPhase(cold, now);
  // A sneeze is winding up (the world sets the deadline): offer "Cover sneeze!".
  const buildingUp = now < coldDesk.sneezeBuildUpUntil;

  if (hidden) {
    return (
      <button
        type="button"
        className="hud-restore-chip cold-hud-chip"
        aria-label="Show health"
        onClick={() => setHidden(false)}
      >
        Health
      </button>
    );
  }

  return (
    <Panel
      title="Health"
      className="home-panel cold-hud"
      aria-label="Health"
      onClose={() => setHidden(true)}
      closeLabel="Hide health"
      // Inline overrides of the `.home-panel` rule in styles/panels.css: a 320 px width, no right inset, and the sheet stacking level.
      style={{
        left: "calc(var(--gutter) + env(safe-area-inset-left))",
        right: "auto",
        width: "min(320px, calc(100vw - 2 * var(--gutter)))",
        zIndex: "var(--z-sheet)",
      }}
    >
      <p role="status" aria-live="polite">
        {/* Status line: sneeze warning, else the stage label, plus symptom phase, time left and one modifier note. */}
        {buildingUp && !coldDesk.pendingSneezeCovered
          ? "Achoo building up — cover it!"
          : coldLabel(cold, now)}
        {sick && phase !== "none" ? ` (${phase})` : ""}
        {leftMs > 0 ? ` — ${Math.ceil(leftMs / 60_000)}m left` : ""}
        {eased
          ? " · symptoms eased"
          : dropOn
            ? " · throat soothed"
            : immune
              ? " · immune"
              : (stage === "severe" || stage === "flu") && !cold.resting
                ? " (sneezing often)"
                : ""}
      </p>
      <p>
        Energy: {energy}%{cold.masked ? " · Mask on" : ""}
        {sick && tempF > 98.8 ? ` · ${tempF.toFixed(1)}°F` : ""}
        {patchOn ? " (cooling)" : ""}
      </p>
      {/* Action buttons. Each is shown only when it can apply and disabled when it cannot be used now. */}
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
        {sick && (
          <button
            type="button"
            disabled={cold.coughDrops < 1 || dropOn}
            onClick={() => coldDesk.onCoughDrop?.()}
          >
            {dropOn ? "Throat soothed" : `Cough drop (${cold.coughDrops})`}
          </button>
        )}
        {(sick || hospital) && (
          <button
            type="button"
            disabled={
              coins < COUGH_DROP_COST || cold.coughDrops >= COUGH_DROP_MAX
            }
            onClick={() => coldDesk.onBuyCoughDrops?.()}
          >
            Buy drops ({COUGH_DROP_COST} coins)
          </button>
        )}
        {sick && (
          <button
            type="button"
            disabled={cold.feverPatches < 1 || patchOn}
            onClick={() => coldDesk.onFeverPatch?.()}
          >
            {patchOn ? "Patch on" : `Fever patch (${cold.feverPatches})`}
          </button>
        )}
        {(sick || hospital) && (
          <button
            type="button"
            disabled={
              coins < FEVER_PATCH_COST || cold.feverPatches >= FEVER_PATCH_MAX
            }
            onClick={() => coldDesk.onBuyFeverPatches?.()}
          >
            Buy patches ({FEVER_PATCH_COST} coins)
          </button>
        )}
        {hospital && (
          <button
            type="button"
            disabled={coins < FLU_TEST_COST}
            onClick={() => coldDesk.onFluTest?.()}
          >
            Flu test ({FLU_TEST_COST} coins)
          </button>
        )}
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
            // While resting: locked if the sickness forces the player down.
            // Otherwise: needs a bed or couch nearby, or a hospital.
            disabled={
              cold.resting ? forced : !coldDesk.onBedOrCouch && !hospital
            }
            onClick={onToggleRest}
          >
            {cold.resting
              ? forced
                ? "Recovering..."
                : "Get up"
              : coldDesk.onBedOrCouch || hospital
                ? apartment
                  ? "Rest in bed"
                  : "Rest"
                : "Need bed/couch"}
          </button>
        )}
      </div>
    </Panel>
  );
}
