// Every dance move as data: looped clips of joint angles on the doll rig. The
// sampler (poseAt) eases between keys on a smooth curve and wraps at the end,
// so a move loops forever. Angles are radians in the rig's own axes (see
// src/client/avatar/pose.ts). Besides the hand-keyed dances, poses for two and
// game clips below, the motion-capture clips from mocap.ts appear here as
// keyless entries so one id space covers everything the doll can play. The
// Dance picker's style groups are in groups.ts. Pure.
import { MOCAP_CLIPS, MOCAP_DANCE_IDS, MOCAP_EMOTE_IDS } from "./mocap.ts";
import type { MocapClip } from "./mocapTypes.ts";

/** The 13 joints of the hand-posed doll rig. `body` tips the torso (and so the
 * whole doll), `head` turns the head, `pony` is the ponytail, `lArm` and `rArm` the upper arms,
 * `lFore` and `rFore` the forearms, `lLeg` and `rLeg` the thighs, `lShin` and
 * `rShin` the shins, and `lFoot` and `rFoot` the feet. Each holds an Euler
 * rotation `[x, y, z]` in radians (x pitch, y twist, z roll). */
export const JOINTS = [
  "body",
  "head",
  "pony",
  "lArm",
  "lFore",
  "rArm",
  "rFore",
  "lLeg",
  "lShin",
  "rLeg",
  "rShin",
  "lFoot",
  "rFoot",
] as const;

export type Joint = (typeof JOINTS)[number];
/** Three numbers: a joint's rotation in radians, or a root offset in meters. */
export type Vec3 = [number, number, number];

/** One sampled frame of a move: where every joint is. Reused in place by
 * poseAt so a doll allocates nothing per frame (see createPose). */
export type Pose = {
  /** Body offset in meters, added to the doll's root. */
  root: Vec3;
  joints: Record<Joint, Vec3>;
  /** Set for motion capture: already exact for the 3D doll, no extra groove. */
  captured: boolean;
  /** False for game clips: the doll holds the shape, no knee dip on the beat. */
  groove: boolean;
};

/** One keyframe of a move. */
type Key = {
  /** Seconds from the start of the clip; the first key sits at 0. */
  at: number;
  root?: Vec3;
  /** A joint left out of a key is at its rest angle (zero) at that key, not
   * held from the previous one, so keys only list what moves away from rest. */
  joints?: Partial<Record<Joint, Vec3>>;
};

/** A looped move: keys at times within `period`, sampled by poseAt. */
export type DanceMove = {
  id: DanceMoveId;
  label: string;
  /** Motion capture, retargeted (see mocap.ts). */
  captured?: boolean;
  /** Loop length in seconds. */
  period: number;
  keys: readonly Key[];
  /** Game clips set this false: no beat dip under a dive or an aim. */
  groove?: false;
  /**
   * A timed move for two (a kiss): sampled on the shared wall clock instead of
   * each doll's own, so both partners reach the same moment together.
   */
  synced?: true;
  /** Seconds of the loop when the eyes are closed (from, to). */
  shut?: readonly [number, number];
};

/** Every move id: the hand-keyed ones, then the motion-capture dances and
 * emotes from mocap.ts. */
export const DANCE_MOVE_IDS = [
  "groove",
  "hip-sway",
  "shimmy",
  "two-step",
  "body-roll",
  "hair-flip",
  "y2k-shuffle",
  "voguing",
  "twerk",
  "slow-dance",
  // poses for two (see together.ts), kept out of the solo picker
  "hug",
  "hold-hands",
  "forehead-kiss",
  "cheek-kiss",
  "kiss",
  "pass-joint",
  "take-joint",
  "piggyback-carry",
  "piggyback-ride",
  // game clips the player's doll plays in in-world games (see GAME_CLIP_IDS)
  "tuck",
  "dive-pencil",
  "dive-swan",
  "dive-backflip",
  "dive-twist",
  "stir",
  "chop",
  "aim-pistol",
  "aim-rifle",
  "hands-up",
  // motion capture (see mocap.ts)
  ...MOCAP_DANCE_IDS,
  ...MOCAP_EMOTE_IDS,
] as const;

/** One of DANCE_MOVE_IDS. */
export type DanceMoveId = (typeof DANCE_MOVE_IDS)[number];

// The rest value of any joint or root a key leaves out. Never written to.
const ZERO: Vec3 = [0, 0, 0];

/** A fresh rest pose with its own vectors, for poseAt to write into. */
export function createPose(): Pose {
  // one fresh vector per joint (the sampler writes into them); a literal keeps
  // the type checker verifying that every joint is present
  const z = (): Vec3 => [0, 0, 0];
  const joints: Record<Joint, Vec3> = {
    body: z(),
    head: z(),
    pony: z(),
    lArm: z(),
    lFore: z(),
    rArm: z(),
    rFore: z(),
    lLeg: z(),
    lShin: z(),
    rLeg: z(),
    rShin: z(),
    lFoot: z(),
    rFoot: z(),
  };
  return { root: [0, 0, 0], joints, captured: false, groove: true };
}

// The body joint tips the whole doll about a point low in the legs, so a lean
// (the kisses) also tips the legs back as far, to stand upright, and moves the
// root forward 0.71 m a radian to keep the soles where they stood (measured on
// the 3D doll in the doll lab's together shot).
const SOLES = 0.71;
/** The root of a lean of `a` radians, `shift` meters to the left. */
const planted = (a: number, shift = 0) => ({
  root: [shift, 0, SOLES * a] satisfies Vec3,
});
/**
 * The keys of one side of the joint pass (`pass-joint`, `take-joint`): `rows`
 * are [at, head x, head y, arm x, arm z, forearm x] of the hand with the
 * joint, `hand` the one that works; the other hangs.
 */
const passKeys = (
  hand: "l" | "r",
  rows: readonly (readonly [number, number, number, number, number, number])[],
): Key[] =>
  rows.map(([at, hx, hy, ax, az, fx]) => ({
    at,
    joints: {
      head: [hx, hy, 0],
      ...(hand === "r"
        ? {
            rArm: [ax, 0, az],
            rFore: [fx, 0, 0],
            lArm: [0.04, 0, 0.05],
            lFore: [-0.15, 0, 0],
          }
        : {
            lArm: [ax, 0, az],
            lFore: [fx, 0, 0],
            rArm: [-0.05, 0, -0.05],
            rFore: [-0.3, 0, 0],
          }),
    },
  }));

