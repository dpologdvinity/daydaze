// The Graphics sheet: a preset (Auto, Performance, Balanced, Realistic) and the
// advanced switches behind it, with the measured frame rate beside them. It
// stays open over the live world, so a change shows at once; changing any
// advanced switch moves the preset to Custom. The settings model, presets and
// limits live in `src/game/graphics.ts`; this file is the form over them.
// Lazy-loaded by `GameMenu.tsx`; styles are in `../styles/menu.css`.

import { useEffect, useRef, type JSX } from "react";
import {
  changeAdvanced,
  FRAME_CAPS,
  LOD_MODES,
  MAX_BLOOM,
  presetGraphics,
  PRESETS,
  SCALES,
  type Advanced,
  type DrawDistance,
  type Graphics,
  type GraphicsPreset,
  type LodMode,
  type QualityTier,
} from "../../../game/graphics.ts";
import { renderStats } from "../../world/fps.ts";
import { Segmented, Slider } from "../controls.tsx";

/** Menu names for the presets (Custom appears only once a switch is changed). */
const PRESET_LABELS: Record<GraphicsPreset, string> = {
  auto: "Auto",
  performance: "Performance",
  balanced: "Balanced",
  realistic: "Realistic",
  custom: "Custom",
};

/** One sentence under the preset row about the selected preset. */
const PRESET_HINTS: Record<GraphicsPreset, string> = {
  auto: "Starts at Balanced and steps down if your frame rate drops.",
  performance: "The lightest look: the best frame rate on any device.",
  balanced:
    "Reflective floors, glow, soft ambient occlusion and sharper pixels.",
  realistic:
    "Natural color, shadows, ambient occlusion, light shafts and film camera. Wants a strong graphics card.",
  custom: "Your own mix of the switches below.",
};

/** What the tier in force is called in the menu. */
const TIER_NAME: Record<QualityTier, string> = {
  low: "Performance",
  high: "Balanced",
  ultra: "Realistic",
};

/** Render-distance choices (the ids are the game's `DrawDistance` values). */
const DISTANCE_OPTIONS = [
  { id: "near", label: "Near" },
  { id: "medium", label: "Medium" },
  { id: "far", label: "Far" },
] as const satisfies readonly { id: DrawDistance; label: string }[];

/** Distance-detail choices; the "balanced" id is labeled "Both". */
const LOD_OPTIONS = [
  { id: "performance", label: "Performance" },
  { id: "balanced", label: "Both" },
  { id: "visuals", label: "Visuals" },
] as const satisfies readonly { id: LodMode; label: string }[];

/** The sentence shown under the distance-detail row. */
const LOD_HINTS: Record<LodMode, string> = {
  performance:
    "Simplifies distant cars, people, and props sooner for higher frame rates.",
  balanced:
    "Balances speed and clarity: keeps detail until shapes get small on screen.",
  visuals:
    "Keeps full cars, dolls, and props sharp much farther away (heavier on FPS).",
};

// Resolution-scale and frame-cap options use string ids because Segmented
// ids must be strings; the handlers below convert back to numbers.
const SCALE_OPTIONS = SCALES.map((s) => ({
  id: String(s),
  label: `${Math.round(s * 100)}%`,
}));

/** Frame-rate cap choices; a cap of 0 means uncapped ("None"). */
const CAP_OPTIONS = FRAME_CAPS.map((c) => ({
  id: String(c),
  label: c === 0 ? "None" : String(c),
}));

/** Ids of the plain on/off settings in `Advanced`. */
type Switch =
  "highDetail" | "shadows" | "ao" | "reflections" | "post" | "natural";
/** Ids of the on/off settings that only act when Post effects is on. */
type PostSwitch = "shafts" | "dof" | "motionBlur" | "film";

/** The on/off switches, with the sentence that says what each does. */
const SWITCHES: readonly [Switch, string, string][] = [
  [
    "highDetail",
    "High-quality models",
    "Full model detail nearby; distant models use lighter variants.",
  ],
  ["shadows", "Shadows", "Dolls cast shadows on the ground."],
  ["ao", "Ambient occlusion", "Darkens creases and where things touch."],
  ["reflections", "Reflections", "Mirror floors; off uses a flat gloss."],
  ["post", "Post effects", "Bloom glow, tone mapping and vignette."],
  [
    "natural",
    "Natural color",
    "True-to-life color, no vignette; off is stylized.",
  ],
];

/** Post-stack camera and sky switches (require Post effects on). */
const POST_SWITCHES: readonly [PostSwitch, string, string][] = [
  ["shafts", "Light shafts", "Sunbeams through the skyline on bright days."],
  ["dof", "Depth of field", "Softly blurs far backgrounds behind you."],
  ["motionBlur", "Driving blur", "Peripheral speed blur while driving fast."],
  ["film", "Film grain and lens", "Subtle film grain and soft lens texture."],
];

/** The patch that sets one switch (a switch per case keeps the key typed). */
function flip(key: Switch | PostSwitch, on: boolean): Partial<Advanced> {
  switch (key) {
    case "highDetail":
      return { highDetail: on };
    case "shadows":
      return { shadows: on };
    case "ao":
      return { ao: on };
    case "reflections":
      return { reflections: on };
    case "post":
      return { post: on };
    case "natural":
      return { natural: on };
    case "shafts":
      return { shafts: on };
    case "dof":
      return { dof: on };
    case "motionBlur":
      return { motionBlur: on };
    case "film":
      return { film: on };
  }
}

