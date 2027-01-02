// Online "Rate the fit" vote strip for the Catwalk: lists every open,
// unmuted walker in the room with positive-only "Slay" and "Cute" buttons.
// Hidden offline and when no one eligible is walking.

import { useEffect, type JSX } from "react";
import { Button } from "../../../ui/kit/index.ts";
import {
  castVote,
  fashionVotes,
  listenForFashionVotes,
} from "../../../net/fashionVote.ts";
import { peerCard } from "../../../net/peerCard.ts";
import { onlineSession } from "../../../net/session.ts";

/**
 * Renders the Catwalk's online voting strip and keeps the room's walk
 * listener alive for as long as the Catwalk panel is mounted.
 */
export function VoteStrip(): JSX.Element | null {
  useEffect(() => listenForFashionVotes(), []);
  const { walks } = fashionVotes.use();
  const { mutes } = peerCard.use();
  if (!onlineSession()) return null;
  const visible = walks.filter((w) => !mutes.includes(w.id));
  if (visible.length === 0) return null;
  return (
    <div
      className="vote-strip"
      role="group"
      aria-label="Rate the fit"
      style={{ maxHeight: "9rem", overflowY: "auto" }}
    >
      {visible.map((w) => (
        <div key={`${w.id}:${w.walk}`} className="vote-strip-row">
          <span>{w.name} is walking</span>
          {w.voted ? (
            <span>Voted</span>
          ) : (
            <>
              <Button
                type="button"
                onClick={() => castVote(w.id, w.walk, "slay")}
              >
                Slay
              </Button>
              <Button
                type="button"
                onClick={() => castVote(w.id, w.walk, "cute")}
              >
                Cute
              </Button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
