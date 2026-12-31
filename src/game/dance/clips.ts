// Which baked clip a doll plays, frame by frame. The 3D doll plays Mixamo
// clips baked onto its full skeleton (art/doll/blender/mocap.py, listed in
// mocap.ts): walks, idles, dances, emotes and held poses. A few things are
// still hand-made 13-joint poses (pose.ts): the built dances and the poses
// for two, the built hip-pop pose, and everything until the clip file has
// loaded. `pickClip` says which: a clip and how to play it, or null for the
// built pose. Pure.

import type { CoupleRole } from "./couple.ts";
import { MOCAP_CLIPS } from "./mocap.ts";
import type { MocapClip, MocapPack } from "./mocapTypes.ts";
import { bodyIdle, idlePlan, seatPlan } from "./idlePlan.ts";
import type { Body } from "../effects/substances.ts";
import { RUN_CLIP, needsRun, runRate, walkRate } from "./stride.ts";
import type { Mood } from "../avatar/look.ts";
import type { Gait } from "../avatar/gaits.ts";

// Every baked clip by id, for O(1) lookups.
const BY_ID: ReadonlyMap<string, MocapClip> = new Map(
  MOCAP_CLIPS.map((c) => [c.id, c]),
);

/**
 * How much farther the man's stride carries him than the woman's on the
 * same clip (his longer legs): the catalog's walk speeds are measured on
 * hers, and the bake measures his 1.0865 times faster on every walk.
 */
export const MAN_STRIDE = 1.0865;

/** A gait clip's natural ground speed, m/s, on the woman's or the man's
 * doll; undefined for a clip with no measured pace. */
export function naturalPace(
  walk: string | undefined,
  man: boolean,
): number | undefined {
  const speed = clipOf(walk)?.speed;
  return speed === undefined ? undefined : speed * (man ? MAN_STRIDE : 1);
}

/** A baked clip by id, if there is one. */
export const clipOf = (id: string | undefined): MocapClip | undefined =>
  id === undefined ? undefined : BY_ID.get(id);

// The ids of every clip whose kind is one of `kinds`, in table order.
const idsOf = (...kinds: MocapClip["kind"][]) =>
  MOCAP_CLIPS.filter((c) => kinds.includes(c.kind)).map((c) => c.id);

/** Standing idles; the first is the player's, NPCs pick one by seed. */
export const IDLE_CLIPS: readonly string[] = idsOf("idle");

/** Where a seated doll with no held pose of her own sits. */
export const SEAT_CLIP = idsOf("seat")[0] ?? "";

/** The clip an isolated portrait or lineup must finish loading before capture:
 * the seat loop when seated, the gait when walking, else her held `pose`. */
export function captureClipFor(
  gait: Gait,
  walking: boolean,
  pose: string | undefined,
) {
  return clipOf(gait.seated ? SEAT_CLIP : walking ? gait.clip : pose);
}

/** An afloat doll's strokes while she moves, and her tread when she stops. */
/** Looped stroke while she moves. */
export const SWIM_CLIP = "swim-front";
/** Looped tread once she stops. */
export const TREAD_CLIP = "swim-tread";

/** The Lean mood: an elbow on the bar. */
export const LEAN_CLIP = "pose-lean";

/** A doll's idle loop picked by seed (any integer, negatives wrap): the
 * plain table pick, used where idlePlan's timed variety is not wanted. */
export function idleFor(seed: number): string {
  const n = IDLE_CLIPS.length;
  return IDLE_CLIPS[((Math.floor(seed) % n) + n) % n] ?? "";
}

/** What a doll is doing this frame, as pickClip needs it. */
export type DollState = {
  /** The core clip file has loaded; until then everything is the built pose. */
  loaded: boolean;
  /** The other clip files loaded so far (a clip in an unloaded pack plays
   * its fallback, and the play names the pack it needs). */
  packs?: ReadonlySet<MocapPack> | undefined;
  /** The player's own doll: she breathes first and fidgets now and then. */
  own?: boolean | undefined;
  /** Which idle slot she is in (idlePlan.ts); 0 when standing has just begun. */
  slot?: number | undefined;
  /** Seconds into that slot. */
  into?: number | undefined;
  /** How a substance has her stand (effects/substances.ts), or null sober:
   * it swaps her standing idles for its loops and tics. */
  body?: Body | null | undefined;
  /** Ground speed, m/s; above a crawl she walks. */
  speed: number;
  /** Her gait's walk clip (gaits.ts). */
  walk: string | undefined;
  mood: Mood;
  /** A held pose for the pose and sit moods (a clip id, or "built"). */
  hold: string | undefined;
  /** The dance mood's move. */
  dance: string;
  couple: CoupleRole | undefined;
  seed: number;
  /** In the sea, out of her depth: she strokes or treads whatever her mood. */
  afloat?: boolean | undefined;
  /** She rides a wheelchair: she sits whether she rolls or waits. */
  seated?: boolean | undefined;
  /** A bag hangs in her hand: she stands calmly, arms down (idlePlan). */
  carrying?: boolean | undefined;
};

