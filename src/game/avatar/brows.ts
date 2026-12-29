// Eyebrow designs shared by the avatar's face painter and dressing-room previews.

/** Eyebrow styles. */
export const BROWS = [
  { id: "brows-y2k-thin", label: "Y2K thin" },
  { id: "brows-fox-snatched", label: "Fox" },
  { id: "brows-sculpted-espresso", label: "Sculpted" },
  { id: "brows-feathered-honey", label: "Feathered" },
  { id: "brows-natural-straight", label: "Natural straight" },
  { id: "brows-soft-arch", label: "Soft arch" },
  { id: "brows-full-straight", label: "Full straight" },
  { id: "brows-rounded", label: "Rounded" },
  { id: "brows-high-arch", label: "High arch" },
  { id: "brows-angled", label: "Angled" },
  { id: "brows-bleached", label: "Bleached" },
  { id: "brows-pencil", label: "Pencil thin" },
  { id: "brows-bushy", label: "Bushy" },
  { id: "brows-boxy", label: "Boxy bold" },
  { id: "brows-downturned", label: "Downturned" },
  { id: "brows-upswept", label: "Upswept" },
] as const;

/** One brow style id from `BROWS`. */
type BrowId = (typeof BROWS)[number]["id"];

/**
 * How a brow is drawn. Lengths are in the face painter's normalized texture
 * coordinates (a fraction of the face width).
 */
export type BrowDesign = {
  /** Stroke width. */
  thickness: number;
  /** How high the brow bows above its baseline at the peak. */
  arch: number;
  /** Rise (positive) or drop (negative) of the outer end; 0 is level. */
  tail: number;
  /** Default ink, `#rrggbb`. */
  color: string;
  /** Optional peak along the inner 70% of the brow; legacy curves peak at 0.35. */
  peak?: number;
  /** Extra height above the eye along the whole brow (a slider's tweak). */
  lift?: number;
  /** Length as a share of the design's: 1 is as drawn. */
  reach?: number;
};

/** The brow sliders, -1..1 each, applied on top of the chosen design. */
export const BROW_TUNES = [
  { id: "height", label: "Brow height" },
  { id: "tilt", label: "Brow tilt" },
  { id: "fullness", label: "Brow fullness" },
  { id: "length", label: "Brow length" },
] as const;

/** Slider values (-1 to 1) by `BROW_TUNES` id. */
export type BrowTune = Record<(typeof BROW_TUNES)[number]["id"], number>;

/** No tweak: every slider centered. */
export const DEFAULT_BROW_TUNE: BrowTune = {
  height: 0,
  tilt: 0,
  fullness: 0,
  length: 0,
};

/** A design with the sliders applied: height lifts the whole brow, tilt
 * raises or drops the tail, fullness thickens, length reaches farther. */
export function tunedBrow(design: BrowDesign, tune: BrowTune): BrowDesign {
  return {
    ...design,
    thickness: design.thickness * (1 + 0.5 * tune.fullness),
    tail: design.tail + 0.02 * tune.tilt,
    lift: 0.02 * tune.height,
    reach: 1 + 0.2 * tune.length,
  };
}

/** The drawing parameters of every brow style. */
export const BROW_DESIGNS: Record<BrowId, BrowDesign> = {
  "brows-y2k-thin": {
    thickness: 0.009,
    arch: 0.024,
    tail: 0.006,
    color: "#24130e",
  },
  "brows-fox-snatched": {
    thickness: 0.014,
    arch: 0.014,
    tail: 0.03,
    color: "#26150f",
  },
  "brows-sculpted-espresso": {
    thickness: 0.019,
    arch: 0.022,
    tail: 0.004,
    color: "#22120c",
  },
  "brows-feathered-honey": {
    thickness: 0.02,
    arch: 0.016,
    tail: 0,
    color: "#5e3c22",
  },
  "brows-natural-straight": {
    thickness: 0.015,
    arch: 0,
    tail: 0,
    color: "#35231d",
  },
  "brows-soft-arch": {
    thickness: 0.014,
    arch: 0.012,
    tail: 0.002,
    color: "#3b271d",
  },
  "brows-full-straight": {
    thickness: 0.028,
    arch: 0,
    tail: 0,
    color: "#291b16",
  },
  "brows-rounded": {
    thickness: 0.016,
    arch: 0.025,
    tail: -0.003,
    color: "#39261e",
  },
  "brows-high-arch": {
    thickness: 0.014,
    arch: 0.036,
    tail: 0.005,
    color: "#291a16",
    peak: 0.45,
  },
  "brows-angled": {
    thickness: 0.018,
    arch: 0.026,
    tail: 0.008,
    color: "#302019",
    peak: 0.55,
  },
  "brows-bleached": {
    thickness: 0.013,
    arch: 0.014,
    tail: 0.002,
    color: "#e2cfb0",
  },
  "brows-pencil": {
    thickness: 0.006,
    arch: 0.034,
    tail: 0.004,
    color: "#1e100c",
    peak: 0.5,
  },
  "brows-bushy": {
    thickness: 0.03,
    arch: 0.014,
    tail: 0.004,
    color: "#2b1a13",
  },
  "brows-boxy": {
    thickness: 0.034,
    arch: 0.006,
    tail: 0.002,
    color: "#1a110d",
  },
  "brows-downturned": {
    thickness: 0.016,
    arch: 0.006,
    tail: -0.014,
    color: "#35231d",
  },
  "brows-upswept": {
    thickness: 0.012,
    arch: 0.008,
    tail: 0.04,
    color: "#2a1811",
    peak: 0.6,
  },
};

/** Natural eyebrow shade presets. Custom RGB colors are also supported. */
export const BROW_COLORS = [
  { id: "#1a120e", label: "Jet" },
  { id: "#24130e", label: "Espresso" },
  { id: "#35231d", label: "Dark brown" },
  { id: "#4a2d1d", label: "Chestnut" },
  { id: "#5e3c22", label: "Honey" },
  { id: "#7c4826", label: "Auburn" },
  { id: "#9e6c38", label: "Caramel" },
  { id: "#c29b63", label: "Blonde" },
  { id: "#d8c5a4", label: "Platinum" },
  { id: "#827d79", label: "Silver" },
] as const;

/** Resolves brow color: uses custom browColor if provided, else design default ink. */
export function browColor(look: {
  brows: BrowId;
  browColor?: string | undefined;
}): string {
  return look.browColor ?? BROW_DESIGNS[look.brows]?.color ?? "#302019";
}

/**
 * Height above the eyelid, in the face painter's normalized coordinates, at
 * `t` along the brow (0 inner end, 1 outer end). The arch rises to its peak
 * and falls to nothing by t = 0.7; beyond that only the tail and a slight
 * droop shape it.
 */
export function browRise(brow: BrowDesign, t: number): number {
  const peak = brow.peak;
  const arch =
    peak === undefined
      ? Math.sin(Math.PI * Math.min(t / 0.7, 1)) * (t < 0.7 ? 1 : 0)
      : t < peak
        ? Math.sin(((Math.PI / 2) * t) / peak)
        : t < 0.7
          ? Math.cos(((Math.PI / 2) * (t - peak)) / (0.7 - peak))
          : 0;
  return (
    0.046 +
    (brow.lift ?? 0) +
    brow.arch * arch +
    brow.tail * t -
    (t > 0.7 ? (t - 0.7) * 0.05 : 0)
  );
}