/** The body and legs of a lean of `a` radians (the legs tip with the body so
 * the doll stays upright over its feet; see `planted` for the root shift). */
const leanJoints = (a: number) => ({
  body: [a, 0, 0] satisfies Vec3,
  lLeg: [a, 0, 0] satisfies Vec3,
  rLeg: [a, 0, 0] satisfies Vec3,
});

// Each move is a short loop. Arm and leg values follow pose.ts: a positive z
// on an arm lifts it outward, a negative x on a leg bends it at the hip.
/** The hand-keyed moves: club dances, poses for two (together.ts) and the game
 * clips. Listed in the order of the ids above. */
export const DANCE_MOVES: readonly DanceMove[] = [
  {
    // the club default: weight from foot to foot on the beat, hips rolling
    // with it, arms loose at the sides and lifting a little on the off-beat
    id: "groove",
    label: "Groove",
    period: 2,
    keys: [
      {
        at: 0,
        joints: {
          body: [0.02, 0.12, 0.07],
          lLeg: [-0.08, 0, 0.03],
          rLeg: [0.04, 0, -0.06],
          lShin: [0.18, 0, 0],
          rShin: [0.02, 0, 0],
          lArm: [-0.25, 0, 0.05],
          rArm: [0.1, 0, -0.05],
          lFore: [-1.0, 0, 0.2],
          rFore: [-0.6, 0, -0.1],
          head: [0.04, -0.1, -0.06],
        },
      },
      {
        at: 0.5,
        joints: {
          body: [0.03, 0, 0],
          lArm: [-0.45, 0, 0.25],
          rArm: [-0.15, 0, -0.1],
          lFore: [-1.3, 0, 0.3],
          rFore: [-0.9, 0, -0.2],
          head: [-0.04, 0, 0],
        },
      },
      {
        at: 1,
        joints: {
          body: [0.02, -0.12, -0.07],
          lLeg: [0.04, 0, 0.06],
          rLeg: [-0.08, 0, -0.03],
          lShin: [0.02, 0, 0],
          rShin: [0.18, 0, 0],
          lArm: [0.1, 0, 0.05],
          rArm: [-0.25, 0, -0.05],
          lFore: [-0.6, 0, 0.1],
          rFore: [-1.0, 0, -0.2],
          head: [0.04, 0.1, 0.06],
        },
      },
      {
        at: 1.5,
        joints: {
          body: [0.03, 0, 0],
          lArm: [-0.15, 0, 0.1],
          rArm: [-0.45, 0, -0.25],
          lFore: [-0.9, 0, 0.2],
          rFore: [-1.3, 0, -0.3],
          head: [-0.04, 0, 0],
        },
      },
    ],
  },
  {
    // a slow figure-eight with the hips, hands drifting over them
    id: "hip-sway",
    label: "Hip sway",
    period: 2.4,
    keys: [
      {
        at: 0,
        root: [0.03, 0, 0],
        joints: {
          body: [0, 0.18, -0.1],
          lLeg: [0, 0, 0.08],
          rLeg: [-0.12, 0, -0.02],
          rShin: [0.25, 0, 0],
          lArm: [-0.3, 0, 0.1],
          rArm: [-0.2, 0, -0.15],
          lFore: [-1.1, 0, 0.6],
          rFore: [-0.5, 0, -0.2],
          head: [0.08, -0.15, 0.1],
        },
      },
      {
        at: 0.6,
        root: [0, -0.015, 0],
        joints: { body: [0.06, 0, 0], head: [0.1, 0, 0] },
      },
      {
        at: 1.2,
        root: [-0.03, 0, 0],
        joints: {
          body: [0, -0.18, 0.1],
          lLeg: [-0.12, 0, 0.02],
          rLeg: [0, 0, -0.08],
          lShin: [0.25, 0, 0],
          lArm: [-0.2, 0, 0.15],
          rArm: [-0.3, 0, -0.1],
          lFore: [-0.5, 0, 0.2],
          rFore: [-1.1, 0, -0.6],
          head: [0.08, 0.15, -0.1],
        },
      },
      {
        at: 1.8,
        root: [0, -0.015, 0],
        joints: { body: [0.06, 0, 0], head: [0.1, 0, 0] },
      },
    ],
  },
  {
    // shoulders shimmy fast while the hips keep a slow sway
    id: "shimmy",
    label: "Shimmy",
    period: 1,
    keys: [
      {
        at: 0,
        joints: {
          body: [0.08, 0.15, 0.04],
          lArm: [-0.55, 0, 0.12],
          rArm: [-0.55, 0, -0.12],
          lFore: [-1.4, 0, 0],
          rFore: [-1.4, 0, 0],
          lShin: [0.2, 0, 0],
          rShin: [0.2, 0, 0],
          head: [-0.05, -0.1, 0],
        },
      },
      {
        at: 0.25,
        joints: {
          body: [0.08, -0.15, -0.04],
          lArm: [-0.6, 0, 0.2],
          rArm: [-0.6, 0, -0.2],
          lFore: [-1.4, 0, 0],
          rFore: [-1.4, 0, 0],
          lShin: [0.2, 0, 0],
          rShin: [0.2, 0, 0],
          head: [-0.05, 0.1, 0],
        },
      },
      {
        at: 0.5,
        joints: {
          body: [0.08, 0.15, -0.04],
          lArm: [-0.55, 0, 0.12],
          rArm: [-0.55, 0, -0.12],
          lFore: [-1.4, 0, 0],
          rFore: [-1.4, 0, 0],
          lShin: [0.2, 0, 0],
          rShin: [0.2, 0, 0],
          head: [-0.05, -0.1, 0],
        },
      },
      {
        at: 0.75,
        joints: {
          body: [0.08, -0.15, 0.04],
          lArm: [-0.6, 0, 0.2],
          rArm: [-0.6, 0, -0.2],
          lFore: [-1.4, 0, 0],
          rFore: [-1.4, 0, 0],
          lShin: [0.2, 0, 0],
          rShin: [0.2, 0, 0],
          head: [-0.05, 0.1, 0],
        },
      },
    ],
  },
  {
    // a step side to side, dipping on each step, arms thrown up and out then
    // dropped between steps
    id: "two-step",
    label: "Two-step",
    period: 1,
    keys: [
      {
        at: 0,
        root: [0, -0.045, 0],
        joints: {
          body: [0, 0.25, 0.08],
          lLeg: [-0.25, 0, 0.06],
          rLeg: [0.1, 0, -0.06],
          lShin: [0.5, 0, 0],
          rShin: [0.4, 0, 0],
          lArm: [-0.4, 0, 2.3],
          rArm: [-0.4, 0, -2.3],
          lFore: [-0.5, 0, 0.5],
          rFore: [-0.5, 0, -0.5],
          head: [0.05, -0.2, 0.1],
        },
      },
      { at: 0.25, joints: { lArm: [-0.2, 0, 1.2], rArm: [-0.2, 0, -1.2] } },
      {
        at: 0.5,
        root: [0, -0.045, 0],
        joints: {
          body: [0, -0.25, -0.08],
          lLeg: [0.1, 0, 0.06],
          rLeg: [-0.25, 0, -0.06],
          lShin: [0.4, 0, 0],
          rShin: [0.5, 0, 0],
          lArm: [-0.4, 0, 2.3],
          rArm: [-0.4, 0, -2.3],
          lFore: [-0.5, 0, 0.5],
          rFore: [-0.5, 0, -0.5],
          head: [0.05, 0.2, -0.1],
        },
      },
      { at: 0.75, joints: { lArm: [-0.2, 0, 1.2], rArm: [-0.2, 0, -1.2] } },
    ],
  },
  {
    // a slow wave through the torso, one arm sweeping overhead at a time,
    // alternating sides
    id: "body-roll",
    label: "Body roll",
    period: 2.4,
    keys: [
      {
        at: 0,
        joints: {
          body: [0.06, 0, 0.12],
          lArm: [-1.8, 0, 2.2],
          rArm: [-0.3, 0, -0.25],
          head: [-0.1, 0, 0],
        },
      },
      {
        at: 0.8,
        joints: {
          body: [0.12, 0, 0],
          lArm: [-0.5, 0, 0.5],
          rArm: [-1.8, 0, -2.2],
        },
      },
      {
        at: 1.6,
        joints: {
          body: [0.06, 0, -0.12],
          lArm: [-0.3, 0, 0.25],
          rArm: [-1.8, 0, -2.2],
          head: [-0.1, 0, 0],
        },
      },
    ],
  },
  {
    // head dips forward and the ponytail swings, then both snap back and the
    // arms sweep up and out
    id: "hair-flip",
    label: "Hair flip",
    period: 1.2,
    keys: [
      {
        at: 0,
        joints: {
          head: [0.9, 0, 0],
          pony: [1.2, 0, 0],
          lArm: [-0.3, 0, 1.2],
          rArm: [-0.3, 0, -1.2],
        },
      },
      {
        at: 0.45,
        joints: {
          head: [-0.25, 0, 0],
          pony: [-0.5, 0, 0],
          lArm: [-0.3, 0, 1.2],
          rArm: [-0.3, 0, -1.2],
        },
      },
      { at: 0.7, joints: { lArm: [-0.8, 0, 2.6], rArm: [-0.8, 0, -2.6] } },
    ],
  },
  {
    // alternate toe taps with a small dip, one arm flung out at a time, the
    // forearms bent
    id: "y2k-shuffle",
    label: "Y2K shuffle",
    period: 0.8,
    keys: [
      {
        at: 0,
        root: [0, -0.02, 0],
        joints: {
          lFoot: [0.5, 0, 0],
          rFoot: [-0.2, 0, 0],
          lLeg: [-0.1, 0, 0.12],
          lArm: [-0.3, 0, 1.4],
          rArm: [-0.3, 0, -0.4],
          lFore: [-1.2, 0, 0],
          rFore: [-1.2, 0, 0],
        },
      },
      {
        at: 0.4,
        root: [0, -0.02, 0],
        joints: {
          lFoot: [-0.2, 0, 0],
          rFoot: [0.5, 0, 0],
          rLeg: [-0.1, 0, -0.12],
          lArm: [-0.3, 0, 0.4],
          rArm: [-0.3, 0, -1.4],
          lFore: [-1.2, 0, 0],
          rFore: [-1.2, 0, 0],
        },
      },
    ],
  },
  {
    // head and torso turn side to side while the arms frame the face, one
    // forearm angled out at a time
    id: "voguing",
    label: "Voguing",
    period: 1.6,
    keys: [
      {
        at: 0,
        joints: {
          head: [0, 0.6, 0],
          body: [0, 0.3, 0],
          lArm: [-1.5, 0, 0.3],
          rArm: [-0.2, 0, -0.4],
          lFore: [0, 0, 1.6],
          rFore: [-1.4, 0, 0],
        },
      },
      {
        at: 0.4,
        joints: {
          head: [-0.1, -0.5, 0],
          body: [0, -0.3, 0],
          lArm: [-0.2, 0, 2.6],
          rArm: [-1.5, 0, -0.3],
          lFore: [-1.4, 0, 0],
          rFore: [0, 0, -1.6],
        },
      },
      {
        at: 0.8,
        joints: {
          head: [0.1, 0, 0.2],
          body: [0.05, 0, 0],
          lArm: [-1.1, 0, 1.6],
          rArm: [-1.1, 0, -1.6],
          lFore: [0, 0, 0.8],
          rFore: [0, 0, -0.8],
        },
      },
    ],
  },
  {
    // knees bent and the torso tipped forward, a quick bounce (the root drops
    // and rises every half period)
    id: "twerk",
    label: "Twerk",
    period: 0.9,
    keys: [
      {
        at: 0,
        root: [0, -0.05, 0],
        joints: {
          body: [0.45, 0, 0],
          lLeg: [-0.6, 0, 0.1],
          rLeg: [-0.6, 0, -0.1],
          lShin: [0.9, 0, 0],
          rShin: [0.9, 0, 0],
          lArm: [-0.5, 0, 0.5],
          rArm: [-0.5, 0, -0.5],
          lFore: [-1.2, 0, 0],
          rFore: [-1.2, 0, 0],
          head: [-0.3, 0, 0],
        },
      },
      { at: 0.45, root: [0, 0, 0], joints: { body: [0.1, 0, 0] } },
    ],
  },
  {
    // arms held out in front as if round a partner, a slow sway over four
    // seconds (the two-player version is in together.ts)
    id: "slow-dance",
    label: "Slow dance",
    period: 4,
    keys: [
      {
        at: 0,
        root: [0, 0, 0.02],
        joints: {
          body: [0, 0.12, 0.05],
          head: [0.05, 0.15, 0.08],
          lArm: [-0.7, 0, 0.5],
          rArm: [-0.7, 0, -0.5],
          lFore: [-0.9, 0, 0.2],
          rFore: [-0.9, 0, -0.2],
        },
      },
      {
        at: 2,
        root: [0, 0, -0.02],
        joints: {
          body: [0, -0.12, -0.05],
          head: [0.05, -0.15, -0.08],
          lArm: [-0.7, 0, 0.5],
          rArm: [-0.7, 0, -0.5],
          lFore: [-0.9, 0, 0.2],
          rFore: [-0.9, 0, -0.2],
        },
      },
    ],
  },
  {
    // arms wrapped round the partner, cheek turned, a slow rock side to side.
    // Upright, chests touching (together.ts gap): a lean would push them
    // through each other, and the hands stop at the partner's shoulder blades.
    id: "hug",
    label: "Hug",
    period: 3,
    keys: [
      {
        at: 0,
        joints: {
          body: [0, 0.04, 0.03],
          head: [0.1, 0.35, 0.08],
          lArm: [-0.95, 0, 0.28],
          rArm: [-0.9, 0, -0.26],
          lFore: [-0.95, 0, 0.92],
          rFore: [-0.9, 0, -0.9],
        },
      },
      {
        at: 1.5,
        joints: {
          body: [0, -0.04, -0.03],
          head: [0.1, 0.3, 0.04],
          lArm: [-0.9, 0, 0.26],
          rArm: [-0.95, 0, -0.28],
          lFore: [-0.9, 0, 0.9],
          rFore: [-0.95, 0, -0.92],
        },
      },
    ],
  },
  {
    // side by side: the inside (right) hand reaches down for the partner's,
    // a little sway while you stand together
    id: "hold-hands",
    label: "Hold hands",
    period: 4,
    keys: [
      {
        at: 0,
        joints: {
          body: [0, -0.06, -0.02],
          head: [0, -0.25, -0.04],
          rArm: [-0.2, 0, -0.3],
          rFore: [-0.25, 0, 0],
          lArm: [0.05, 0, 0.05],
          lFore: [-0.15, 0, 0],
        },
      },
      {
        at: 2,
        joints: {
          body: [0, -0.02, 0.02],
          head: [0.03, -0.15, 0],
          rArm: [-0.2, 0, -0.32],
          rFore: [-0.25, 0, 0],
          lArm: [0, 0, 0.05],
          lFore: [-0.2, 0, 0],
        },
      },
    ],
  },
  {
    // both hands on the partner's shoulders, a lean in from the hips until the
    // foreheads touch, eyes closed, then an ease out. Unmirrored on the pair
    // clock like the kisses (together.ts), so both lean in together.
    id: "forehead-kiss",
    label: "Forehead kiss",
    period: 5,
    groove: false,
    synced: true,
    shut: [1.3, 3.1],
    keys: [
      {
        at: 0,
        ...planted(0.03),
        joints: {
          ...leanJoints(0.03),
          head: [0.05, 0, 0],
          lArm: [-0.2, 0, 0],
          rArm: [-0.2, 0, 0],
          lFore: [-1.85, 0, 0],
          rFore: [-1.85, 0, 0],
        },
      },
      {
        at: 0.9,
        ...planted(0.11),
        joints: {
          ...leanJoints(0.11),
          head: [0.3, 0, 0],
          lArm: [-0.2, 0, 0],
          rArm: [-0.2, 0, 0],
          lFore: [-1.85, 0, 0],
          rFore: [-1.85, 0, 0],
        },
      },
      {
        at: 1.3,
        ...planted(0.12),
        joints: {
          ...leanJoints(0.12),
          head: [0.35, 0, 0],
          lArm: [-0.2, 0, 0],
          rArm: [-0.2, 0, 0],
          lFore: [-1.85, 0, 0],
          rFore: [-1.85, 0, 0],
        },
      },
      {
        at: 3.1,
        ...planted(0.12),
        joints: {
          ...leanJoints(0.12),
          head: [0.35, 0, 0],
          lArm: [-0.2, 0, 0],
          rArm: [-0.2, 0, 0],
          lFore: [-1.85, 0, 0],
          rFore: [-1.85, 0, 0],
        },
      },
      {
        at: 3.8,
        ...planted(0.04),
        joints: {
          ...leanJoints(0.04),
          head: [0.1, 0, 0],
          lArm: [-0.2, 0, 0],
          rArm: [-0.2, 0, 0],
          lFore: [-1.85, 0, 0],
          rFore: [-1.85, 0, 0],
        },
      },
    ],
  },
  {
    // a greeting peck: the right hand on the partner's upper arm, a step to
    // the right and a lean in with the head turned left, so the cheeks meet,
    // eyes closed a moment, then back to standing close. Both play it
    // unmirrored (together.ts), so the two heads pass on the same side.
    id: "cheek-kiss",
    label: "Cheek kiss",
    period: 4,
    groove: false,
    synced: true,
    shut: [0.45, 1.25],
    keys: [
      {
        at: 0,
        ...planted(0.03),
        joints: {
          ...leanJoints(0.03),
          head: [0.02, 0, 0],
          rArm: [0.02, 0, -0.12],
          rFore: [-0.15, 0, 0],
          lArm: [-0.6, 0, 0.45],
          lFore: [-1.6, 0, 0],
        },
      },
      {
        at: 0.6,
        ...planted(0.11, -0.08),
        joints: {
          ...leanJoints(0.11),
          head: [0.04, 0.65, 0.14],
          rArm: [0.02, 0, -0.12],
          rFore: [-0.15, 0, 0],
          lArm: [-0.51, 0, 0.45],
          lFore: [-1.82, 0, 0],
        },
      },
      {
        at: 1.15,
        ...planted(0.12, -0.08),
        joints: {
          ...leanJoints(0.12),
          head: [0.05, 0.68, 0.15],
          rArm: [0.02, 0, -0.12],
          rFore: [-0.15, 0, 0],
          lArm: [-0.5, 0, 0.45],
          lFore: [-1.85, 0, 0],
        },
      },
      {
        at: 1.9,
        ...planted(0.04),
        joints: {
          ...leanJoints(0.04),
          head: [0.03, 0.06, -0.06],
          rArm: [0.02, 0, -0.12],
          rFore: [-0.15, 0, 0],
          lArm: [-0.59, 0, 0.45],
          lFore: [-1.63, 0, 0],
        },
      },
      {
        at: 3,
        ...planted(0.03),
        joints: {
          ...leanJoints(0.03),
          head: [0.04, -0.04, 0.03],
          rArm: [0.02, 0, -0.12],
          rFore: [-0.15, 0, 0],
          lArm: [-0.6, 0, 0.45],
          lFore: [-1.6, 0, 0],
        },
      },
    ],
  },
  {
    // a short, sweet kiss: the right hand on the partner's shoulder, a lean in with
    // the head tilted, a second and a half held with eyes closed, an ease out
    // and a linger close before the next. Unmirrored (together.ts), so the two
    // heads tilt opposite ways and the noses pass.
    id: "kiss",
    label: "Kiss",
    period: 6,
    groove: false,
    synced: true,
    shut: [0.65, 2.35],
    keys: [
      {
        at: 0,
        ...planted(0.03),
        joints: {
          ...leanJoints(0.03),
          head: [0.04, 0, 0.02],
          rArm: [-0.6, 0, -0.4],
          rFore: [-1.9, 0, 0],
          lArm: [0.02, 0, 0.12],
          lFore: [-0.15, 0, 0],
        },
      },
      {
        at: 0.8,
        ...planted(0.11),
        joints: {
          ...leanJoints(0.11),
          head: [0.02, 0.1, 0.25],
          rArm: [-0.51, 0, -0.4],
          rFore: [-2.12, 0, 0],
          lArm: [0.02, 0, 0.12],
          lFore: [-0.15, 0, 0],
        },
      },
      {
        at: 2.3,
        ...planted(0.12),
        joints: {
          ...leanJoints(0.12),
          head: [0.03, 0.12, 0.27],
          rArm: [-0.5, 0, -0.4],
          rFore: [-2.15, 0, 0],
          lArm: [0.02, 0, 0.12],
          lFore: [-0.15, 0, 0],
        },
      },
      {
        at: 3.1,
        ...planted(0.04),
        joints: {
          ...leanJoints(0.04),
          head: [0, 0.05, 0.06],
          rArm: [-0.59, 0, -0.4],
          rFore: [-1.93, 0, 0],
          lArm: [0.02, 0, 0.12],
          lFore: [-0.15, 0, 0],
        },
      },
      {
        at: 4.6,
        ...planted(0.03),
        joints: {
          ...leanJoints(0.03),
          head: [0.05, -0.05, 0.04],
          rArm: [-0.6, 0, -0.4],
          rFore: [-1.9, 0, 0],
          lArm: [0.02, 0, 0.12],
          lFore: [-0.15, 0, 0],
        },
      },
    ],
  },
  {
    // 18+ (Green Haze): side by side on the couch, the lead (the joint in the
    // right hand) draws on it, eyes closed, tips the head back to breathe
    // out, then holds it out to the partner on the right and lets go. Plays
    // on the pair clock with `take-joint`, which receives it at the same beat.
    id: "pass-joint",
    label: "Pass the joint",
    period: 8,
    groove: false,
    synced: true,
    shut: [1, 2.3],
    keys: passKeys("r", [
      [0, 0.03, 0, -0.3, -0.1, -0.5],
      [1, 0.06, 0, -0.6, -0.2, -2],
      [2.3, -0.3, 0, -0.6, -0.2, -2],
      [3.2, 0.02, -0.3, -0.35, -0.55, -0.7],
      [4, 0.02, -0.3, -0.35, -0.55, -0.7],
      [4.8, -0.1, -0.12, -0.3, -0.1, -0.5],
    ]),
  },
  {
    // the partner's side of `pass-joint`: they wait, take it from the lead's
    // hand with their left (inside) hand, draw on it eyes closed, tip the head
    // back to breathe out, and settle in.
    id: "take-joint",
    label: "Take the joint",
    period: 8,
    groove: false,
    synced: true,
    shut: [5, 6.3],
    keys: passKeys("l", [
      [0, 0.03, 0.15, 0.04, 0.05, -0.15],
      [2.8, 0.02, 0.3, -0.2, 0.45, -0.5],
      [3.6, 0.02, 0.3, -0.35, 0.55, -0.7],
      [5, 0.06, 0, -0.6, 0.2, -2],
      [6.3, -0.3, 0, -0.6, 0.2, -2],
      [7.3, 0.03, 0.15, 0.04, 0.05, -0.15],
    ]),
  },
  {
    // the carrier: a forward lean, arms hooked back under the rider's knees,
    // a little bounce as if hitching them up
    id: "piggyback-carry",
    label: "Piggyback carry",
    period: 2,
    keys: [
      {
        at: 0,
        joints: {
          body: [0.22, 0, 0],
          head: [-0.12, 0, 0],
          lArm: [0.35, 0, 0.4],
          rArm: [0.35, 0, -0.4],
          lFore: [-1.35, 0, 0],
          rFore: [-1.35, 0, 0],
          lLeg: [-0.12, 0, 0.04],
          rLeg: [-0.12, 0, -0.04],
          lShin: [0.22, 0, 0],
          rShin: [0.22, 0, 0],
        },
      },
      {
        at: 1,
        joints: {
          body: [0.26, 0, 0],
          head: [-0.08, 0, 0],
          lArm: [0.4, 0, 0.4],
          rArm: [0.4, 0, -0.4],
          lFore: [-1.4, 0, 0],
          rFore: [-1.4, 0, 0],
          lLeg: [-0.16, 0, 0.04],
          rLeg: [-0.16, 0, -0.04],
          lShin: [0.3, 0, 0],
          rShin: [0.3, 0, 0],
        },
      },
    ],
  },
  {
    // the rider, up on their back: legs round the carrier's waist, arms
    // down over the shoulders and crossed at the chest, cheek turned to theirs
    id: "piggyback-ride",
    label: "Piggyback ride",
    period: 2,
    keys: [
      {
        at: 0,
        joints: {
          body: [0.3, 0, 0],
          head: [0.08, 0.3, 0.05],
          lLeg: [-1.25, 0, 0.45],
          rLeg: [-1.25, 0, -0.45],
          lShin: [1.35, 0, 0],
          rShin: [1.35, 0, 0],
          lArm: [-0.4, 0, -0.05],
          rArm: [-0.4, 0, 0.05],
          lFore: [-1.6, 0, -0.6],
          rFore: [-1.6, 0, 0.6],
        },
      },
      {
        at: 1,
        joints: {
          body: [0.34, 0, 0],
          head: [0.1, 0.32, 0.05],
          lLeg: [-1.3, 0, 0.45],
          rLeg: [-1.3, 0, -0.45],
          lShin: [1.4, 0, 0],
          rShin: [1.4, 0, 0],
          lArm: [-0.45, 0, -0.05],
          rArm: [-0.45, 0, 0.05],
          lFore: [-1.6, 0, -0.6],
          rFore: [-1.6, 0, 0.6],
        },
      },
    ],
  },
  // ---- game clips: held shapes for in-world games, no beat dip ----
  {
    // knees hugged to the chest, chin down: the slide's tuck and a dive's ball
    id: "tuck",
    label: "Tuck",
    period: 1,
    groove: false,
    keys: [
      {
        at: 0,
        joints: {
          body: [0.45, 0, 0],
          head: [0.35, 0, 0],
          lLeg: [-2.35, 0, 0.08],
          rLeg: [-2.35, 0, -0.08],
          lShin: [2.5, 0, 0],
          rShin: [2.5, 0, 0],
          lArm: [-1.1, 0, 0.1],
          rArm: [-1.1, 0, -0.1],
          lFore: [-1.3, 0, 0],
          rFore: [-1.3, 0, 0],
          lFoot: [0.5, 0, 0],
          rFoot: [0.5, 0, 0],
        },
      },
      {
        at: 0.5,
        joints: {
          body: [0.5, 0, 0],
          head: [0.4, 0, 0],
          lLeg: [-2.4, 0, 0.08],
          rLeg: [-2.4, 0, -0.08],
          lShin: [2.55, 0, 0],
          rShin: [2.55, 0, 0],
          lArm: [-1.15, 0, 0.1],
          rArm: [-1.15, 0, -0.1],
          lFore: [-1.35, 0, 0],
          rFore: [-1.35, 0, 0],
          lFoot: [0.5, 0, 0],
          rFoot: [0.5, 0, 0],
        },
      },
    ],
  },
  {
    // feet first, straight as a pencil, arms pressed to the sides
    id: "dive-pencil",
    label: "Pencil dive",
    period: 1,
    groove: false,
    keys: [
      {
        at: 0,
        joints: {
          head: [-0.05, 0, 0],
          lArm: [0, 0, -0.12],
          rArm: [0, 0, 0.12],
          lLeg: [0, 0, -0.03],
          rLeg: [0, 0, 0.03],
          lFoot: [0.7, 0, 0],
          rFoot: [0.7, 0, 0],
        },
      },
    ],
  },
  {
    // arms spread like wings, back arched, legs long and toes pointed
    id: "dive-swan",
    label: "Swan dive",
    period: 1,
    groove: false,
    keys: [
      {
        at: 0,
        joints: {
          body: [-0.22, 0, 0],
          head: [-0.35, 0, 0],
          lArm: [-0.25, 0, 1.45],
          rArm: [-0.25, 0, -1.45],
          lFore: [-0.05, 0, 0],
          rFore: [-0.05, 0, 0],
          lLeg: [0.12, 0, 0],
          rLeg: [0.12, 0, 0],
          lFoot: [0.7, 0, 0],
          rFoot: [0.7, 0, 0],
        },
      },
    ],
  },
  {
    // a backflip's tight ball: shins grabbed, head thrown back into the turn
    id: "dive-backflip",
    label: "Backflip",
    period: 1,
    groove: false,
    keys: [
      {
        at: 0,
        joints: {
          body: [0.3, 0, 0],
          head: [-0.3, 0, 0],
          lLeg: [-2.4, 0, 0.12],
          rLeg: [-2.4, 0, -0.12],
          lShin: [2.5, 0, 0],
          rShin: [2.5, 0, 0],
          lArm: [-1.3, 0, 0.2],
          rArm: [-1.3, 0, -0.2],
          lFore: [-0.6, 0, 0],
          rFore: [-0.6, 0, 0],
          lFoot: [0.6, 0, 0],
          rFoot: [0.6, 0, 0],
        },
      },
    ],
  },
  {
    // a twist's spindle: arms straight overhead, the body turning, legs locked
    id: "dive-twist",
    label: "Twist",
    period: 1,
    groove: false,
    keys: [
      {
        at: 0,
        joints: {
          body: [0, 0.35, 0],
          head: [-0.1, 0.15, 0],
          lArm: [-2.95, 0, -0.1],
          rArm: [-2.95, 0, 0.1],
          lLeg: [0, 0, -0.04],
          rLeg: [0, 0, 0.04],
          lFoot: [0.7, 0, 0],
          rFoot: [0.7, 0, 0],
        },
      },
    ],
  },
  {
    // over the wok: the left hand holds the pan, the right stirs in circles
    id: "stir",
    label: "Stirring",
    period: 1.2,
    groove: false,
    keys: [0, 0.3, 0.6, 0.9].map((at, i) => {
      const a = (i / 4) * Math.PI * 2;
      return {
        at,
        joints: {
          body: [0.18, 0, 0],
          head: [0.4, 0, 0],
          lArm: [-0.55, 0, -0.1],
          lFore: [-1.1, 0, 0],
          rArm: [-0.75 + Math.sin(a) * 0.12, 0, 0.12 + Math.cos(a) * 0.1],
          rFore: [-1.2 + Math.cos(a) * 0.15, 0, 0],
        },
      } satisfies Key;
    }),
  },
  {
    // at the board: the right hand chops, the left steadies the food
    id: "chop",
    label: "Chopping",
    period: 0.5,
    groove: false,
    keys: [
      {
        at: 0,
        joints: {
          body: [0.2, 0, 0],
          head: [0.45, 0, 0],
          lArm: [-0.5, 0, -0.15],
          lFore: [-1.35, 0, 0],
          rArm: [-0.85, 0, 0.05],
          rFore: [-1.55, 0, 0],
        },
      },
      {
        at: 0.25,
        joints: {
          body: [0.22, 0, 0],
          head: [0.45, 0, 0],
          lArm: [-0.5, 0, -0.15],
          lFore: [-1.35, 0, 0],
          rArm: [-0.6, 0, 0.05],
          rFore: [-0.85, 0, 0],
        },
      },
    ],
  },
  {
    // a two-handed grip, arms out at eye level, feet in a steady stance
    id: "aim-pistol",
    label: "Aiming",
    period: 2,
    groove: false,
    keys: [
      {
        at: 0,
        joints: {
          head: [0.04, 0, 0],
          lArm: [-1.5, 0, -0.28],
          rArm: [-1.52, 0, 0.22],
          lFore: [-0.12, 0, 0],
          rFore: [-0.08, 0, 0],
          lLeg: [-0.18, 0, 0.06],
          rLeg: [0.12, 0, -0.06],
          lShin: [0.15, 0, 0],
        },
      },
      {
        at: 1,
        joints: {
          head: [0.05, 0, 0],
          lArm: [-1.48, 0, -0.27],
          rArm: [-1.5, 0, 0.21],
          lFore: [-0.12, 0, 0],
          rFore: [-0.08, 0, 0],
          lLeg: [-0.18, 0, 0.06],
          rLeg: [0.12, 0, -0.06],
          lShin: [0.15, 0, 0],
        },
      },
    ],
  },
  {
    // shouldered: both arms forward along the barrel, the right elbow in,
    // cheek down on the stock
    id: "aim-rifle",
    label: "Aiming",
    period: 2,
    groove: false,
    keys: [
      {
        at: 0,
        joints: {
          body: [0.04, 0.2, 0],
          head: [0.12, -0.15, 0.18],
          lArm: [-1.5, 0, -0.3],
          lFore: [-0.15, 0, 0],
          rArm: [-1.3, 0, 0.1],
          rFore: [-0.55, 0, 0],
          lLeg: [-0.2, 0, 0.08],
          rLeg: [0.12, 0, -0.08],
          lShin: [0.15, 0, 0],
        },
      },
      {
        at: 1,
        joints: {
          body: [0.04, 0.21, 0],
          head: [0.12, -0.15, 0.18],
          lArm: [-1.48, 0, -0.3],
          lFore: [-0.15, 0, 0],
          rArm: [-1.3, 0, 0.1],
          rFore: [-0.55, 0, 0],
          lLeg: [-0.2, 0, 0.08],
          rLeg: [0.12, 0, -0.08],
          lShin: [0.15, 0, 0],
        },
      },
    ],
  },
  {
    // surrender: upper arms out, forearms straight up, hands open beside the head, weight even
    id: "hands-up",
    label: "Hands up",
    period: 3,
    groove: false,
    keys: [
      {
        at: 0,
        joints: {
          head: [0.18, 0, 0],
          lArm: [-0.2, 0, -1.4],
          rArm: [-0.2, 0, 1.4],
          lFore: [-0.3, 0, -1.45],
          rFore: [-0.3, 0, 1.45],
        },
      },
      {
        at: 1.5,
        joints: {
          head: [0.2, 0, 0],
          lArm: [-0.18, 0, -1.44],
          rArm: [-0.18, 0, 1.44],
          lFore: [-0.28, 0, -1.5],
          rFore: [-0.28, 0, 1.5],
        },
      },
    ],
  },
];

