// Upgraded dev panel Network traffic section: payload search filter, pause
// stream toggle (freezing the displayed snapshot while counting new frames),
// clear log, and copy of the frames currently shown (filter applied) as JSON.
// Development only.
import { useState, useSyncExternalStore } from "react";
import {
  clearNetLog,
  netCounts,
  netFrames,
  netLogVersion,
  subscribeNetLog,
  type NetFrame,
} from "../../net/devNetLog.ts";
import { CopyButton, Section } from "./widgets.tsx";

/** Frame types of the movement stream (about 12 Hz out, constant in); hidden unless requested. */
const NOISY = new Set(["update", "delta"]);

/** Online frames (`?online=1`): counts, filter, pause, clear and copy. */
export function NetLog() {
  const liveVersion = useSyncExternalStore(subscribeNetLog, netLogVersion);
  const [showNoisy, setShowNoisy] = useState(false);
  const [query, setQuery] = useState("");
  const [pausedSnap, setPausedSnap] = useState<{
    frames: readonly NetFrame[];
    version: number;
  } | null>(null);

  // per-type totals, and the frames to show: a frozen snapshot while paused
  const counts = [...netCounts()];
  const liveAll = netFrames();
  const paused = pausedSnap !== null;
  const activeFrames = pausedSnap ? pausedSnap.frames : liveAll;
  const heldCount = pausedSnap
    ? Math.max(0, liveVersion - pausedSnap.version)
    : 0;

  const trimmed = query.trim().toLowerCase();
  const filtered = activeFrames.filter((f) => {
    if (!showNoisy && NOISY.has(f.type)) return false;
    if (!trimmed) return true;
    return (
      f.type.toLowerCase().includes(trimmed) ||
      f.text.toLowerCase().includes(trimmed)
    );
  });
  // the newest 32 matching frames, newest first
  const recent = filtered.slice(-32).reverse();

  return (
    <Section
      title="Network traffic"
      count={activeFrames.length}
      right={
        <div className="dp-row" style={{ gap: 4 }}>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={paused}
            onClick={() => {
              setPausedSnap(
                paused ? null : { frames: [...liveAll], version: liveVersion },
              );
            }}
          >
            {paused ? `Resume (+${heldCount})` : "Pause"}
          </button>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              clearNetLog();
              setPausedSnap(null);
            }}
          >
            Clear
          </button>
          <CopyButton
            label="Copy full"
            getText={() => JSON.stringify(filtered, null, 2)}
          />
        </div>
      }
    >
      {counts.length === 0 && activeFrames.length === 0 ? (
        <div className="dp-muted">
          No online frames yet. Load with <code>?online=1</code> to capture.
        </div>
      ) : (
        <>
          <input
            type="search"
            className="dp-input"
            aria-label="Filter network frames"
            placeholder="Filter payload or type…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="dp-row" style={{ gap: 4 }}>
            {counts.map(([k, n]) => (
              <span
                key={k}
                className="dp-mono"
                style={{
                  padding: "2px 6px",
                  borderRadius: 5,
                  background: "var(--dp-surface)",
                  border: "1px solid var(--dp-border-soft)",
                  fontSize: 10.5,
                }}
              >
                {k} <span className="dp-muted">{n}</span>
              </span>
            ))}
          </div>
          <label className="dp-chip" data-checked={showNoisy}>
            <input
              type="checkbox"
              checked={showNoisy}
              onChange={(e) => setShowNoisy(e.target.checked)}
            />
            <span>Include update / delta stream</span>
          </label>
          <div className="dp-net-list">
            {recent.length === 0 ? (
              <div className="dp-muted">No frames match filter.</div>
            ) : (
              recent.map((f, i) => (
                <div
                  key={`${f.at}-${f.dir}-${i}-${f.type}`}
                  className="dp-net-row"
                  title={f.text}
                >
                  <span
                    style={{
                      color:
                        f.dir === "in" ? "var(--dp-accent)" : "var(--dp-warn)",
                      marginRight: 4,
                    }}
                  >
                    {f.dir === "in" ? "←" : "→"}
                  </span>
                  {f.text}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </Section>
  );
}
