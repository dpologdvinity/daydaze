// Pauses single-player police pursuit while a blocking UI dialog is open,
// keeping pursuit timers and cooldowns from jumping across the paused span.

/** Matches modal dialogs while ignoring non-modal hints and closed native dialogs. */
export const BLOCKING_DIALOG_SELECTOR =
  '[role="dialog"]:not(dialog):not([aria-modal="false"]), dialog[open]:not([aria-modal="false"])';

/**
 * One frame's inputs: timestamps and the cap `maxDtMs` in ms, plus whether the
 * scene is ready, the tab hidden, the session online, and a blocking dialog
 * open.
 */
export interface PursuitTickInput {
  previous: number;
  now: number;
  maxDtMs: number;
  ready: boolean;
  hidden: boolean;
  online: boolean;
  dialogOpen: boolean;
}

/**
 * Either run with a capped `dt` (ms), or skip the tick; `resetCapture` asks the
 * caller to drop capture progress and `pauseMs` is time to shift pursuit timers
 * by.
 */
export type PursuitTickGate =
  | { run: true; previous: number; dt: number }
  | { run: false; previous: number; resetCapture: boolean; pauseMs: number };

/** Whether a blocking dialog is currently mounted in the given document. */
export function hasBlockingDialog(
  doc: Pick<Document, "querySelector">,
): boolean {
  return doc.querySelector(BLOCKING_DIALOG_SELECTOR) !== null;
}

/**
 * Decide whether a pursuit tick should advance, or pause without losing state.
 * While the scene is not ready or the tab is hidden the tick is skipped and
 * capture progress resets. An open dialog pauses only offline play (`pauseMs`
 * is the elapsed time to shift timers by); online the world keeps running.
 */
export function gatePursuitTick(input: PursuitTickInput): PursuitTickGate {
  const elapsed = Math.max(0, input.now - input.previous);
  const pauseMs = !input.online && input.dialogOpen ? elapsed : 0;
  if (!input.ready || input.hidden) {
    return { run: false, previous: input.now, resetCapture: true, pauseMs };
  }
  if (!input.online && input.dialogOpen) {
    return {
      run: false,
      previous: input.now,
      resetCapture: false,
      pauseMs,
    };
  }
  return {
    run: true,
    previous: input.now,
    dt: Math.min(input.maxDtMs, elapsed),
  };
}