// Motion capture: the clips are listed in mocap.ts and their keyframes are
// baked into the doll's animation file, which HumanDoll plays on the full
// skeleton. As moves here they carry no keys: the 13-joint pose code (the
// toon doll, and the 3D doll before the file loads) holds them still.
// The single rest key every captured move carries.
const STILL: readonly Key[] = [{ at: 0 }];

// The keyless DanceMove entry for a captured clip.
function capturedMove(c: MocapClip, id: DanceMoveId): DanceMove {
  return { id, label: c.label, period: c.period, keys: STILL, captured: true };
}

// in the order of DANCE_MOVE_IDS (every dance, then every emote), whatever
// order the packs list their clips in
const CAPTURED: readonly DanceMove[] = [
  ...MOCAP_DANCE_IDS,
  ...MOCAP_EMOTE_IDS,
].flatMap((id) => {
  const c = MOCAP_CLIPS.find((clip) => clip.id === id);
  return c && isMoveId(c.id) ? [capturedMove(c, c.id)] : [];
});

// Type guard: is `id` one of DANCE_MOVE_IDS?
function isMoveId(id: string): id is DanceMoveId {
  return DANCE_MOVE_IDS.some((m) => m === id);
}

/** The player's picked held pose per mood; "built" is the hand-made one. */
export type Holds = Record<"pose" | "sit", string>;
/** Every held pose starts as the hand-made one. */
export const DEFAULT_HOLDS: Holds = { pose: "built", sit: "built" };

