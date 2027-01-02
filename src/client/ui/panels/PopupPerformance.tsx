// Accessible four-cue dance response inside the ordinary city-event card.
// Other opted-in players see the same cue and each other's ordinary dance
// motion; completion is personal and never creates an invented group score.
import { useEffect, useState } from "react";
import type { CityEvent } from "../../../game/city/events/cityEvents.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import {
  PERFORMANCE_CUES,
  PERFORMANCE_HITS,
  performanceCue,
  performanceInRange,
  performanceKind,
  respondToCue,
  startPerformance,
  type PerformanceMove,
  type PerformanceRun,
} from "../../../game/city/events/popupPerformance.ts";
import { playCheer, playClick } from "../../../audio/worldSounds.ts";
import { popupClocks } from "../../city/events/eventClocks.ts";
import { playerSpot } from "../../world/playerSpot.ts";

const position = (): [number, number] => [playerSpot.x, playerSpot.z];

const LABELS: Record<PerformanceMove, string> = {
  groove: "Groove",
  "hip-sway": "Sway",
  "two-step": "Two-step",
};

export function PopupPerformance({
  event,
  joined,
  onJoin,
  onMove,
}: {
  event: CityEvent;
  joined: boolean;
  onJoin: (event: CityEvent) => void | Promise<void>;
  onMove?: ((move: PerformanceMove | null) => void) | undefined;
}) {
  const [run, setRun] = useState<PerformanceRun | null>(null);
  const [now, setNow] = useState(wallSeconds);
  const [note, setNote] = useState("");
  const [claiming, setClaiming] = useState(false);
  const kind = event.kind;
  const active = run !== null && run.hits < PERFORMANCE_HITS;
  const done = run !== null && run.hits >= PERFORMANCE_HITS;
  // Start/stop dance motion only while this opt-in card is active. Leaving
  // the site, closing the card, changing occurrences or leaving the city
  // unmounts or clears it, including on reconnect/navigation.
  useEffect(() => {
    if (!active) return undefined;
    onMove?.("groove");
    return () => onMove?.(null);
  }, [active, onMove]);
  useEffect(() => {
    if (!performanceKind(kind)) return undefined;
    const poll = () => {
      setNow(wallSeconds());
      if (!performanceInRange(event, position(), popupClocks[kind]())) {
        setRun(null);
        setNote("");
      }
    };
    poll();
    const timer = window.setInterval(poll, 250);
    return () => window.clearInterval(timer);
  }, [event, kind]);
  if (!performanceKind(kind)) return null;
  const cue = performanceCue(kind, event.slot, now);
  const near = performanceInRange(event, position(), popupClocks[kind]());
  const ready = startPerformance(event, position(), popupClocks[kind]());
  const respond = (move: PerformanceMove) => {
    if (!run || !performanceInRange(event, position(), popupClocks[kind]()))
      return;
    const next = respondToCue(run, move, wallSeconds());
    if (next === run) {
      setNote("Wait for the next cue, then choose the matching move.");
      return;
    }
    setRun(next);
    setNote("");
    onMove?.(move);
    if (next.hits === PERFORMANCE_HITS) playCheer(0.5);
    else playClick();
  };
  const claim = async () => {
    if (
      claiming ||
      joined ||
      !done ||
      !performanceInRange(event, position(), popupClocks[kind]())
    )
      return;
    setClaiming(true);
    try {
      await onJoin(event);
    } catch {
      setNote(
        "Could not collect attendance. Try again while the show is live.",
      );
    } finally {
      setClaiming(false);
    }
  };
  return (
    <div className="popup-performance">
      {!run && (
        <>
          <span>
            {near
              ? "Follow four moves with anyone here, or play solo."
              : "Walk within 8 m of the host to join the show."}
          </span>
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              const fresh = startPerformance(
                event,
                position(),
                popupClocks[kind](),
              );
              if (fresh) {
                setRun(fresh);
                setNote("");
              }
            }}
          >
            {near && !ready ? "Show ending" : "Join the routine"}
          </button>
        </>
      )}
      {active && run && (
        <>
          <span>
            Follow the host · {run.hits} / {PERFORMANCE_HITS}
          </span>
          <strong>Now: {LABELS[cue.move]}</strong>
          <div className="popup-performance-choices">
            {PERFORMANCE_CUES.map((move) => (
              <button
                type="button"
                key={move}
                disabled={run.lastBeat === cue.beat}
                onClick={() => respond(move)}
              >
                {LABELS[move]}
              </button>
            ))}
          </div>
          <span>
            {run.lastBeat === cue.beat ? "Nice! Next cue in a moment." : note}
          </span>
          <button
            type="button"
            onClick={() => {
              setRun(null);
              setNote("");
            }}
          >
            Leave routine
          </button>
        </>
      )}
      {done && (
        <>
          <strong>Encore! Four moves complete.</strong>
          {note && <span>{note}</span>}
          {joined ? (
            <span>Attendance earned for this visit.</span>
          ) : (
            <button
              type="button"
              disabled={!near || claiming}
              onClick={() => {
                void claim();
              }}
            >
              Collect attendance
            </button>
          )}
          <button
            type="button"
            disabled={!ready || claiming}
            onClick={() => {
              setRun(null);
              setNote("");
            }}
          >
            Play again
          </button>
        </>
      )}
    </div>
  );
}