/** A captioned control: the radio group's name, in view for everyone. */
function Field({
  label,
  children,
}: {
  label: string;
  children: JSX.Element;
}): JSX.Element {
  return (
    <div className="graphics-field">
      <span aria-hidden="true">{label}</span>
      {children}
    </div>
  );
}

/**
 * The dialog. `graphics` is the saved setting and `onChange` stores a new one;
 * `onClose` runs on the Close button and Escape. Focus starts on Close.
 */
export function GraphicsPanel({
  graphics,
  onChange,
  onClose,
}: {
  graphics: Graphics;
  onChange: (graphics: Graphics) => void;
  onClose: () => void;
}): JSX.Element {
  // Live render info: measured fps (0 until known), the tier in force, the
  // settings actually rendering, and whether a ?quality= URL flag overrides the menu.
  const { fps, tier, active, forced } = renderStats.use();
  // what is really rendering (Auto may have stepped down) is what the switches
  // show and what a change builds on, so touching one never jumps the look back up
  const shown = active ?? graphics;
  // The Close button, focused on open so keyboard users land inside the dialog.
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const presets: { id: GraphicsPreset; label: string }[] = PRESETS.map(
    (id) => ({ id, label: PRESET_LABELS[id] }),
  );
  // Custom is a result, not a choice: it shows only once something is changed
  if (graphics.preset === "custom")
    presets.push({ id: "custom", label: PRESET_LABELS.custom });
  // Applies a change on top of what is rendering now (see `shown`); this also flips the preset to Custom.
  const set = (patch: Partial<Advanced>) =>
    onChange(changeAdvanced(shown, patch));
  return (
    <section
      className="game-menu graphics-panel"
      role="dialog"
      aria-label="Graphics"
    >
      <div className="game-menu-head">
        <h2>Graphics</h2>
        <button
          ref={close}
          type="button"
          aria-label="Close graphics"
          onClick={onClose}
        >
          Close
        </button>
      </div>
      <p className="graphics-fps">
        {fps > 0 ? `${fps} frames per second` : "Measuring frame rate"}
        {tier && ` · ${TIER_NAME[tier]} look`}
      </p>
      {forced && (
        <p className="graphics-hint" role="note">
          The address sets the quality (?quality=), so changes here wait until
          it is removed.
        </p>
      )}
      <Segmented
        className="graphics-presets"
        label="Graphics preset"
        value={graphics.preset}
        options={presets}
        onPick={(id) => {
          const preset = PRESETS.find((p) => p === id);
          if (preset) onChange(presetGraphics(preset));
        }}
      />
      <p className="graphics-hint">{PRESET_HINTS[graphics.preset]}</p>
      <h3>Advanced</h3>
      <div className="graphics-switches" role="group" aria-label="Advanced">
        {SWITCHES.map(([key, label, hint]) => (
          <label key={key} className="graphics-switch">
            <input
              type="checkbox"
              checked={shown[key]}
              onChange={(e) => set(flip(key, e.target.checked))}
            />
            <span>{label}</span>
            <small>{hint}</small>
          </label>
        ))}
      </div>
      {/* Bloom and the camera effects are part of the post stack: disabled while Post effects is off. */}
      <fieldset className="graphics-bloom" disabled={!shown.post}>
        <Slider
          label={`Bloom strength: ${shown.bloom.toFixed(2)}`}
          value={shown.bloom}
          min={0}
          max={MAX_BLOOM}
          step={0.05}
          onChange={(bloom) => set({ bloom })}
        />
        <div
          className="graphics-switches"
          role="group"
          aria-label="Atmosphere and film"
        >
          {POST_SWITCHES.map(([key, label, hint]) => (
            <label key={key} className="graphics-switch">
              <input
                type="checkbox"
                checked={shown[key]}
                onChange={(e) => set(flip(key, e.target.checked))}
              />
              <span>{label}</span>
              <small>{hint}</small>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Distance detail">
        <Segmented
          className="graphics-row"
          label="Distance detail"
          value={shown.lod}
          options={LOD_OPTIONS}
          onPick={(id) => {
            const lod = LOD_MODES.find((m) => m === id);
            if (lod) set({ lod });
          }}
        />
      </Field>
      <p className="graphics-hint">{LOD_HINTS[shown.lod]}</p>
      <Field label="Render distance">
        <Segmented
          className="graphics-row"
          label="Render distance"
          value={shown.distance}
          options={DISTANCE_OPTIONS}
          onPick={(distance) => set({ distance })}
        />
      </Field>
      <Field label="Resolution scale">
        <Segmented
          className="graphics-row"
          label="Resolution scale"
          value={String(shown.scale)}
          options={SCALE_OPTIONS}
          onPick={(id) => set({ scale: Number(id) })}
        />
      </Field>
      <Field label="Frame-rate cap">
        <Segmented
          className="graphics-row"
          label="Frame-rate cap"
          value={String(shown.fpsCap)}
          options={CAP_OPTIONS}
          onPick={(id) =>
            set({ fpsCap: FRAME_CAPS.find((c) => String(c) === id) ?? 0 })
          }
        />
      </Field>
    </section>
  );
}