/** The held-pose clips of one kind, for pickers. */
export function stillClipsOf(kind: "pose" | "sit" | "lay") {
  return MOCAP_CLIPS.filter((c) => c.kind === kind);
}

/** Every move: the hand-keyed ones, then the captured ones. */
export const ALL_DANCE_MOVES: readonly DanceMove[] = [
  ...DANCE_MOVES,
  ...CAPTURED,
];

/**
 * Clips the player's doll plays during in-world games (volleyball, diving,
 * karaoke, the cook-off, the target lanes, the farm, fishing, climbing,
 * throwing, interacting); never in the Dance picker.
 */
export const GAME_CLIP_IDS = [
  "dig",
  "spike",
  "sing",
  "tuck",
  "dive-pencil",
  "dive-swan",
  "dive-backflip",
  "dive-twist",
  "stir",
  "chop",
  "aim-pistol",
  "aim-rifle",
  "hands-up",
  "farm-plant",
  "farm-water",
  "farm-harvest",
  "climb",
  "throw",
  "fishing-cast",
  "fishing-idle",
  "interact",
  "pick-up",
] as const satisfies readonly DanceMoveId[];

/** One of the game clips. */
export type GameClipId = (typeof GAME_CLIP_IDS)[number];

// Ids kept out of the solo Dance picker: NPC and menu emotes, game clips and
// the poses for two.
const EMOTES: ReadonlySet<string> = new Set([
  ...MOCAP_EMOTE_IDS,
  ...GAME_CLIP_IDS,
  "hug",
  "hold-hands",
  "forehead-kiss",
  "cheek-kiss",
  "kiss",
  "pass-joint",
  "take-joint",
  "piggyback-carry",
  "piggyback-ride",
]);

