// The (by default right) hand's grip on a carried bag (art/doll/blender/carried.py hangs
// the bag in the hand; gripOf in src/game/avatar/wardrobe.ts says how it is held).
// The clips leave the fingers at rest, so a bag would float by an open hand:
// each frame after the mixer, hold() closes the fingers round a handle or
// lays them flat on a clutch, and release() hands back the clip's pose
// before the next update (the mixer writes a bone only when its value
// changes, so the grip must never stay in a bone the clip still owns).
//
// The bend is worked out once from the skeleton at rest, so it fits both
// dolls' rigs: each joint turns about the axis that carries its finger
// toward the palm (the side the thumb sits on). Used by `HumanDoll.tsx`.

import * as THREE from "three";
import type { Grip } from "../../../game/avatar/wardrobe.ts";

/** The four fingers by their Mixamo bone name; each bends at joints 1 to 3. */
const FINGERS = ["Index", "Middle", "Ring", "Pinky"] as const;

/** Degrees each joint (knuckle to tip) bends for each grip. */
const BEND: Record<Grip, { fingers: number[]; thumb: number[] }> = {
  // a closed fist round a strap
  handle: { fingers: [60, 75, 45], thumb: [15, 30, 25] },
  // fingers along the clutch's face, the tips just hooked over
  clutch: { fingers: [12, 15, 10], thumb: [5, 20, 15] },
};

/**
 * Closes one hand's fingers on a carried bag. Inert (hold/release do
 * nothing) when the rig lacks the wrist, finger or thumb bones it measures.
 * `hold` must run after the mixer each frame and `release` before the next
 * mixer update, so the clip's pose is never overwritten for good.
 */
export class HandGrip {
  /** The finger and thumb bones that bend, in chain order (parallel to `held` and `kept`). */
  private readonly bones: THREE.Bone[] = [];
  /** Each bone's held rotation, by grip. */
  private readonly held: Record<Grip, THREE.Quaternion[]> = {
    handle: [],
    clutch: [],
  };
  /** What the clip left in each bone before hold() took over. */
  private readonly kept: THREE.Quaternion[] = [];
  /** True between `hold` and `release`, so `kept` is captured once per grip. */
  private holding = false;

  /** `bones`: the doll's bones by name, at rest, world matrices current. `side`
   * picks which hand (the right by default). */
  constructor(
    bones: ReadonlyMap<string, THREE.Bone>,
    side: "Left" | "Right" = "Right",
  ) {
    const hand = `mixamorig${side}Hand`;
    const at = (name: string) =>
      bones.get(hand + name)?.getWorldPosition(new THREE.Vector3()) ?? null;
    const wrist = at("");
    const index = at("Index1");
    const pinky = at("Pinky1");
    const thumb = at("Thumb2");
    if (!wrist || !index || !pinky || !thumb) return;
    const knuckles = new THREE.Vector3();
    for (const f of FINGERS) knuckles.add(at(`${f}1`) ?? wrist);
    knuckles.divideScalar(FINGERS.length);
    // the palm faces the way the fingers curl: the thumb's side
    const down = knuckles.clone().sub(wrist);
    const palm = down.clone().cross(pinky.clone().sub(index)).normalize();
    if (palm.dot(thumb.clone().sub(wrist)) < 0) palm.negate();
    const chains = [
      ...FINGERS.map((f) => ({ name: f, thumb: false })),
      { name: "Thumb", thumb: true },
    ];
    for (const { name, thumb: isThumb } of chains)
      for (const j of [1, 2, 3]) {
        const bone = bones.get(`${hand}${name}${j}`);
        const from = at(`${name}${j}`);
        // the rig has no fingertip bone: the last joint runs on the way the
        // one before it points
        const to = at(`${name}${j + 1}`);
        const back = to ? null : at(`${name}${j - 1}`);
        if (!bone || !from || (!to && !back)) continue;
        const along = to ? to.sub(from) : from.clone().sub(back ?? from);
        const axis = along.cross(palm).normalize();
        // into the bone's own frame: its rest rotation is turned after
        axis.applyQuaternion(
          bone.getWorldQuaternion(new THREE.Quaternion()).invert(),
        );
        this.bones.push(bone);
        this.kept.push(bone.quaternion.clone());
        for (const grip of ["handle", "clutch"] as const) {
          const bend = BEND[grip][isThumb ? "thumb" : "fingers"][j - 1] ?? 0;
          this.held[grip].push(
            bone.quaternion
              .clone()
              .multiply(
                new THREE.Quaternion().setFromAxisAngle(
                  axis,
                  THREE.MathUtils.degToRad(bend),
                ),
              ),
          );
        }
      }
  }

  /** Close the hand for `grip` (each call re-applies it), keeping the clip's pose to give back. */
  hold(grip: Grip): void {
    const held = this.held[grip];
    for (let i = 0; i < this.bones.length; i++) {
      const bone = this.bones[i];
      const target = held[i];
      const kept = this.kept[i];
      if (!bone || !target || !kept) continue;
      if (!this.holding) kept.copy(bone.quaternion);
      bone.quaternion.copy(target);
    }
    this.holding = true;
  }

  /** Give the fingers back the pose hold() found (before the mixer runs). */
  release(): void {
    if (!this.holding) return;
    for (let i = 0; i < this.bones.length; i++) {
      const kept = this.kept[i];
      if (kept) this.bones[i]?.quaternion.copy(kept);
    }
    this.holding = false;
  }
}