/** A clip to play: `rate` scales its speed; `offset` (seconds) shifts its
 * start, so a follow dances half a loop behind the lead. `need` names a clip
 * file the doll wants that has not loaded: then `id` is "" (the built pose),
 * and the doll should start fetching the pack. */
export type Play = {
  id: string;
  rate: number;
  offset: number;
  need?: MocapPack;
};

/** Below this ground speed (m/s) a doll stands. */
export const MOVING = 0.05;

/**
 * The clip a doll plays, or null for the built 13-joint pose (pose.ts).
 * A walking doll plays her gait at a rate matched to the ground; a seated
 * one her held sit (or the seat's loop); a posing one her held pose; a
 * dancer a captured move (a follow half a loop behind, unmirrored); an idle
 * one her seed's idle. Built moves, poses for two and the built hip-pop stay
 * built.
 */
export function pickClip(s: DollState): Play | null {
  if (!s.loaded) return null;
  // a clip in a pack that has not loaded plays `fallback` (a core clip) or,
  // with none, the built pose; either way the play names the pack it needs
  const play = (
    id: string,
    rate = 1,
    offset = 0,
    fallback = "",
  ): Play | null => {
    const clip = clipOf(id);
    if (!clip) return null;
    if (clip.pack === "core" || s.packs?.has(clip.pack))
      return { id, rate, offset };
    return { id: fallback, rate: 1, offset: 0, need: clip.pack };
  };
  if (s.afloat) return play(s.speed > MOVING ? SWIM_CLIP : TREAD_CLIP);
  // a wheelchair user rolls along sitting: no stride, whatever her mood
  if (s.seated) return play(SEAT_CLIP);
  // resting sick / passed out: loop the laying cough clip (falls back while moves loads)
  if (s.hold === "lay-cough-mild" || s.hold === "lay-cough-severe")
    return play(s.hold, 1, 0, "idle-breathing");
  if (s.speed > MOVING) {
    const walk = clipOf(s.walk);
    if (walk?.kind !== "walk") return null;
    // a walk clip that can't keep up with the ground hands over to the jog
    const jog = clipOf(RUN_CLIP);
    if (jog?.speed && walk.id !== jog.id && needsRun(s.speed, walk.speed ?? 0))
      return play(jog.id, runRate(s.speed, jog.speed));
    return play(
      walk.id,
      walk.id === RUN_CLIP
        ? runRate(s.speed, walk.speed ?? 0)
        : walkRate(s.speed, walk.speed ?? 0),
    );
  }
  const hold = clipOf(s.hold);
  switch (s.mood) {
    case "sit":
      // a seat loop (typing, a seated clap) falls back to the plain sit while its pack loads
      return hold && (hold.kind === "sit" || hold.kind === "lay")
        ? play(hold.id)
        : hold?.kind === "seat"
          ? play(hold.id, 1, 0, SEAT_CLIP)
          : play(
              seatPlan(s.seed, s.slot ?? 0, s.own === true),
              1,
              0,
              SEAT_CLIP,
            );
    case "pose":
      return hold?.kind === "pose" ? play(hold.id) : null;
    case "lean":
      return play(LEAN_CLIP);
    case "dance": {
      const move = clipOf(s.dance);
      if (!move || (move.kind !== "dance" && move.kind !== "emote"))
        return null;
      return play(move.id, 1, s.couple === "follow" ? move.period / 2 : 0);
    }
    default: {
      // a clip's length in seconds, or 0 while its pack hasn't loaded
      const ready = (id: string) => {
        const c = clipOf(id);
        return c && (c.pack === "core" || s.packs?.has(c.pack)) ? c.period : 0;
      };
      if (s.body)
        return play(
          bodyIdle(s.body, s.seed, s.slot ?? 0, s.into ?? 0, ready),
          s.body.rate,
          0,
          "idle-breathing",
        );
      return play(
        idlePlan(
          s.seed,
          s.slot ?? 0,
          s.own === true,
          !!s.packs?.has("social"),
          s.into ?? 0,
          ready,
          s.carrying === true,
        ),
        1,
        0,
        "idle-breathing",
      );
    }
  }
}
