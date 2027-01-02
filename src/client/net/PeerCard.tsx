// The card for another player tapped in the world: add or remove friend;
// invite to a party, a ride (city only) or a race (Speedway only), all
// friends only; a karaoke duet (Karaoke Loft), Crazy Eights, a cook-off, a
// boxing-gym fight, or a paired emote (anyone); mute, block, report and (for
// admins) ban. The invites go through the stores in this folder, which put
// them on the room's game relay. The open card is `peerCard.open` in
// `peerCard.ts`.

import { useServiceStatus } from "../city/weather/daylight.ts";
import { Panel } from "../ui/kit/index.ts";
import { useEffect, useRef, useState, type JSX } from "react";
import { useWalkInVenue } from "../city/here.ts";
import { activeTier } from "../../game/core/age.ts";
import { askToPlay } from "./duel.ts";
import { availableTogether } from "../../game/dance/together.ts";
import { askFight } from "../fight/session.ts";
import { useFightVenue } from "../fight/state.ts";
import { askTogether } from "./together.ts";
import { askToCook } from "./cookOff.ts";
import { inviteToParty } from "./party.ts";
import { offerRide } from "./ride.ts";
import { askToRace } from "./raceFriend.ts";
import { friends, friendship, refreshFriends } from "./friends.ts";
import { onlineSession } from "./online.ts";
import { mute, peerCard } from "./peerCard.ts";
import { localVenue, peerVenue } from "./peerVenue.ts";

/** The report and ban reasons offered, sent to the server as plain text. */
const REASONS = [
  "Harassment",
  "Hate speech",
  "Sexual content without consent",
  "Spam",
  "Cheating",
  "Something else",
] as const;

/** Another player's card: mute their chat, block them, or report them, plus
 * the invites above. Opening a different player resets every sub-menu and
 * note and refreshes the friends list. Server calls report failure as a
 * note rather than throwing (`run`). Renders nothing while no card is open. */
