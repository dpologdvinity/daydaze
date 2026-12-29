// Plain-language studio inputs: sliders plus precise numbers and original values.
// Small controlled components used throughout `CharacterLab.tsx`; styled by
// `lab.css`. They hold no state of their own: each takes a value and an
// `onChange`. The slider ranges here are narrower than what
// `appearanceSettings.ts` accepts on import, so imported sessions can exceed them.
import type { ReactNode } from "react";
import {
  defaultPartEdit,
  type PartEdit,
  type Triple,
} from "../appearanceSettings.ts";

/** A collapsible group of fields (a `details` element), closed unless `open`. */
export function Section({
  title,
  children,
  open = false,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details open={open}>
      <summary>{title}</summary>
      <div className="lab-fields">{children}</div>
    </details>
  );
}
/** A labeled slider with a number box beside it, between `min` and `max`
 * (typed values are clamped; an empty or non-numeric box is ignored). */
export function NumberControl({
  label,
  value,
  onChange,
  min,
  max,
  step = 0.01,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
}) {
  return (
    <label className="lab-number">
      <span>{label}</span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <input
        aria-label={`${label} value`}
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number(value.toFixed(4))}
        onChange={(e) => {
          if (e.target.value !== "" && Number.isFinite(e.target.valueAsNumber))
            onChange(Math.max(min, Math.min(max, e.target.valueAsNumber)));
        }}
      />
    </label>
  );
}
/** Three number controls (X, Y, Z) under one label, sharing a range and step. */
export function VectorControl({
  label,
  value,
  onChange,
  min,
  max,
  step = 0.01,
}: {
  label: string;
  value: Triple;
  onChange: (v: Triple) => void;
  min: number;
  max: number;
  step?: number;
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      {(["X", "Y", "Z"] as const).map((axis, i) => (
        <NumberControl
          key={axis}
          label={`${label} ${axis}`}
          value={value[i] ?? 0}
          min={min}
          max={max}
          step={step}
          onChange={(n) => {
            const next: Triple = [...value];
            next[i] = n;
            onChange(next);
          }}
        />
      ))}
    </fieldset>
  );
}
/** A labeled dropdown of `options` (by id). */
export function SelectControl({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { id: string; label: string }[];
  onChange: (id: string) => void;
}) {
  return (
    <label className="lab-select">
      <span>{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
/** The edit panels for one part or mesh: move, rotate and resize, then color
 * and surface (each material override has an "Adjust" checkbox that turns the
 * override on at a sensible starting value and off by restoring `null`). */
export function PartControls({
  edit,
  onChange,
}: {
  edit: PartEdit;
  onChange: (edit: PartEdit) => void;
}) {
  const patch = (changes: Partial<PartEdit>) =>
    onChange({ ...edit, ...changes });
  const defaults = defaultPartEdit();
  return (
    <>
      <Section title="Move, rotate & resize" open>
        <label>
          <input
            type="checkbox"
            checked={edit.visible}
            onChange={(e) => patch({ visible: e.target.checked })}
          />{" "}
          Show this piece
        </label>
        <VectorControl
          label="Move"
          value={edit.position}
          min={-3}
          max={3}
          step={0.001}
          onChange={(position) => patch({ position })}
        />
        <VectorControl
          label="Rotate (degrees)"
          value={edit.rotation}
          min={-180}
          max={180}
          step={1}
          onChange={(rotation) => patch({ rotation })}
        />
        <NumberControl
          label="Uniform size"
          value={edit.scale[0]}
          min={0.01}
          max={5}
          onChange={(size) => patch({ scale: [size, size, size] })}
        />
        <VectorControl
          label="Size"
          value={edit.scale}
          min={0.01}
          max={5}
          onChange={(scale) => patch({ scale })}
        />
        <p className="lab-hint">
          X = left/right, Y = up/down, Z = front/back. Size 1 is original. Moves
          use meters for game assets.
        </p>
        <button
          onClick={() =>
            patch({
              position: defaults.position,
              rotation: defaults.rotation,
              scale: defaults.scale,
            })
          }
        >
          Reset fitting
        </button>
      </Section>
      <Section title="Color, transparency & surface" open>
        <label>
          <input
            type="checkbox"
            checked={edit.color !== null}
            onChange={(e) =>
              patch({ color: e.target.checked ? "#ffffff" : null })
            }
          />{" "}
          Override original color
        </label>
        {edit.color !== null && (
          <label className="lab-color">
            Color
            <input
              aria-label="Piece color"
              type="color"
              value={edit.color}
              onChange={(e) => patch({ color: e.target.value })}
            />
            <input
              aria-label="Piece color hex"
              value={edit.color}
              onChange={(e) => {
                if (/^#[\da-f]{6}$/i.test(e.target.value))
                  patch({ color: e.target.value });
              }}
            />
          </label>
        )}
        {(
          [
            ["opacity", "Opacity (0 = invisible)", 1],
            ["roughness", "Roughness (0 = shiny)", 0.5],
            ["metalness", "Metallic", 0],
            ["alphaTest", "Transparency cutoff", 0],
          ] as const
        ).map(([key, label, fallback]) => (
          <div key={key}>
            <label>
              <input
                type="checkbox"
                checked={edit[key] !== null}
                onChange={(e) =>
                  patch({ [key]: e.target.checked ? fallback : null })
                }
              />{" "}
              Adjust {label.toLowerCase()}
            </label>
            {edit[key] !== null && (
              <NumberControl
                label={label}
                value={edit[key]}
                min={0}
                max={1}
                onChange={(n) => patch({ [key]: n })}
              />
            )}
          </div>
        ))}
        <SelectControl
          label="Visible sides"
          value={
            edit.doubleSided === null
              ? "original"
              : edit.doubleSided
                ? "both"
                : "front"
          }
          options={[
            { id: "original", label: "Original" },
            { id: "both", label: "Both sides (hair cards)" },
            { id: "front", label: "Front only" },
          ]}
          onChange={(v) =>
            patch({ doubleSided: v === "original" ? null : v === "both" })
          }
        />
        <label>
          <input
            type="checkbox"
            checked={edit.wireframe === true}
            onChange={(e) =>
              patch({ wireframe: e.target.checked ? true : null })
            }
          />{" "}
          Show mesh wireframe
        </label>
        <button
          onClick={() =>
            patch({
              color: null,
              opacity: null,
              roughness: null,
              metalness: null,
              alphaTest: null,
              doubleSided: null,
              wireframe: null,
            })
          }
        >
          Restore original material
        </button>
      </Section>
    </>
  );
}
