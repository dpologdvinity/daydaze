// One perfume bottle drawn as an inline SVG: eight silhouettes (one per
// recipe, from BOTTLE_SHAPES in src/game/hobbies/perfumery.ts) filled with the
// player's chosen color. Used by PerfumeryPanel.tsx; decorative, so it is
// hidden from screen readers (the row beside it carries the name).
import type { JSX } from "react";
import type { BottleShape } from "../../../../game/hobbies/perfumery.ts";

/** The body outline of each silhouette in a 40 x 60 box; the cap is shared. */
export const BOTTLE_PATHS: Record<BottleShape, string> = {
  round: "M20 24 a14 14 0 1 0 0.01 0 Z",
  tall: "M12 22 h16 v32 a3 3 0 0 1 -3 3 h-10 a3 3 0 0 1 -3 -3 Z",
  square: "M6 26 h28 v26 a4 4 0 0 1 -4 4 h-20 a4 4 0 0 1 -4 -4 Z",
  teardrop: "M20 20 C 34 36 36 56 20 57 C 4 56 6 36 20 20 Z",
  flask: "M15 20 h10 v10 L34 54 a3 3 0 0 1 -3 4 h-22 a3 3 0 0 1 -3 -4 L15 30 Z",
  hex: "M20 22 L33 29 V49 L20 57 L7 49 V29 Z",
  slim: "M15 20 h10 v38 h-10 Z",
  urn: "M14 20 h12 c10 6 10 20 4 32 h-20 c-6 -12 -6 -26 4 -32 Z",
};

/** A bottle of `shape` filled with `color`, with a gold cap. */
export function PerfumeBottle({
  shape,
  color,
}: {
  shape: BottleShape;
  color: string;
}): JSX.Element {
  return (
    <svg
      viewBox="0 0 40 60"
      width={40}
      height={60}
      aria-hidden="true"
      data-shape={shape}
    >
      <rect x="15" y="6" width="10" height="14" rx="2" fill="#d9b44a" />
      <path
        d={BOTTLE_PATHS[shape]}
        fill={color}
        stroke="#ffffff"
        strokeOpacity="0.7"
        strokeWidth="1.5"
      />
    </svg>
  );
}
