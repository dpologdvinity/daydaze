// Recovery status and hospital treatment.
import { Panel } from "../kit/index.ts";
import { useEffect, useState } from "react";
import {
  isInjured,
  TREATMENT_COST,
  TREATMENT_MS,
  type Injury,
} from "../../../game/social/injury.ts";

// Shown while injured or inside a hospital. `now` ticks once a second to
// drive the countdown; treatment (cost TREATMENT_COST) is offered only while
// more than TREATMENT_MS of recovery remains. The panel can be collapsed to a
// chip but stays mounted so the timer keeps running.
export function InjuryHud({
  injury,
  hospital,
  coins,
  onTreat,
}: {
  injury: Injury;
  hospital: boolean;
  coins: number;
  onTreat: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = Math.max(0, (injury.endsAt ?? 0) - now);
  if (!hospital && !isInjured(injury, now)) return null;
  if (hidden) {
    return (
      <button
        type="button"
        className="hud-restore-chip injury-hud-chip"
        aria-label="Show recovery"
        onClick={() => setHidden(false)}
      >
        Recovery
      </button>
    );
  }
  return (
    <Panel
      title="Recovery"
      className="home-panel injury-hud"
      aria-label="Recovery"
      onClose={() => setHidden(true)}
      closeLabel="Hide recovery"
    >
      <p role="timer" aria-live="off">
        {left > 0
          ? `Recovering: ${Math.ceil(left / 1000)} seconds remaining. Movement is slower.`
          : "You are feeling well."}
      </p>
      {hospital && left > TREATMENT_MS && (
        <button
          type="button"
          disabled={coins < TREATMENT_COST}
          onClick={() => {
            onTreat();
            setNow(Date.now());
          }}
        >
          Treatment ({TREATMENT_COST} coins)
        </button>
      )}
      {hospital && left > TREATMENT_MS && coins < TREATMENT_COST && (
        <p>Recovery continues over time without treatment.</p>
      )}
    </Panel>
  );
}
