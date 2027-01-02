// Metal Detector panel: lets the player claim the free starter detector, read
// accessible non-audio proximity signals (band, %, compass bearing, distance),
// run the short 3-probe skill-based dig when in reach of an active beach/park
// site, and browse their permanent buried treasure journal.
import { useEffect, useState, type JSX } from "react";
import { dayOf } from "../../../game/economy/challenges.ts";
import {
  activeSitesForDay,
  canContinueDig,
  createDigSession,
  DIG_HITS_REQUIRED,
  DIG_STEPS,
  digSweetSpot,
  probeDig,
  signalFor,
  TREASURE_XP,
  TREASURES,
  type DigSession,
  type TreasureCategory,
} from "../../../game/hobbies/metalDetecting.ts";
import {
  playDetectorPing,
  playDigProbe,
} from "../../../audio/metalDetectorAudio.ts";
import { Button, Panel } from "../../ui/kit/index.ts";
import { metalDetectingDesk } from "./metalDetectingDesk.ts";

const BAND_LABELS = {
  none: "No signal nearby",
  faint: "Faint pulse",
  warm: "Warming up",
  strong: "Strong signal",
  target: "Dig spot reached!",
} as const;

const CATEGORY_LABELS: Record<TreasureCategory, string> = {
  coin: "Coins",
  trinket: "Trinkets",
  jewelry: "Jewelry",
  artifact: "Artifacts",
};

