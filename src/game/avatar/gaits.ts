// Walk styles ("gaits") the player picks in the closet and NPCs are dealt: the
// numbers the doll's pose code turns into a stride, plus the motion-capture
// clip that replaces it once loaded. Pure data; the client reads it
// (src/client/avatar/).

/**
 * Walk styles. Each is a handful of numbers the pose code turns into a
 * stride: how far the legs swing, how the hips sway and drop, how the arms
 * swing close to the body, how much the feet cross toward the midline (a
 * runway walk puts one foot in front of the other), and the cadence.
 */
export type Gait = {
  id: string;
  /** The name shown in the closet. */
  label: string;
  /** Thigh swing, radians each way. */
  stride: number;
  /** Knee bend on the swinging leg. */
  knee: number;
  /** Arm swing, radians each way, and elbow bend. */
  armSwing: number;
  elbow: number;
  /** Side-to-side hip tilt and shift. */
  hipSway: number;
  /** Feet stepping toward the midline: 0 normal, 1 catwalk. */
  cross: number;
  /** Shoulders turning against the hips. */
  twist: number;
  /** Up-and-down bounce, meters. */
  bounce: number;
  /** Steps per meter, relative to natural. */
  cadence: number;
  /** Chin up (+) or down (-). */
  chin: number;
  /** A motion-capture walk loop that replaces the built stride. */
  clip?: string;
  /** A wheelchair: the doll sits and rolls (HumanDoll draws the chair). */
  seated?: boolean;
};

/**
 * Every walk style. Each names a mocap `clip`; its numbers only dress the
 * built stride worn until that clip loads. `jog`, `carrying` and `wheelchair`
 * are worn by the game, not offered as a walk style to pick.
 */
