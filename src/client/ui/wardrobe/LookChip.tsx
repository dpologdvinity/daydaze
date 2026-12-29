// A small flat portrait of a look for the starter-look picker: skin, hair and
// the color of the top, in a few shapes. It is drawn from the look's own data,
// so it never loads a model, and it is decoration only (the label names it).
// Used by `menus/Onboarding.tsx`'s starter-look grid; the look data is in
// `src/game/avatar/look.ts` and `wardrobe.ts`.

import { wearOf } from "../../../game/avatar/wardrobe.ts";
import type { Look } from "../../../game/avatar/look.ts";

// Hair silhouettes by style id, matched by pattern: BIG styles get a halo
// behind the head, COVER ones a wrap over it, LONG ones a curtain down to the
// shoulders. Anything unmatched is a short cut that hugs the head (just CAP).
const BIG = /^(afro|puffs|curl-cloud|bantu-knots|twist-out|messy-curls|shag)$/;
const COVER = /^(hijab|head-wrap|turban)$/;
const LONG =
  /long|mid-|rapunzel|mermaid|braid|knotless|box|goddess|locs|waves|layered|sleek|fishtail|pigtails|twin|bob|lob|pony/;

// The hair cap over the top of the head (drawn for every style except "bald"), in the 40x48 viewBox.
const CAP =
  "M10.5 19 C10 9 15 6 20 6 C25 6 30 9 29.5 19 C27 14 24 12.5 20 12.5 C16 12.5 13 14 10.5 19Z";

/** The look's head, shoulders and hair as an inline SVG. */
export function LookChip({ look }: { look: Look }) {
  const worn = wearOf(look);
  // Top color: the dress if worn, else the top, else the base outfit color.
  const cloth = (worn.dress ?? worn.top)?.color ?? look.outfitColor;
  const hair = look.hairStyle;
  // "original" means the style's own texture color; the chip approximates it with a brown.
  const hairColor = look.hairColor === "original" ? "#6a4b39" : look.hairColor;
  return (
    <svg
      className="look-chip"
      viewBox="0 0 40 48"
      aria-hidden="true"
      focusable="false"
    >
      {BIG.test(hair) && <circle cx="20" cy="17" r="14" fill={hairColor} />}
      {(LONG.test(hair) || COVER.test(hair)) && (
        <path
          d="M8.5 20 C8 6 14 3.5 20 3.5 C26 3.5 32 6 31.5 20 L33 38 L7 38Z"
          fill={hairColor}
        />
      )}
      <path d="M4 48 C4 38 12 34 20 34 C28 34 36 38 36 48Z" fill={cloth} />
      <rect x="17" y="27" width="6" height="9" fill={look.skin} />
      <ellipse cx="20" cy="20" rx="9" ry="10.5" fill={look.skin} />
      {hair !== "bald" && <path d={CAP} fill={hairColor} />}
      {COVER.test(hair) && (
        <path
          d="M10.5 22 C10 8 15 5 20 5 C25 5 30 8 29.5 22 C28 15 24 13 20 13 C16 13 12 15 10.5 22Z"
          fill={hairColor}
        />
      )}
    </svg>
  );
}
