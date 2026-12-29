// The chat input at the bottom of the screen. Trims the message, ignores empty
// ones and caps length at 120 characters; what happens to the text (bubble,
// network) is up to onSay. The form draws itself into the dock's chat slot
// (the Overlay hands it over with `holdChatSlot`, at the right end of the mood
// control) so the two read as one bar. On a phone it collapses to a 44 px
// speech button: a tap opens the input over the action bar, and Enter or Say
// sends and collapses it again (the rule is in `../state/chatState.ts`).
// Mounted by `App.tsx`, whose `onSay` shows the bubble and sends it online.

import {
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { createStore } from "../../rooms/shared/store.ts";
import {
  nextChatPhase,
  shownChatPhase,
  type ChatEvent,
} from "../state/chatState.ts";
import { Button, usePhoneLayout } from "../kit/index.ts";
import {
  playPhoneCue,
  preloadPhoneSounds,
} from "../../../audio/phoneSounds.ts";

/** Longest message, in characters, enforced by the input's `maxLength`. */
const MAX_LENGTH = 120;

/** The element in the dock that holds the chat bar: the Overlay sets it from
 * a ref, and clears it on unmount. */
const chatSlot = createStore<{ el: HTMLElement | null }>({ el: null });

/** A ref callback for the slot element. A stable function, so React calls it
 * only on mount and unmount and the form is not rebuilt on every render. */
export const holdChatSlot = (el: HTMLElement | null): void =>
  chatSlot.set({ el });

/** A speech bubble, drawn like the other 20 px line icons. */
function SpeechIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
    </svg>
  );
}

/**
 * Chat input: `onSay` receives the trimmed, non-empty text. Renders nothing
 * until the dock's chat slot exists (see `holdChatSlot`).
 */
export function ChatBar({ onSay }: { onSay: (text: string) => void }) {
  const [text, setText] = useState("");
  // The phone phase the machine holds; off a phone `shownChatPhase` ignores it and the bar is always open.
  const [held, setHeld] = useState<"collapsed" | "open">("collapsed");
  const input = useRef<HTMLInputElement>(null);
  const phone = usePhoneLayout();
  const phase = shownChatPhase(held, phone);
  const { el: slot } = chatSlot.use();
  // a tap on the speech button opens the input: put the cursor in it
  useLayoutEffect(() => {
    if (phone && phase === "open") input.current?.focus();
  }, [phone, phase]);
  // Feeds an event to the pure collapse rule in chatState.ts.
  const step = (event: ChatEvent) =>
    setHeld((was) => nextChatPhase(was, event, phone));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const said = text.trim();
    // an empty send keeps the input open (see nextChatPhase)
    if (!said) return step("empty");
    playPhoneCue("message-sent");
    onSay(said);
    setText("");
    step("sent");
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") step("escape");
  };
  // tapping away with nothing typed folds the input back up, off the action bar
  const onBlur = (e: FocusEvent<HTMLFormElement>) => {
    if (!text && !e.currentTarget.contains(e.relatedTarget)) step("escape");
  };
  if (!slot) return null;
  return createPortal(
    phase === "collapsed" ? (
      <Button
        variant="icon"
        className="chat-open"
        aria-label="Chat"
        onClick={() => {
          preloadPhoneSounds();
          step("tap");
        }}
      >
        <SpeechIcon />
      </Button>
    ) : (
      <form
        className="chat"
        data-phase={phase}
        onSubmit={submit}
        onBlur={onBlur}
      >
        <label className="sr-only" htmlFor="chat-input">
          Chat message
        </label>
        <input
          ref={input}
          id="chat-input"
          value={text}
          maxLength={MAX_LENGTH}
          autoComplete="off"
          placeholder="Say something"
          onChange={(e) => setText(e.target.value)}
          onFocus={() => preloadPhoneSounds()}
          onKeyDown={onKeyDown}
        />
        <Button variant="primary" type="submit">
          Say
        </Button>
      </form>
    ),
    slot,
  );
}