/** Interactive Metal Detector HUD panel. */
export function MetalDetectorPanel(): JSX.Element | null {
  const { state, open, position, condition, muted, claim, recover } =
    metalDetectingDesk.use();
  const [dig, setDig] = useState<DigSession | null>(null);
  const [cursor, setCursor] = useState(0);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const active = activeSitesForDay(dayOf(now), condition);
  const signal =
    position && state.detectorOwned
      ? signalFor(position, active, state, now)
      : signalFor([1e6, 1e6], active, state, now);

  // Cooldown and daily rotation update even while the player stands still.
  useEffect(() => {
    if (!open) return;
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [open]);

  // Closing the dock disclosure, changing venue, leaving the site or losing
  // the active ticket cancels the probe immediately.
  const validDig =
    dig && open && canContinueDig(dig, position, active, state, now);
  useEffect(() => {
    if (dig && !validDig) setDig(null);
  }, [dig, validDig]);

  // Optional procedural ping cadence while panel is open and unmuted.
  useEffect(() => {
    if (!open || !state.detectorOwned || muted || !signal.beepIntervalMs) {
      return;
    }
    const id = window.setInterval(() => {
      playDetectorPing(signal.band);
    }, signal.beepIntervalMs);
    return () => window.clearInterval(id);
  }, [open, state.detectorOwned, muted, signal.band, signal.beepIntervalMs]);

  // Animate the probe cursor cleanly while a skill dig is active.
  useEffect(() => {
    if (!dig || !validDig || dig.status !== "active") return;
    if (typeof window.requestAnimationFrame !== "function") return;
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const cycle = ((t - start) / 1400) % 2;
      setCursor(cycle <= 1 ? cycle : 2 - cycle);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [dig, validDig]);

  if (!open) return null;

  const startDig = () => {
    if (!signal.inReach || !signal.siteId) return;
    setLastResult(null);
    setDig(createDigSession(signal.siteId, Math.floor(Date.now() / 1000)));
  };

  const strikeProbe = () => {
    if (!dig || !validDig || dig.status !== "active" || !recover) return;
    const live = metalDetectingDesk.get().readPosition?.() ?? null;
    if (!canContinueDig(dig, live, active, state, Date.now())) {
      setDig(null);
      setLastResult("Dig interrupted. Return to the site.");
      return;
    }
    const prevHits = dig.hits;
    const next = probeDig(dig, cursor);
    const hit = next.hits > prevHits;
    if (!muted) playDigProbe(hit);
    if (next.status === "succeeded") {
      const found = recover(next);
      setLastResult(
        found
          ? `Recovered ${found.title}!`
          : "Site already cleared or out of reach.",
      );
      setDig(null);
      return;
    }
    if (next.status === "failed") {
      setLastResult("Missed the signal. No cooldown spent — try again!");
      setDig(null);
      return;
    }
    setDig(next);
  };

  const foundSet = new Set(state.journal);
  const sweetSpot =
    dig && validDig && dig.status === "active"
      ? digSweetSpot(dig, dig.step)
      : null;

  return (
    <Panel
      title="Metal detector"
      className="game-panel metal-detector-panel"
      aria-label="Metal detector"
    >
      <div className="md-signal-row">
        <span>
          Journal: {state.journal.length} / {TREASURES.length} · {TREASURE_XP}{" "}
          Hustle XP each
        </span>
        <Button
          variant="secondary"
          aria-label="Close metal detector"
          onClick={() => {
            setDig(null);
            metalDetectingDesk.set({ open: false });
          }}
        >
          Close
        </Button>
      </div>

      {!state.detectorOwned ? (
        <div className="md-signal-box">
          <p>
            Claim the free Beachcomber Detector to sweep Beachside sand and
            Uptown Park lawns for buried treasures.
          </p>
          <Button variant="primary" disabled={!claim} onClick={() => claim?.()}>
            Claim free detector
          </Button>
        </div>
      ) : (
        <div className="md-signal-box" aria-live="polite">
          <div className="md-signal-row">
            <strong>{BAND_LABELS[signal.band]}</strong>
            <span>
              {Math.round(signal.strength * 100)}%
              {signal.bearing ? ` · ${signal.bearing}` : ""}
              {signal.distance !== null ? ` · ${signal.distance}m` : ""}
            </span>
          </div>
          <div
            className="md-meter-track"
            role="progressbar"
            aria-label="Detector signal strength"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(signal.strength * 100)}
          >
            <div
              className="md-meter-fill"
              style={{ width: `${Math.round(signal.strength * 100)}%` }}
            />
          </div>
          <p>
            Audio cue: {muted ? "Off (visual mode)" : "On"} · {condition}{" "}
            conditions · Active sites rotate daily across Beachside and Uptown
            Park.
          </p>

          {dig && sweetSpot ? (
            <>
              <div className="md-signal-row">
                <span>
                  Probe {dig.step + 1} / {DIG_STEPS}
                </span>
                <span>
                  Hits {dig.hits} / {DIG_HITS_REQUIRED}
                </span>
              </div>
              <div className="md-dig-track" aria-label="Dig probe timing meter">
                <div
                  className="md-dig-sweet"
                  style={{
                    left: `${sweetSpot.min * 100}%`,
                    width: `${(sweetSpot.max - sweetSpot.min) * 100}%`,
                  }}
                />
                <div
                  className="md-dig-cursor"
                  style={{ left: `${cursor * 100}%` }}
                />
              </div>
              <Button variant="primary" onClick={strikeProbe}>
                Probe now
              </Button>
            </>
          ) : (
            signal.inReach && (
              <Button variant="primary" onClick={startDig}>
                Dig here
              </Button>
            )
          )}
          {lastResult && <p role="status">{lastResult}</p>}
        </div>
      )}

      <h3>Buried treasure journal</h3>
      <ul className="md-journal-list" aria-label="Buried treasure journal">
        {TREASURES.map((item) => {
          const found = foundSet.has(item.id);
          return (
            <li
              key={item.id}
              className={`md-journal-item${found ? " md-found" : ""}`}
            >
              <span>
                {found
                  ? item.title
                  : `Undiscovered ${CATEGORY_LABELS[item.category].slice(0, -1).toLowerCase()}`}
              </span>
              <span>
                {CATEGORY_LABELS[item.category]} ·{" "}
                {found ? "Found" : item.terrain}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