/** The moves the player picks from: every dance, no NPC emotes or poses for two. */
export const PICKER_DANCE_MOVES: readonly DanceMove[] = ALL_DANCE_MOVES.filter(
  (m) => !EMOTES.has(m.id),
);

/**
 * The social emotes in the Dance panel's emote row (wave, bow, nod, shrug,
 * cheer...): the motion-capture emotes flagged `menu` in the catalog. They
 * play like a dance (the Dance mood, this move), looped.
 */
export const PICKER_EMOTES: readonly DanceMove[] = ALL_DANCE_MOVES.filter((m) =>
  MOCAP_CLIPS.some((c) => c.id === m.id && c.kind === "emote" && c.menu),
);

// Every move by id.
const BY_ID = new Map<string, DanceMove>(ALL_DANCE_MOVES.map((m) => [m.id, m]));

/** The move for `id`; throws for an id with no entry (the type prevents it,
 * but an id from the network is checked with isDanceMoveId first). */
export function danceMove(id: DanceMoveId): DanceMove {
  const move = BY_ID.get(id);
  if (!move) throw new Error(`unknown dance move: ${id}`);
  return move;
}

/** Whether a move has the eyes closed at `t` (seconds, any value, looped). */
export function eyesShut(move: DanceMove, t: number): boolean {
  if (!move.shut) return false;
  const local = ((t % move.period) + move.period) % move.period;
  return local >= move.shut[0] && local < move.shut[1];
}

