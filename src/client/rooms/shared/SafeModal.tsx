// Rhythm safe-cracking modal overlay (#253). Animates 3 concentric SVG
// tumbler rings directly via a ref (zero React re-renders per frame) and reuses
// the Bassline timing engine through src/game/heist/safecrack.ts.
import { useCallback, useEffect, useRef, useState, type JSX } from "react";
import { playHeistSound } from "../../../audio/heistSounds.ts";
import {
  MAX_CONSECUTIVE_MISSES,
  TUMBLER_COUNT,
  createSafeCrack,
  pressTumbler,
  safeReward,
  tumblerAngle,
  type SafeCrackState,
} from "../../../game/heist/safecrack.ts";
import { HEIST_VENUES, type HeistRoomId } from "../../../game/heist/venues.ts";
import { JUDGMENT_LABEL } from "../../../minigames/bassline/engine.ts";
import { Panel } from "../../ui/kit/index.ts";
import {
  closeSafeModal,
  completeSafeCrack,
  triggerHeistGrapple,
} from "./heistDesk.ts";

const RING_RADII = [78, 56, 36] as const;

/**
 * Interactive 3-tumbler safe lock UI. Space/Enter (or the button) hits the
 * active tumbler on beat; 3 clean hits crack the safe, 2 straight misses trip
 * the silent alarm and trigger bouncer grapple.
 */
export function SafeModal({ room }: { room: HeistRoomId }): JSX.Element {
  const venue = HEIST_VENUES[room];
  const [crack, setCrack] = useState<SafeCrackState>(() =>
    createSafeCrack(performance.now(), venue.tumblerPeriodMs),
  );
  const stateRef = useRef(crack);
  stateRef.current = crack;

  const ringRefs = useRef<(SVGGElement | null)[]>([]);
  const lastBeatIndex = useRef(0);

  // Smooth RAF rotation driving the active tumbler dial without React state churn.
  useEffect(() => {
    if (typeof requestAnimationFrame !== "function") return;
    let frame = 0;
    const step = (now: number) => {
      const current = stateRef.current;
      if (current.status !== "cracking") return;
      const elapsed = Math.max(0, now - current.startedAtMs);
      const deg = (tumblerAngle(elapsed, current.periodMs) * 180) / Math.PI;
      const activeEl = ringRefs.current[current.tumbler];
      if (activeEl) {
        activeEl.setAttribute("transform", `rotate(${deg.toFixed(1)} 100 100)`);
      }
      const beatIndex = Math.floor(elapsed / current.periodMs);
      if (beatIndex > lastBeatIndex.current) {
        lastBeatIndex.current = beatIndex;
        playHeistSound("tumbler-tick");
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  const hit = useCallback(() => {
    const current = stateRef.current;
    if (current.status !== "cracking") return;
    const result = pressTumbler(current, performance.now());
    stateRef.current = result.state;
    setCrack(result.state);
    if (result.judgment === "miss") {
      playHeistSound("tumbler-miss");
    } else {
      playHeistSound("tumbler-hit");
    }

    if (result.state.status === "cracked") {
      const coins = safeReward(venue.payoutCoins, result.state.judgments);
      completeSafeCrack(room, coins, venue.payoutXp);
    } else if (result.state.status === "alarm") {
      triggerHeistGrapple(room, "alarm");
    }
  }, [room, venue.payoutCoins, venue.payoutXp]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        hit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeSafeModal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hit]);

  return (
    <Panel
      title={venue.safeLabel}
      className="home-panel heist-safe-modal"
      role="dialog"
      aria-label={venue.safeLabel}
    >
      <p>
        Hit Space or the button when the glowing notch lines up at the top.{" "}
        {TUMBLER_COUNT} clean hits crack it; {MAX_CONSECUTIVE_MISSES} straight
        misses trip the silent alarm.
      </p>

      <div
        className="heist-dial-wrap"
        style={{ textAlign: "center", margin: "8px 0" }}
      >
        <svg width="200" height="200" viewBox="0 0 200 200" aria-hidden="true">
          {/* Fixed 12-o'clock click marker */}
          <polygon points="100,4 94,18 106,18" fill="#3fe0d0" />
          {RING_RADII.map((r, i) => {
            const locked = i < crack.tumbler;
            const active = i === crack.tumbler && crack.status === "cracking";
            const stroke = locked ? "#4dff88" : active ? "#ffb020" : "#4a5268";
            return (
              <g
                key={r}
                ref={(el) => {
                  ringRefs.current[i] = el;
                }}
              >
                <circle
                  cx="100"
                  cy="100"
                  r={r}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={active ? 10 : 7}
                  opacity={locked || active ? 1 : 0.45}
                />
                {/* Alignment notch at 12 o'clock */}
                <circle
                  cx="100"
                  cy={100 - r}
                  r={active ? 6 : 4}
                  fill={locked ? "#4dff88" : active ? "#fff2c2" : "#6c7690"}
                />
              </g>
            );
          })}
          <text
            x="100"
            y="105"
            textAnchor="middle"
            fill="#f4f6fb"
            fontSize="16"
            fontWeight="700"
          >
            {crack.tumbler}/{TUMBLER_COUNT}
          </text>
        </svg>
      </div>

      <p role="status">
        Tumblers: {crack.tumbler} / {TUMBLER_COUNT} · Streak misses:{" "}
        {crack.consecutiveMisses} / {MAX_CONSECUTIVE_MISSES}
        {crack.lastJudgment ? ` · ${JUDGMENT_LABEL[crack.lastJudgment]}` : ""}
      </p>

      <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
        <button
          type="button"
          onClick={hit}
          disabled={crack.status !== "cracking"}
        >
          Crack Tumbler
        </button>
        <button type="button" onClick={closeSafeModal}>
          Back away
        </button>
      </div>
    </Panel>
  );
}
