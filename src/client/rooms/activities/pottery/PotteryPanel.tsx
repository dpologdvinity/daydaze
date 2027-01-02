// The Clay Day pottery panel: pick a target shape, shape the clay by dragging
// the pot's profile (pointer or touch) or with equivalent labeled keyboard
// sliders, choose a glaze, fire it and keep the piece. It renders the
// module-level wheel session in `./session.ts`; scoring and clay rules are in
// `src/game/minigames/pottery.ts`; the 3D pot is `./PotMesh.tsx`.
import { Panel } from "../../../ui/kit/index.ts";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  GLAZES,
  SHELF_CAP,
  TARGETS,
  scorePot,
  shapeClay,
  type FiredPot,
  type PotTarget,
} from "../../../../game/minigames/pottery.ts";
import { loadDialogue, pickLine } from "../../../../game/dialogue/pick.ts";
import {
  finishFiring,
  pottery,
  replaceShelfPot,
  skipPendingPot,
  startPot,
} from "./session.ts";
import "./pottery.css";

const FULL_SHELF_FALLBACK =
  "Your apartment shelf is full. Take a piece to Gallery 44 to make room, or pick a slot to replace.";

/** Human-readable pot summary for shelf-full replacement labels. */
function potLabel(pot: FiredPot): string {
  const glaze = GLAZES.find((g) => g.color === pot.glaze)?.name ?? "Glazed";
  return `${glaze} ${pot.target}, ${pot.score}/100`;
}

/** The pottery panel; the content depends on the session phase
 * (idle/done, throw, glaze, firing, full). */
