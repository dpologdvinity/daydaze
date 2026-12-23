// The player's jump: Space plays the baked jump clip on her doll and tells
// the room, so others see it too (peerAction's "jump"). Standing Space jumps
// cancel when she walks off; moving jumps play through. Active room minigames
// call `claimSpace()` so Space keeps driving them instead of jumping.

import { clipOf } from "../../game/dance/clips.ts";

/** How long a jump lasts, seconds: the clip's own length. */
export const JUMP_SECONDS = clipOf("jump")?.period ?? 2.4;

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

/** Starts a jump at `now` (ms). */
export function startJump(now: number, stopOnMove = true): void {
  until = now + JUMP_SECONDS * 1000;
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
