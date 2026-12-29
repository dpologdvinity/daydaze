// Eyebrow silhouettes use the same curves as the character's painted brows
// (`src/game/avatar/brows.ts`, which the doll's face texture also reads), so
// each tile previews exactly what the player would get. Used by the Mirror's
// face tab (`MirrorPanel.tsx`).
import {
  BROW_DESIGNS,
  browRise,
  type BrowDesign,
} from "../../../game/avatar/brows.ts";
import { BROWS, type Look } from "../../../game/avatar/look.ts";
import { onRadioKeyDown } from "../controls.tsx";

// Builds a closed SVG path for a brow in a 120x48 viewBox: sample the brow's
// centerline at 41 points (t = 0 at the head of the brow, 1 at the tail;
// x spans 10..110), offset each point up and down by a half-width that tapers
// 65% toward the tail, and join top then bottom. SVG y grows downward, so a
// higher brow (larger `browRise`) has a smaller y.
function outline(brow: BrowDesign): string {
  const edge = (t: number, side: number) => {
    const x = 10 + t * 100;
    const y = 34 - (browRise(brow, t) - 0.03) * 500;
    const width = brow.thickness * (1 - 0.65 * t) * 250;
    return `${x.toFixed(2)},${(y + side * width).toFixed(2)}`;
  };
  const top = Array.from({ length: 41 }, (_, i) => edge(i / 40, -1));
  const bottom = Array.from({ length: 41 }, (_, i) => edge((40 - i) / 40, 1));
  return `M${top.join(" L")} L${bottom.join(" L")} Z`;
}

// Tile data computed once at load: label, outline path and default color.
const previews = BROWS.map((option) => ({
  ...option,
  path: outline(BROW_DESIGNS[option.id]),
  color: BROW_DESIGNS[option.id].color,
}));

/**
 * Radiogroup of brow tiles (roving tabindex, arrow keys via onRadioKeyDown).
 * `value` is the chosen brow id; `color` previews the player's brow color
 * instead of each design's default.
 */
export function BrowPicker({
  value,
  color,
  onPick,
}: {
  value: Look["brows"];
  color?: string | undefined;
  onPick: (brows: Look["brows"]) => void;
}) {
  const selectedIndex = BROWS.findIndex((o) => o.id === value);
  const activeIndex = selectedIndex >= 0 ? selectedIndex : 0;
  return (
    <div className="tiles brow-options" role="radiogroup" aria-label="Brows">
      {previews.map((option, idx) => (
        <button
          type="button"
          role="radio"
          tabIndex={idx === activeIndex ? 0 : -1}
          aria-checked={value === option.id}
          className="tile"
          key={option.id}
          onClick={() => onPick(option.id)}
          onKeyDown={(e) => onRadioKeyDown(e, BROWS, idx, onPick)}
        >
          <svg viewBox="0 0 120 48" aria-hidden="true">
            <path d={option.path} fill={color ?? option.color} />
          </svg>
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
}
