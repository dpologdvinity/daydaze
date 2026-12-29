// The gallery easel overlay: a small paint canvas (mouse or touch) whose
// picture can be hung on the open wall. The painting itself is stored by
// ./painting.ts; the paints, brushes and canvas size come from
// src/game/minigames/painting.ts.
import { Panel } from "../../../ui/kit/index.ts";
import {
  useEffect,
  useRef,
  useState,
  type JSX,
  type PointerEvent,
} from "react";
import {
  BRUSHES,
  CANVAS_SIZE,
  PAINTS,
} from "../../../../game/minigames/painting.ts";
import { hangResult, painting } from "./painting.ts";

/** The easel: paint with the mouse or a finger, then hang it on the open
 * wall. */
export function PaintPanel(): JSX.Element {
  const { easel, url } = painting.use();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paint, setPaint] = useState<string>(PAINTS[2]);
  const [brush, setBrush] = useState<number>(BRUSHES[1].size);
  const [note, setNote] = useState("");
  // the previous pointer point of the stroke in progress (canvas pixels), or null between strokes
  const last = useRef<{ x: number; y: number } | null>(null);

  // a fresh canvas, or the painting already on the wall to keep working on
  // the hung piece as of now: only opening the easel loads it, so the wall
  // copy changing never wipes a painting in progress
  const hung = useRef(url);
  useEffect(() => {
    hung.current = url;
  }, [url]);
  useEffect(() => {
    if (!easel) return;
    setNote("");
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = PAINTS[1];
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    if (hung.current) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
      img.src = hung.current;
    }
  }, [easel]);

  if (!easel)
    return (
      <Panel title="Easel" className="game-panel" aria-label="Easel">
        <p className="game-call">
          Paint something for the open wall. It stays up till you paint over it.
        </p>
        <button
          type="button"
          className="game-main"
          onClick={() => painting.set({ easel: true })}
        >
          Paint at the easel
        </button>
      </Panel>
    );

  // pointer position in canvas pixels (the canvas may be scaled by CSS)
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * CANVAS_SIZE,
      y: ((e.clientY - r.top) / r.height) * CANVAS_SIZE,
    };
  };
  // draws a round-capped segment from the last point (a dot for the first)
  const stroke = (to: { x: number; y: number }) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const from = last.current ?? to;
    ctx.strokeStyle = paint;
    ctx.lineWidth = brush;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x + 0.01, to.y); // a hair of length so a click draws a dot
    ctx.stroke();
    last.current = to;
  };
  const clear = () => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = PAINTS[1];
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  };
  // hangs the canvas on the open wall; the note says if it could not be stored
  const keep = () => {
    const data = canvas.current?.toDataURL("image/png");
    const outcome = data ? hangResult(data) : "invalid";
    setNote(
      outcome === "ok"
        ? "Hung on the open wall."
        : outcome === "storage"
          ? "It wouldn't save: the browser's storage is full."
          : "It wouldn't save: the painting could not be read.",
    );
  };
  return (
    <Panel title="Easel" className="game-panel easel" aria-label="Easel">
      <canvas
        ref={canvas}
        className="easel-canvas"
        width={CANVAS_SIZE}
        height={CANVAS_SIZE}
        aria-label="Your canvas"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = null;
          stroke(at(e));
        }}
        onPointerMove={(e) => {
          if (e.buttons) stroke(at(e));
        }}
        onPointerUp={() => {
          last.current = null;
        }}
      />
      <div className="game-row" role="group" aria-label="Paints">
        {PAINTS.map((p) => (
          <button
            key={p}
            type="button"
            className="swatch"
            style={{ background: p }}
            aria-label={`Paint ${p}`}
            aria-pressed={paint === p}
            onClick={() => setPaint(p)}
          />
        ))}
      </div>
      <div className="game-row" role="group" aria-label="Brushes">
        {BRUSHES.map((b) => (
          <button
            key={b.size}
            type="button"
            aria-pressed={brush === b.size}
            onClick={() => setBrush(b.size)}
          >
            {b.label}
          </button>
        ))}
        <button type="button" onClick={clear}>
          Start over
        </button>
      </div>
      <div className="game-row">
        <button type="button" className="game-main" onClick={keep}>
          Hang it
        </button>
        <button type="button" onClick={() => painting.set({ easel: false })}>
          Put the brush down
        </button>
      </div>
      <p className="game-call" role="status">
        {note}
      </p>
    </Panel>
  );
}
