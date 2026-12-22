// Small building blocks for the dev panel: fold-away section, dropdown,
// toggle chip, slider, copy button, hour format and budget status tones.
// Development only.
import { useEffect, useState, type ReactNode } from "react";
import { devState, patch, useDev } from "./store.ts";

export type Tone = "good" | "warn" | "bad" | "neutral";

/** 21.5 as "21:30". */
export function formatHour(h: number): string {
  const m = Math.round(h * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Color tone for a readout against the low-tier performance budget. */
export function fpsTone(fps: number): Tone {
  if (fps <= 0) return "neutral";
  if (fps >= 55) return "good";
  if (fps >= 30) return "warn";
  return "bad";
}

export function budgetTone(
  value: number,
  limit: number,
  inclusive = true,
): Tone {
  if (value <= 0) return "neutral";
  if (value > limit * 1.25) return "bad";
  if (inclusive ? value > limit : value >= limit) return "warn";
  return "good";
}

/** A titled block that folds shut on a click; folded titles are remembered. */
export function Section({
  title,
  count,
  right,
  children,
}: {
  title: string;
  count?: number;
  right?: ReactNode;
  children: ReactNode;
}) {
  const { closed } = useDev();
  const open = !closed.includes(title);
  return (
    <section className="dp-section">
      <div
        className="dp-row"
        style={{ justifyContent: "space-between", flexWrap: "nowrap" }}
      >
        <button
          type="button"
          className="dp-section-toggle"
          aria-expanded={open}
          onClick={() => {
            const now = devState().closed;
            patch({
              closed: open ? [...now, title] : now.filter((t) => t !== title),
            });
          }}
        >
          <span>{open ? "▾" : "▸"}</span>
          <span>{title}</span>
          {count !== undefined && <span className="dp-muted">({count})</span>}
        </button>
        {right}
      </div>
      {open && <div className="dp-section-body">{children}</div>}
    </section>
  );
}

/** A labeled dropdown that fires on choosing, then resets to its prompt. */
export function Pick({
  label,
  options,
  onPick,
}: {
  label: string;
  options: readonly string[];
  onPick: (value: string) => void;
}) {
  return (
    <label className="dp-field">
      <span className="dp-label">{label}</span>
      <select
        aria-label={label}
        className="dp-select"
        value=""
        onChange={(e) => {
          if (e.target.value) onPick(e.target.value);
        }}
      >
        <option value="">Choose {label}…</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A checkbox chip bound to one of the panel's boolean switches. */
export function Toggle({
  name,
  label,
}: {
  name: "wireframe" | "freeCam" | "helpers" | "halfRes" | "paused";
  label: string;
}) {
  const checked = useDev()[name];
  return (
    <label className="dp-chip" data-checked={checked}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => patch({ [name]: e.target.checked })}
      />
      <span>{label}</span>
    </label>
  );
}

/** A clean labeled slider row with tabular numeric readout. */
export function SliderRow({
  label,
  min,
  max,
  step,
  value,
  display,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="dp-slider-row">
      <span className="dp-label">{label}</span>
      <input
        type="range"
        className="dp-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="dp-mono" style={{ textAlign: "right", fontSize: 10.5 }}>
        {display ?? value.toFixed(2)}
      </span>
    </label>
  );
}

/** Copies text returned by `getText` and flashes "Copied" briefly. */
export function CopyButton({
  label,
  title,
  className = "dp-btn dp-btn-sm",
  getText,
}: {
  label: string;
  title?: string;
  className?: string;
  getText: () => string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      className={className}
      data-active={copied}
      title={title}
      onClick={() => {
        const text = getText();
        if (!text) return;
        void navigator.clipboard
          ?.writeText(text)
          .then(() => setCopied(true))
          .catch(() => {});
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}
