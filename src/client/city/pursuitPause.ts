// Pauses single-player police pursuit while a blocking UI dialog is open,
// keeping pursuit timers and cooldowns from jumping across the paused span.

/** Matches modal dialogs while ignoring non-modal HUD hints like onboarding. */
export const BLOCKING_DIALOG_SELECTOR =
  '[role="dialog"]:not([aria-modal="false"]), dialog[open]';

export interface PursuitTickInput {
  previous: number;
  now: number;
  maxDtMs: number;
  ready: boolean;
  hidden: boolean;
  online: boolean;
  dialogOpen: boolean;
}

export type PursuitTickGate =
  | { run: true; previous: number; dt: number }
  | { run: false; previous: number; resetCapture: boolean; pauseMs: number };

/** Whether a blocking dialog is currently mounted in the given document. */
export function hasBlockingDialog(
  doc: Pick<Document, "querySelector">,
): boolean {
  return doc.querySelector(BLOCKING_DIALOG_SELECTOR) !== null;
}

/** Decide whether a pursuit tick should advance, or pause without losing state. */
export function gatePursuitTick(input: PursuitTickInput): PursuitTickGate {
  const elapsed = Math.max(0, input.now - input.previous);
  if (!input.ready || input.hidden) {
    return { run: false, previous: input.now, resetCapture: true, pauseMs: 0 };
  }
  if (!input.online && input.dialogOpen) {
    return {
      run: false,
      previous: input.now,
      resetCapture: false,
      pauseMs: elapsed,
    };
  }
  return {
    run: true,
    previous: input.now,
    dt: Math.min(input.maxDtMs, elapsed),
  };
}
