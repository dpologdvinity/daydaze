// The popup for two-player emotes: an incoming invite, the wait for an answer,
// and the stop button while paired.
import { Panel } from "../ui/kit/index.ts";
import type { JSX } from "react";
import { together } from "../../game/dance/together.ts";
import { answerTogether, pairUp, stopTogether } from "./together.ts";

/** An emote with another player: their invite, your waiting, and the stop
 * button while you're in it. `behind` emotes (the piggyback, where the rider stays
 * on) end with Stop; others end when you walk away. */
export function TogetherPanel(): JSX.Element | null {
  const s = pairUp.use();
  if (s.invite)
    return (
      <Panel
        title="Emote invite"
        className="game-panel"
        aria-label="Emote invite"
      >
        <p className="game-call">
          {s.invite.name} asks: {together(s.invite.e).label.toLowerCase()}?
        </p>
        <div className="game-row">
          <button
            type="button"
            className="game-main"
            onClick={() => answerTogether(true)}
          >
            Yes
          </button>
          <button type="button" onClick={() => answerTogether(false)}>
            Not now
          </button>
        </div>
      </Panel>
    );
  if (s.asked)
    return (
      <Panel
        title="Emote invite"
        className="game-panel"
        aria-label="Emote invite"
      >
        <p className="game-call" role="status">
          Waiting for {s.asked.name} to answer…
        </p>
        <button type="button" onClick={stopTogether}>
          Never mind
        </button>
      </Panel>
    );
  if (s.pair)
    return (
      <Panel title="Together" className="game-panel" aria-label="Together">
        <p className="game-call" role="status">
          {together(s.pair.e).label} with {s.pair.name}.{" "}
          {together(s.pair.e).behind
            ? "Press Stop to hop down."
            : "Walk away to stop."}
        </p>
        <button type="button" onClick={stopTogether}>
          Stop
        </button>
      </Panel>
    );
  return s.note ? (
    <p className="notice" role="status">
      {s.note}
    </p>
  ) : null;
}