export const GAITS = [
  {
    id: "natural",
    label: "Natural",
    stride: 0.36,
    knee: 0.55,
    armSwing: 0.22,
    elbow: 0.18,
    hipSway: 0.035,
    cross: 0.15,
    twist: 0.05,
    bounce: 0.012,
    cadence: 1,
    chin: 0,
    clip: "walk-easy",
  },
  {
    id: "relaxed",
    label: "Relaxed stroll",
    stride: 0.3,
    knee: 0.5,
    armSwing: 0.16,
    elbow: 0.12,
    hipSway: 0.03,
    cross: 0.1,
    twist: 0.04,
    bounce: 0.009,
    cadence: 0.9,
    chin: -0.03,
    clip: "walk-relaxed",
  },
  {
    id: "confident",
    label: "Confident",
    stride: 0.4,
    knee: 0.5,
    armSwing: 0.26,
    elbow: 0.2,
    hipSway: 0.05,
    cross: 0.3,
    twist: 0.06,
    bounce: 0.01,
    cadence: 1.05,
    chin: 0.05,
    clip: "walk-brisk",
  },
  {
    id: "runway",
    label: "Runway",
    stride: 0.42,
    knee: 0.45,
    armSwing: 0.14,
    elbow: 0.06,
    hipSway: 0.07,
    cross: 1,
    twist: 0.03,
    bounce: 0.006,
    cadence: 0.92,
    chin: 0.08,
    clip: "walk-catwalk",
  },
  {
    id: "sassy",
    label: "Sassy strut",
    stride: 0.38,
    knee: 0.5,
    armSwing: 0.2,
    elbow: 0.25,
    hipSway: 0.09,
    cross: 0.7,
    twist: 0.08,
    bounce: 0.008,
    cadence: 1,
    chin: 0.04,
    clip: "walk-sexy",
  },
  {
    id: "feminine",
    label: "Feminine",
    stride: 0.34,
    knee: 0.5,
    armSwing: 0.18,
    elbow: 0.2,
    hipSway: 0.06,
    cross: 0.5,
    twist: 0.05,
    bounce: 0.009,
    cadence: 1,
    chin: 0.02,
    clip: "walk-feminine",
  },
  {
    id: "casual",
    label: "Casual",
    stride: 0.34,
    knee: 0.5,
    armSwing: 0.2,
    elbow: 0.15,
    hipSway: 0.03,
    cross: 0.1,
    twist: 0.05,
    bounce: 0.011,
    cadence: 1,
    chin: 0,
    clip: "walk-casual",
  },
  {
    // a man's easy walk: square shoulders, a straight line, little sway
    id: "stride",
    label: "Easy stride",
    stride: 0.38,
    knee: 0.5,
    armSwing: 0.22,
    elbow: 0.2,
    hipSway: 0.012,
    cross: 0.02,
    twist: 0.06,
    bounce: 0.012,
    cadence: 1,
    chin: 0,
    clip: "walk-masc",
  },
  {
    // the motion pass's walks (2026-11-07): the numbers only dress the built stride worn until the clip loads
    id: "swagger",
    label: "Swagger",
    stride: 0.36,
    knee: 0.5,
    armSwing: 0.2,
    elbow: 0.18,
    hipSway: 0.07,
    cross: 0.3,
    twist: 0.07,
    bounce: 0.011,
    cadence: 1,
    chin: 0.05,
    clip: "walk-swagger",
  },
  {
    id: "cowgirl",
    label: "Cowgirl",
    stride: 0.4,
    knee: 0.5,
    armSwing: 0.12,
    elbow: 0.18,
    hipSway: 0.05,
    cross: 0.05,
    twist: 0.06,
    bounce: 0.011,
    cadence: 0.95,
    chin: 0,
    clip: "walk-cowgirl",
  },
  {
    id: "old-school",
    label: "Old school shuffle",
    stride: 0.24,
    knee: 0.4,
    armSwing: 0.12,
    elbow: 0.18,
    hipSway: 0.025,
    cross: 0.15,
    twist: 0.05,
    bounce: 0.006,
    cadence: 0.8,
    chin: -0.04,
    clip: "walk-old-school",
  },
  {
    id: "careful",
    label: "Careful",
    stride: 0.28,
    knee: 0.5,
    armSwing: 0.14,
    elbow: 0.18,
    hipSway: 0.025,
    cross: 0.15,
    twist: 0.05,
    bounce: 0.007,
    cadence: 0.9,
    chin: -0.04,
    clip: "walk-careful",
  },
  {
    id: "hurried",
    label: "Hurried",
    stride: 0.42,
    knee: 0.5,
    armSwing: 0.28,
    elbow: 0.18,
    hipSway: 0.03,
    cross: 0.15,
    twist: 0.05,
    bounce: 0.014,
    cadence: 1.15,
    chin: 0,
    clip: "walk-hurried",
  },
  {
    id: "happy",
    label: "Happy",
    stride: 0.38,
    knee: 0.5,
    armSwing: 0.28,
    elbow: 0.25,
    hipSway: 0.05,
    cross: 0.15,
    twist: 0.05,
    bounce: 0.018,
    cadence: 1.05,
    chin: 0.05,
    clip: "walk-happy",
  },
  {
    id: "gloomy",
    label: "Gloomy",
    stride: 0.26,
    knee: 0.4,
    armSwing: 0.1,
    elbow: 0.12,
    hipSway: 0.02,
    cross: 0.15,
    twist: 0.05,
    bounce: 0.005,
    cadence: 0.85,
    chin: -0.1,
    clip: "walk-gloomy",
  },
  {
    id: "high-knees",
    label: "High knees",
    stride: 0.38,
    knee: 0.8,
    armSwing: 0.14,
    elbow: 0.06,
    hipSway: 0.06,
    cross: 0.8,
    twist: 0.03,
    bounce: 0.008,
    cadence: 0.95,
    chin: 0.08,
    clip: "walk-high-knees",
  },
  {
    id: "stroll",
    label: "Stroll",
    stride: 0.34,
    knee: 0.5,
    armSwing: 0.2,
    elbow: 0.18,
    hipSway: 0.03,
    cross: 0.15,
    twist: 0.05,
    bounce: 0.011,
    cadence: 1,
    chin: 0,
    clip: "walk-ual",
  },
  {
    id: "formal",
    label: "Formal",
    stride: 0.34,
    knee: 0.5,
    armSwing: 0.12,
    elbow: 0.12,
    hipSway: 0.02,
    cross: 0.1,
    twist: 0.05,
    bounce: 0.007,
    cadence: 0.95,
    chin: 0.05,
    clip: "walk-formal",
  },
  {
    // a jog: the park's and the boardwalk's runners; not an NPC's pick
    id: "jog",
    label: "Jog",
    // the built stride is only the stand-in until the jog clip loads, so it
    // stays within a walk's range; the clip carries the real jog
    stride: 0.45,
    knee: 0.9,
    armSwing: 0.3,
    elbow: 0.8,
    hipSway: 0.02,
    cross: 0.05,
    twist: 0.1,
    bounce: 0.018,
    cadence: 1.6,
    chin: 0,
    clip: "jog",
  },
  {
    // both hands full: worn while carrying apartment furniture (#576), not
    // a walk style to pick
    id: "carrying",
    label: "Carrying",
    stride: 0.3,
    knee: 0.5,
    armSwing: 0.05,
    elbow: 0.9,
    hipSway: 0.02,
    cross: 0.1,
    twist: 0.03,
    bounce: 0.007,
    cadence: 0.9,
    chin: 0,
    clip: "carry-walk",
  },
  {
    id: "wheelchair",
    label: "Wheelchair",
    stride: 0,
    knee: 0,
    armSwing: 0,
    elbow: 0,
    hipSway: 0,
    cross: 0,
    twist: 0,
    bounce: 0,
    cadence: 1,
    chin: 0,
    seated: true,
  },
] as const satisfies readonly Gait[];

/** The same list typed as plain gaits, for reading optional fields (`clip`, `seated`). */
export const GAIT_LIST: readonly Gait[] = GAITS;

/** One gait id from `GAITS`. */
export type GaitId = (typeof GAITS)[number]["id"];

/** Strangers walk naturally, a few with more swing; an NPC with no gait of
 * its own takes one of these by seed (HumanDoll) or by draw (pedestrians). */
export const NPC_GAITS: readonly GaitId[] = [
  "natural",
  "relaxed",
  "natural",
  "confident",
  "sassy",
];

/** Whether a value (from storage or the network) is a known gait id. */
export function isGait(value: unknown): value is GaitId {
  return GAITS.some((g) => g.id === value);
}

/** The gait for an id; the natural walk when it is missing or unknown. */
export function gaitOf(id: string | undefined): Gait {
  return GAITS.find((g) => g.id === id) ?? GAITS[0];
}
