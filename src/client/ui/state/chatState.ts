// The chat bar's collapse rule, pure so the Node test runner covers it. On a
// phone the bar is a 44 px speech button; tapping it opens the input, and
// sending a message or pressing Escape closes it again. On a desktop the bar
// is always open and none of these events change anything. Used by
// `../panels/ChatBar.tsx`.

/** What the chat bar is showing: the speech button, or the input. */
export type ChatPhase = "collapsed" | "open";

/** What happened to the bar. */
export type ChatEvent =
  /** the speech button was tapped */
  | "tap"
  /** a non-empty message was sent */
  | "sent"
  /** Enter or Say with nothing typed */
  | "empty"
  /** Escape in the input, or focus leaving an empty input (ChatBar sends this for both) */
  | "escape";

/** The next phase. An empty send leaves the input open for typing. */
export function nextChatPhase(
  phase: ChatPhase,
  event: ChatEvent,
  phone: boolean,
): ChatPhase {
  if (!phone) return "open";
  switch (event) {
    case "tap":
      return "open";
    case "sent":
    case "escape":
      return "collapsed";
    case "empty":
      return phase;
  }
}

/** The phase to show: always open off a phone, else the one the machine holds. */
export function shownChatPhase(phase: ChatPhase, phone: boolean): ChatPhase {
  return phone ? phase : "open";
}
