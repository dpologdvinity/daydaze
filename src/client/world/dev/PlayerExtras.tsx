// Extra Player tab controls: direct coin set input, safely guarded window
// test triggers (step out, knock walker, trip-fall), two-click save tools
// (reset onboarding / wipe localStorage save), and live cold energy slider.
// Development only.
import { useEffect, useState } from "react";
import { SAVE_KEY } from "../../../game/save.ts";
import { coldDesk } from "../cold.ts";
import { react } from "../reaction.ts";
import { Section, SliderRow } from "./widgets.tsx";

/**
 * Calls a `?debug=1` test hook on `window` by name (for example
 * `daydazeStepOut`); false when the hook is not installed.
 */
function callWindowFn(name: string, ...args: readonly unknown[]): boolean {
  const fn: unknown = Reflect.get(window, name);
  if (typeof fn !== "function") return false;
  Reflect.apply(fn, window, args);
  return true;
}

/** Direct coin setter, test triggers, two-click save tools, and energy slider. */
export function PlayerExtras({
  coins,
  onCoins,
}: {
  /** The player's current coins. */
  coins: number;
  /** Adds `delta` (may be negative) to the saved coins. */
  onCoins: (delta: number) => void;
}) {
  const [coinTarget, setCoinTarget] = useState(String(coins));
  const [energy, setEnergy] = useState(() => Math.round(coldDesk.cold.energy));
  const [status, setStatus] = useState("");
  // two-click confirmations; they lapse after 3.5 s (the effect below)
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);

  // the slider follows the live cold energy, sampled twice a second
  useEffect(() => {
    const id = window.setInterval(
      () => setEnergy(Math.round(coldDesk.cold.energy)),
      500,
    );
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!confirmReset && !confirmWipe) return;
    const t = window.setTimeout(() => {
      setConfirmReset(false);
      setConfirmWipe(false);
    }, 3500);
    return () => window.clearTimeout(t);
  }, [confirmReset, confirmWipe]);

  // sets coins to the typed whole amount by adding the difference
  const applyCoins = () => {
    if (!coinTarget.trim()) {
      setStatus("Enter a non-negative coin amount.");
      return;
    }
    const parsed = Number(coinTarget);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setStatus("Enter a non-negative coin amount.");
      return;
    }
    const target = Math.floor(parsed);
    onCoins(target - coins);
    setStatus(`Set coins to ${target.toLocaleString()}.`);
  };

  // second click: marks the saved game as not onboarded and reloads
  const resetOnboarding = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setConfirmWipe(false);
      return;
    }
    setConfirmReset(false);
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        setStatus("No save found in localStorage.");
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        setStatus("Save JSON could not be updated.");
        return;
      }
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ ...parsed, onboarded: false }),
      );
      setStatus("Onboarding reset; reloading…");
      window.location.reload();
    } catch {
      setStatus("Failed to update onboarding state.");
    }
  };

  // second click: deletes the saved game from localStorage and reloads
  const wipeSave = () => {
    if (!confirmWipe) {
      setConfirmWipe(true);
      setConfirmReset(false);
      return;
    }
    setConfirmWipe(false);
    try {
      localStorage.removeItem(SAVE_KEY);
      setStatus("Save wiped; reloading…");
      window.location.reload();
    } catch {
      setStatus("Failed to wipe localStorage save.");
    }
  };

  return (
    <Section title="Extras & tools">
      <div className="dp-row" style={{ flexWrap: "nowrap" }}>
        <input
          type="number"
          className="dp-input dp-mono"
          aria-label="Set coins"
          min={0}
          step={100}
          value={coinTarget}
          onChange={(e) => setCoinTarget(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") applyCoins();
          }}
        />
        <button
          type="button"
          className="dp-btn dp-btn-accent"
          onClick={applyCoins}
        >
          Set coins
        </button>
      </div>

      <SliderRow
        label="Energy"
        min={0}
        max={100}
        step={1}
        value={energy}
        display={`${energy}%`}
        onChange={(v) => {
          setEnergy(v);
          coldDesk.onDebugSetEnergy?.(v);
        }}
      />

      <div className="dp-grid-3">
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => {
            const ok = callWindowFn("daydazeStepOut", 5);
            setStatus(ok ? "Triggered step-out." : "stepOut unavailable.");
          }}
        >
          Step out (5m)
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => {
            const ok = callWindowFn("daydazeKnockWalker", 9);
            setStatus(
              ok ? "Triggered knock walker." : "knockWalker unavailable.",
            );
          }}
        >
          Knock walker
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => {
            if (!callWindowFn("daydazeReact", "trip-fall")) {
              react("trip-fall");
            }
            setStatus("Triggered trip-fall.");
          }}
        >
          Trip-fall
        </button>
      </div>

      <div className="dp-row">
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          data-active={confirmReset}
          onClick={resetOnboarding}
        >
          {confirmReset ? "Confirm reset onboarding?" : "Reset onboarding"}
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          data-active={confirmWipe}
          style={
            confirmWipe
              ? {
                  color: "var(--dp-bad)",
                  borderColor: "rgba(251, 113, 133, 0.55)",
                  background: "rgba(251, 113, 133, 0.14)",
                }
              : undefined
          }
          onClick={wipeSave}
        >
          {confirmWipe ? "Confirm wipe save?" : "Wipe save"}
        </button>
      </div>

      {status && (
        <div className="dp-mono dp-muted" style={{ fontSize: 10 }}>
          {status}
        </div>
      )}
    </Section>
  );
}