/** Type guard for an id read from outside (the network, storage). */
export function isDanceMoveId(value: unknown): value is DanceMoveId {
  return typeof value === "string" && BY_ID.has(value);
}

// Four reusable vectors poseAt fills with the keys around a segment, so
// sampling allocates nothing (not reentrant: the sampler is synchronous).
const scratch: Vec3[] = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];

/** Cubic Hermite through b and c, with tangents from a and d (Catmull-Rom). */
function curve3(
  out: Vec3,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  u: number,
  ta: number,
  tb: number,
  tc: number,
  td: number,
) {
  const u2 = u * u;
  const u3 = u2 * u;
  const span = tc - tb;
  for (let k = 0; k < 3; k++) {
    // tangents scaled to this segment's length, so uneven key spacing flows
    const m0 = ((c[k] - a[k]) / (tc - ta)) * span;
    const m1 = ((d[k] - b[k]) / (td - tb)) * span;
    out[k] =
      (2 * u3 - 3 * u2 + 1) * b[k] +
      (u3 - 2 * u2 + u) * m0 +
      (-2 * u3 + 3 * u2) * c[k] +
      (u3 - u2) * m1;
  }
}

/**
 * Samples a move at time `t` (seconds, any value, looped) into `out`.
 * Motion flows through every key on a smooth curve rather than stopping at
 * each one. Writes in place so a doll reuses one pose per frame.
 */