export function PeerCard(): JSX.Element | null {
  const { open, mutes } = peerCard.use();
  const { list } = friends.use();
  const walkInVenue = useWalkInVenue();
  const fightVenue = useFightVenue();
  const cookClosed = useServiceStatus(open ? "kamayan-hall" : null);
  const [, setPeerTick] = useState(0);
  const [reporting, setReporting] = useState(false);
  const [banning, setBanning] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [note, setNote] = useState("");
  const openGen = useRef(0);
  // a newly opened card starts with every menu closed
  useEffect(() => {
    openGen.current += 1;
    setReporting(false);
    setBanning(false);
    setBlocking(false);
    setNote("");
    if (!open?.id) return undefined;
    void refreshFriends();
    const s = onlineSession();
    if (!s) return undefined;
    const bump = () => setPeerTick((n) => n + 1);
    const offs = [
      s.on("delta", (p) => {
        if (p.id === open.id) bump();
      }),
      s.on("leave", (id) => {
        if (id === open.id) bump();
      }),
      s.on("snapshot", bump),
    ];
    return () => offs.forEach((off) => off());
  }, [open]);
  if (!open) return null;
  const targetId = open.id;
  const targetName = open.name;
  const session = onlineSession();
  const here = localVenue(session, walkInVenue);
  const targetVenue = peerVenue(session, open.id);
  const close = () => peerCard.set({ open: null });
  // click handlers can't await: a rejected call shows the same note as a refused one
  // `isCurrent` is fixed when the click starts (not at render, when the effect
  // has not bumped openGen yet): false once the card closed, reopened or changed.
  const run = (job: (isCurrent: () => boolean) => Promise<void>): void => {
    const gen = openGen.current;
    const isCurrent = () =>
      openGen.current === gen && peerCard.get().open?.id === targetId;
    void job(isCurrent).catch(() => {
      if (isCurrent())
        setNote("That didn't go through. Try again in a moment.");
    });
  };
  const muted = mutes.includes(open.id);
  const pronouns = session?.remotePlayers.get(open.id)?.look?.pronouns;
  return (
    <Panel
      title={`${open.name}'s card`}
      onClose={close}
      closeLabel="Close"
      className="home-panel peer-card"
      aria-label={`${open.name}'s card`}
    >
      {pronouns && <p className="pronouns">{pronouns}</p>}
      <FriendButton
        status={friendship(list, open.id)}
        onFriend={() =>
          run(async (isCurrent) => {
            const ok = await session?.friend(targetId);
            if (isCurrent() && !ok)
              setNote("That didn't go through. Try again in a moment.");
            await refreshFriends();
          })
        }
        onUnfriend={() =>
          run(async () => {
            await session?.unfriend(targetId);
            await refreshFriends();
          })
        }
      />
      {friendship(list, open.id) === "friend" && (
        <button
          type="button"
          onClick={() => {
            inviteToParty(open.id, open.name);
            close();
          }}
        >
          Invite to your party
        </button>
      )}
      {friendship(list, open.id) === "friend" &&
        here === "city" &&
        targetVenue === "city" && (
          <button
            type="button"
            onClick={() => {
              offerRide(open.id, open.name);
              close();
            }}
          >
            Offer a ride
          </button>
        )}
      {friendship(list, open.id) === "friend" &&
        here === "speedway" &&
        targetVenue === "speedway" && (
          <div className="game-row" role="group" aria-label="Race them">
            <button
              type="button"
              onClick={() => {
                askToRace(open.id, open.name, "neon-oval");
                close();
              }}
            >
              Race on the Neon Oval
            </button>
            <button
              type="button"
              onClick={() => {
                askToRace(open.id, open.name, "boardwalk-loop");
                close();
              }}
            >
              Race on the Boardwalk Loop
            </button>
          </div>
        )}
      {here === "karaoke" && targetVenue === "karaoke" && (
        <button
          type="button"
          onClick={() => {
            // loaded on demand: it carries the karaoke songbook
            const { id, name } = open;
            import("./karaokeDuet.ts")
              .then((m) => m.askToDuet(id, name))
              .catch((e: unknown) => console.warn(e));
            close();
          }}
        >
          Sing a duet
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          askToPlay(open.id, open.name);
          close();
        }}
      >
        Play Crazy Eights
      </button>
      <button
        type="button"
        disabled={!!cookClosed}
        onClick={() => {
          askToCook(open.id, open.name);
          close();
        }}
      >
        Challenge to a cook-off
      </button>
      {fightVenue === "boxing-gym" &&
        targetVenue === "boxing-gym" &&
        !muted && (
          <button
            type="button"
            onClick={() => {
              askFight(open.id);
              close();
            }}
          >
            Challenge to a fight
          </button>
        )}
      {cookClosed && <p>Kamayan Hall: {cookClosed}</p>}
      <div className="game-row" role="group" aria-label="Do something together">
        {availableTogether(activeTier(), here ?? "city")
          .filter((e) => !("adult" in e) || targetVenue === "green-haze")
          .map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => {
                askTogether(open.id, open.name, e.id);
                close();
              }}
            >
              {e.label}
            </button>
          ))}
      </div>
      <button type="button" aria-pressed={muted} onClick={() => mute(open.id)}>
        {muted ? "Unmute their chat" : "Mute their chat"}
      </button>
      {blocking ? (
        <div className="game-row">
          <button
            type="button"
            onClick={() =>
              run(async (isCurrent) => {
                const ok = await session?.block(targetId);
                if (!isCurrent()) return;
                setNote(
                  ok
                    ? `You blocked ${targetName}. You won't see each other.`
                    : "That didn't go through. Try again in a moment.",
                );
                setBlocking(false);
              })
            }
          >
            Yes, block
          </button>
          <button type="button" onClick={() => setBlocking(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setBlocking(true)}>
          Block
        </button>
      )}
      {reporting ? (
        <div role="group" aria-label="Report reason">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() =>
                run(async (isCurrent) => {
                  const ok = await session?.report(targetId, r);
                  if (!isCurrent()) return;
                  setNote(
                    ok
                      ? "Thanks for telling us. A moderator will look."
                      : "That didn't go through. Try again in a moment.",
                  );
                  setReporting(false);
                })
              }
            >
              {r}
            </button>
          ))}
        </div>
      ) : (
        <button type="button" onClick={() => setReporting(true)}>
          Report
        </button>
      )}
      {session?.identity()?.isAdmin &&
        (banning ? (
          <div role="group" aria-label="Ban reason">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() =>
                  run(async (isCurrent) => {
                    const ok = await session.ban(targetId, r);
                    if (!isCurrent()) return;
                    setNote(
                      ok
                        ? `${targetName} is banned and signed out.`
                        : "The ban didn't go through.",
                    );
                    setBanning(false);
                  })
                }
              >
                Ban: {r}
              </button>
            ))}
            <button type="button" onClick={() => setBanning(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setBanning(true)}>
            Ban (admin)
          </button>
        ))}
      <p role="status" className="home-note">
        {note}
      </p>
    </Panel>
  );
}

/** The friend button for the card: its label and action follow how the
 * player stands with you (`friendship`). Accepting and adding are the same
 * call (a request both ways makes a friendship); unfriending also takes back
 * a sent request or declines an incoming one. */
function FriendButton({
  status,
  onFriend,
  onUnfriend,
}: {
  status: ReturnType<typeof friendship>;
  onFriend: () => void;
  onUnfriend: () => void;
}): JSX.Element {
  switch (status) {
    case "friend":
      return (
        <button type="button" onClick={onUnfriend}>
          Unfriend
        </button>
      );
    case "incoming":
      return (
        <button type="button" onClick={onFriend}>
          Accept friend request
        </button>
      );
    case "sent":
      return (
        <button type="button" onClick={onUnfriend}>
          Friend request sent (take back)
        </button>
      );
    case "none":
      return (
        <button type="button" onClick={onFriend}>
          Add friend
        </button>
      );
  }
}
