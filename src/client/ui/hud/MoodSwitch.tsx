// The Mood control (radiogroup "Mood": Idle, Pose, Dance) as an icon-and-label
// segmented control. It sits at the left end of the chat bar; the dance and
// hold pickers open above it. Arrow keys move the selection like any radio
// group. The icons are decoration (aria-hidden): the label names each radio.

import type { ReactNode } from "react";
import { onRadioKeyDown } from "../controls.tsx";

/** One mood: `id` picks the glyph (`idle`, `pose`, `dance`), `label` is the radio's name. */
type Option<T extends string> = { id: T; label: string };

// A 24 px grid drawn at 20 px, 1.75 px round stroke, in the style of icons.tsx
function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** A still circle with a dot: standing easy. */
const IdleGlyph = () => (
  <Glyph>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="1.5" />
  </Glyph>
);

/** A figure with one arm up: striking a pose. */
const PoseGlyph = () => (
  <Glyph>
    <circle cx="11" cy="5.5" r="2.5" />
    <path d="M11 9v6M11 11l6-4M11 11l-3 2M11 15l-3 6M11 15l3 6" />
  </Glyph>
);

/** A pair of eighth notes: dancing. */
const DanceGlyph = () => (
  <Glyph>
    <path d="M9 18V6l10-2v12" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="16.5" cy="16" r="2.5" />
  </Glyph>
);

// Glyph by option id; an id without an entry renders the label only.
const GLYPHS: Readonly<Record<string, () => ReactNode>> = {
  idle: IdleGlyph,
  pose: PoseGlyph,
  dance: DanceGlyph,
};

/** Radiogroup of moods with arrow-key support (see `onRadioKeyDown` in controls.tsx). */
export function MoodSwitch<T extends string>({
  options,
  value,
  onPick,
}: {
  options: readonly Option<T>[];
  value: T;
  onPick: (id: T) => void;
}) {
  const selectedIndex = options.findIndex((o) => o.id === value);
  const activeIndex = selectedIndex >= 0 ? selectedIndex : 0;
  return (
    <div className="mood-switch" role="radiogroup" aria-label="Mood">
      {options.map((o, idx) => {
        const Mark = GLYPHS[o.id];
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            tabIndex={idx === activeIndex ? 0 : -1}
            aria-checked={o.id === value}
            onClick={() => onPick(o.id)}
            onKeyDown={(e) => onRadioKeyDown(e, options, idx, onPick)}
          >
            {Mark && <Mark />}
            <span>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