export function poseAt(move: DanceMove, t: number, out = createPose()): Pose {
  const { keys, period } = move;
  out.captured = move.captured === true;
  out.groove = move.groove !== false;
  const n = keys.length;
  const local = ((t % period) + period) % period;
  let i = 0;
  while (i + 1 < n && keys[i + 1].at <= local) i += 1;
  // the four keys around this segment, wrapping the loop at both ends
  const key = (k: number) => keys[((k % n) + n) % n];
  const time = (k: number) => {
    const wraps = Math.floor(k / n);
    return keys[((k % n) + n) % n].at + wraps * period;
  };
  const [ta, tb, tc, td] = [time(i - 1), time(i), time(i + 1), time(i + 2)];
  const span = tc - tb;
  const u = span > 0 ? Math.min(1, Math.max(0, (local - tb) / span)) : 0;
  const [ka, kb, kc, kd] = [key(i - 1), key(i), key(i + 1), key(i + 2)];
  if (n === 1) {
    // a held pose: copy in place, so a posing doll allocates nothing
    const r = kb.root ?? ZERO;
    out.root[0] = r[0];
    out.root[1] = r[1];
    out.root[2] = r[2];
    for (const j of JOINTS) {
      const v = kb.joints?.[j] ?? ZERO;
      const o = out.joints[j];
      o[0] = v[0];
      o[1] = v[1];
      o[2] = v[2];
    }
    return out;
  }
  const [a, b, c, d] = scratch;
  // Copies one joint's (or, for null, the root's) value in key `k` into `into`.
  const pick = (k: Key, j: Joint | null, into: Vec3) => {
    const v = (j ? k.joints?.[j] : k.root) ?? ZERO;
    into[0] = v[0];
    into[1] = v[1];
    into[2] = v[2];
    return into;
  };
  curve3(
    out.root,
    pick(ka, null, a),
    pick(kb, null, b),
    pick(kc, null, c),
    pick(kd, null, d),
    u,
    ta,
    tb,
    tc,
    td,
  );
  for (const j of JOINTS) {
    curve3(
      out.joints[j],
      pick(ka, j, a),
      pick(kb, j, b),
      pick(kc, j, c),
      pick(kd, j, d),
      u,
      ta,
      tb,
      tc,
      td,
    );
  }
  return out;
}
