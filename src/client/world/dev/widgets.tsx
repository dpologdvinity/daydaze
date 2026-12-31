// Small building blocks for the dev panel: fold-away section, dropdown,
// toggle chip, slider, copy button, hour format and budget status tones.
// Development only.
import { useEffect, useState, type ReactNode } from "react";
import { devState, patch, useDev } from "./store.ts";

export { budgetTone, formatHour, fpsTone } from "./format.ts";

/** A titled block that folds shut on a click; folded titles are remembered. */
export function Section({
  title,
  count,
  right,
  children,
}: {
  /** Also the key remembered in `closed`, so titles must be unique. */
  title: string;
  /** A count shown beside the title, e.g. the number of rows. */
  count?: number;
  /** Content kept at the right of the header row (buttons). */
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
  /** Shown above the dropdown and in its prompt. */
  label: string;
  options: readonly string[];
  /** Called with the chosen option; the dropdown then resets. */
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

/** A checkbox chip bound to one of the panel's boolean switches (`patch`es the store). */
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
  disabled,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  /** Readout text; defaults to the value with 2 decimals. */
  display?: string;
  /** Greys the slider out when the value it edits has no effect right now. */
  disabled?: boolean;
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
        disabled={disabled}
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
  /** Button text while idle. */
  label: string;
  /** Tooltip. */
  title?: string;
  className?: string;
  /** Read at click time so the copy is never stale; empty text copies nothing. */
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