export function PotteryPanel() {
  const state = pottery.use();
  const [target, setTarget] = useState<PotTarget>("bowl");
  const [fullNudge, setFullNudge] = useState(FULL_SHELF_FALLBACK);
  // The band (0 base to 7 rim) the sliders and guide line act on.
  const [band, setBand] = useState(4);
  // The pointer id currently shaping the clay, so one finger/mouse drives it.
  const pointer = useRef<number | null>(null);
  const result = scorePot(state.clay, state.target);
  useEffect(() => {
    if (state.phase !== "full") return;
    let active = true;
    void loadDialogue().then(() => {
      if (!active) return;
      const picked = pickLine({
        role: "potter",
        situation: "action-shelf-full",
        context: { venue: "pottery" },
        rng: Math.random,
      });
      if (picked) setFullNudge(picked.text);
    });
    return () => {
      active = false;
    };
  }, [state.phase]);
  useEffect(() => {
    if (state.phase !== "firing") return;
    // the kiln takes 2.5 s; leaving the panel cancels, and the pot is kept
    // only when `finishFiring` runs
    const timer = window.setTimeout(finishFiring, 2500);
    return () => window.clearTimeout(timer);
  }, [state.phase]);
  // Maps a pointer position over the 240 x 170 profile drawing to a clay edit:
  // y picks the band (18 units apart, base at y 150), x picks the side of the
  // center line (x 120) and the radius (100 units per 1.0, clamped by
  // `shapeClay`).
  const drag = (event: PointerEvent<SVGSVGElement>) => {
    if (state.phase !== "throw" || result.collapsed) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 240;
    const y = ((event.clientY - rect.top) / rect.height) * 170;
    const index = Math.max(0, Math.min(7, Math.round((150 - y) / 18)));
    setBand(index);
    pottery.set({
      clay: shapeClay(
        pottery.get().clay,
        x < 120 ? "left" : "right",
        index,
        Math.abs(x - 120) / 100,
      ),
    });
  };
  if (state.phase === "idle" || state.phase === "done")
    return (
      <Panel
        title="Clay Day pottery"
        className="game-panel"
        aria-label="Clay Day pottery"
      >
        <p className="game-call" role="status">
          {state.phase === "done"
            ? `Fired! ${state.saved?.score ?? 0}/100. Your latest piece is on your apartment shelf.`
            : "Make something with your hands. Your latest fired piece goes home with you."}
        </p>
        <p className="pottery-shelf-count">
          Shelf: {state.pots.length}/{SHELF_CAP}
        </p>
        <div className="game-row" role="group" aria-label="Target shape">
          {(["bowl", "vase", "mug"] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={target === t}
              onClick={() => setTarget(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="game-main"
          onClick={() => startPot(target)}
        >
          Throw a pot
        </button>
      </Panel>
    );
  if (state.phase === "full" && state.pendingPot) {
    const incoming = potLabel(state.pendingPot);
    return (
      <Panel
        title="Clay Day pottery"
        className="game-panel pottery-panel"
        aria-label="Clay Day pottery"
      >
        <p className="pottery-shelf-count">
          Shelf: {state.pots.length}/{SHELF_CAP}
        </p>
        <p className="game-call" role="status">
          {fullNudge}
        </p>
        <p>New piece: {incoming}</p>
        <div
          className="pottery-replace-list"
          role="group"
          aria-label="Shelf pots"
        >
          {state.pots.map((pot, index) => {
            const label = potLabel(pot);
            return (
              <button
                key={`${index}-${pot.target}-${pot.glaze}-${pot.score}`}
                type="button"
                onClick={() => replaceShelfPot(index)}
              >
                Replace slot {index + 1} ({label})
              </button>
            );
          })}
        </div>
        <button type="button" onClick={skipPendingPot}>
          Don&apos;t keep this pot
        </button>
      </Panel>
    );
  }
  const guide = TARGETS[state.target];
  return (
    <Panel
      title="Clay Day pottery"
      className="game-panel pottery-panel"
      aria-label="Clay Day pottery"
    >
      <p className="game-call">
        Target: {state.target} · {result.score}/100 · symmetry {result.symmetry}
        % · wall {(result.thickness * 100).toFixed(1)}
      </p>
      {state.phase === "throw" && (
        <>
          <p id="pottery-help">
            Drag either edge to shape the spinning clay. Or select a band and
            use the arrow keys on the sliders. Dashed line: target.
          </p>
          <svg
            className="pottery-profile"
            viewBox="0 0 240 170"
            aria-label="Drag to shape your pot"
            aria-describedby="pottery-help"
            onPointerDown={(e) => {
              if (pointer.current !== null) return;
              pointer.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag(e);
            }}
            onPointerMove={(e) => {
              if (pointer.current === e.pointerId) drag(e);
            }}
            onPointerUp={(e) => {
              if (pointer.current === e.pointerId) pointer.current = null;
            }}
            onPointerCancel={() => {
              pointer.current = null;
            }}
            onLostPointerCapture={() => {
              pointer.current = null;
            }}
          >
            {/* the wheel axis */}
            <line x1="120" x2="120" y1="10" y2="156" stroke="#c9a88a" />
            {/* the clay outline: left edge base to rim, then right edge rim to
                base, mirrored about the axis */}
            <polygon
              points={state.clay.left
                .map((r, i) => `${120 - r * 100},${150 - i * 18}`)
                .concat(
                  [...state.clay.right]
                    .reverse()
                    .map((r, i) => `${120 + r * 100},${150 - (7 - i) * 18}`),
                )
                .join(" ")}
              fill="#cf8d68"
              stroke="#8b573f"
              strokeWidth="2"
            />
            {/* the dashed target profile on both sides */}
            {[-1, 1].map((side) => (
              <polyline
                key={side}
                points={guide.radii
                  .map((r, i) => `${120 + side * r * 100},${150 - i * 18}`)
                  .join(" ")}
                fill="none"
                stroke="#47736c"
                strokeDasharray="4 3"
                strokeWidth="2"
              />
            ))}
            {/* the selected band */}
            <line
              x1="20"
              x2="220"
              y1={150 - band * 18}
              y2={150 - band * 18}
              stroke="#fff1d8"
            />
          </svg>
          <label>
            Band (1 base–8 rim)
            <input
              type="range"
              min="0"
              max="7"
              step="1"
              value={band}
              aria-valuetext={`band ${band + 1} of 8`}
              onChange={(e) => setBand(e.currentTarget.valueAsNumber)}
            />
          </label>
          {(["left", "right"] as const).map((side) => (
            <label key={side}>
              {side === "left" ? "Left radius" : "Right radius"}
              <input
                disabled={result.collapsed}
                type="range"
                min="0.15"
                max="0.95"
                step="0.01"
                value={state.clay[side][band]}
                onChange={(e) =>
                  pottery.set({
                    clay: shapeClay(
                      state.clay,
                      side,
                      band,
                      e.currentTarget.valueAsNumber,
                    ),
                  })
                }
              />
            </label>
          ))}
          <label>
            Pot height
            <input
              disabled={result.collapsed}
              type="range"
              min="0.4"
              max="1.5"
              step="0.01"
              value={state.clay.height}
              onChange={(e) =>
                pottery.set({
                  clay: {
                    ...state.clay,
                    height: e.currentTarget.valueAsNumber,
                  },
                })
              }
            />
          </label>
          {/* walls under 3.5 (thickness x 100) collapse the pot (scorePot) */}
          <p role="status">
            {result.collapsed
              ? "The wall got too thin and collapsed. Start with fresh clay."
              : `Target band radius ${guide.radii[band].toFixed(2)} · target height ${guide.height.toFixed(2)} · yours ${state.clay.height.toFixed(2)}. Keep the wall score above 3.5.`}
          </p>
          {result.collapsed ? (
            <button type="button" onClick={() => startPot(state.target)}>
              Fresh clay
            </button>
          ) : (
            <button
              type="button"
              className="game-main"
              onClick={() => pottery.set({ phase: "glaze" })}
            >
              Ready to glaze
            </button>
          )}
        </>
      )}
      {state.phase === "glaze" && (
        <>
          <p>Choose a glaze at the table, then let the kiln work its magic.</p>
          <div className="game-row" role="group" aria-label="Glaze colors">
            {GLAZES.map((g) => (
              <button
                key={g.color}
                type="button"
                aria-pressed={state.glaze === g.color}
                onClick={() => pottery.set({ glaze: g.color })}
              >
                <span
                  className="pottery-chip"
                  style={{ background: g.color }}
                />
                {g.name}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => pottery.set({ phase: "throw" })}>
            Back to shaping
          </button>
          <button
            type="button"
            className="game-main"
            onClick={() => pottery.set({ phase: "firing" })}
          >
            Fire in the kiln
          </button>
        </>
      )}
      {state.phase === "firing" && (
        <p role="status">
          Firing in the kiln… Let it cool before taking it home.
        </p>
      )}
      <button type="button" onClick={() => pottery.set({ phase: "idle" })}>
        Leave the wheel
      </button>
    </Panel>
  );
}
