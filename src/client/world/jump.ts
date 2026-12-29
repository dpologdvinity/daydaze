// The player's jump: Space plays a baked jump clip on her doll (`jump` standing,
// `jump-run` walking/running, `jump-sprint` sprinting) and tells the room so
// others see it too (peerAction's "jump"). Standing Space jumps cancel when she
// walks off; moving jumps play through. Active room minigames call
// `claimSpace()` so Space keeps driving them instead of jumping. In 3D areas
// (city, apartment), `stepWalker3D` drives the vertical jump/climb physics.

import { clipOf } from "../../game/dance/clips.ts";

/** The baked jump clips: standing, moving, and sprinting. */
export type JumpClipId = "jump" | "jump-run" | "jump-sprint";

/** What canTriggerJump needs to know about a keypress and the player's state. */
export type JumpGateInput = {
  isJumpKey: boolean;
  repeat: boolean;
  modified: boolean;
  spaceClaimed: boolean;
  inVehicle: boolean;
  targetIgnored: boolean;
  seatedOrRiding: boolean;
  afloat: boolean;
  alreadyJumping: boolean;
};

/** How long a standing jump lasts, seconds: the clip's own length. */
export const JUMP_SECONDS = clipOf("jump")?.period ?? 2.4;

/** True when `id` is any of the player's baked jump clips. */
export function isJumpClip(id: string | undefined): id is JumpClipId {
  return id === "jump" || id === "jump-run" || id === "jump-sprint";
}

/** Picks the jump clip matching current movement. */
export function jumpClipFor(
  moving: boolean,
  runMode: "walk" | "run" | "sprint",
): JumpClipId {
  if (!moving) return "jump";
  return runMode === "sprint" ? "jump-sprint" : "jump-run";
}

/** Pure gate deciding whether a keypress may trigger a world jump. */
export function canTriggerJump(input: JumpGateInput): boolean {
  if (!input.isJumpKey || input.repeat || input.modified) return false;
  if (input.spaceClaimed || input.inVehicle || input.targetIgnored)
    return false;
  if (input.seatedOrRiding || input.afloat || input.alreadyJumping)
    return false;
  return true;
}

/** When the current jump ends (ms timestamp; 0 = none), whether walking cancels it, and how many minigames own Space. */
let until = 0;
let cancelOnMove = true;
let spaceClaimers = 0;

/** Marks Space as owned by an active minigame until the returned cleanup runs. */
export function claimSpace(): () => void {
  spaceClaimers += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    spaceClaimers = Math.max(0, spaceClaimers - 1);
  };
}

/** Whether an active minigame currently owns Space. */
export function spaceClaimed(): boolean {
  return spaceClaimers > 0;
}

/** Starts a jump at `now` (ms), lasting for `clipId`'s baked duration. */
export function startJump(
  now: number,
  stopOnMove = true,
  clipId: JumpClipId = "jump",
): void {
  const seconds = clipOf(clipId)?.period ?? JUMP_SECONDS;
  until = now + seconds * 1000;
  cancelOnMove = stopOnMove;
}

/** Ends the jump early (when walking off a standing jump, or forced). */
export function endJump(onlyIfCancelable = false): void {
  if (onlyIfCancelable && !cancelOnMove) return;
  until = 0;
}

/** Whether a jump is still going at `now` (ms). */
export function jumping(now: number): boolean {
  return now < until;
}
