// The player's jump: Space in the city (standing) or Q / / anywhere plays the
// baked jump clip on her doll and tells the room, so others see it too
// (peerAction's "jump"). Standing Space jumps cancel when she walks off.
// No physics: the clip carries the height.

import { clipOf } from "../../game/dance/clips.ts";

/** How long a jump lasts, seconds: the clip's own length. */
export const JUMP_SECONDS = clipOf("jump")?.period ?? 2.4;

let until = 0;
let cancelOnMove = true;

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
