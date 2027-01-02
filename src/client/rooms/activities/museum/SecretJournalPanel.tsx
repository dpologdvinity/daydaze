// An optional compact clue journal for the HUD. A clue can be collected only
// while the player is physically near its marker; the App repeats that check
// when committing the save, so a stale button cannot claim a remote clue.
import { useEffect, useState } from "react";
import {
  canInspectSecret,
  nextSecretStop,
  SECRET_CHAINS,
  visibleSecretChains,
  type SecretChainId,
  type SecretJournal,
} from "../../../../game/hobbies/secretChains.ts";
import type { RoomId } from "../../../../game/rooms.ts";
import { ROOMS } from "../../../../game/rooms.ts";
import { playerSpot } from "../../../world/playerSpot.ts";
import { Button, Panel } from "../../../ui/kit/index.ts";
import { secretPlayerPosition } from "./secretJournal.ts";

export function SecretJournalPanel({
  room,
  venue,
  journal,
  onInspect,
}: {
  room: RoomId;
  venue: RoomId;
  journal?: SecretJournal | undefined;
  onInspect: (id: SecretChainId) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [near, setNear] = useState<SecretChainId | null>(null);
  const ids = visibleSecretChains(venue, journal);
  useEffect(() => {
    const update = () => {
      const position = secretPlayerPosition(room, venue, playerSpot);
      setNear(
        position
          ? (visibleSecretChains(venue, journal).find((id) =>
              canInspectSecret(journal, id, venue, position),
            ) ?? null)
          : null,
      );
    };
    update();
    if (!expanded) return;
    const timer = window.setInterval(update, 200);
    return () => window.clearInterval(timer);
  }, [room, venue, journal, expanded]);
  if (!ids.length) return null;
  if (!expanded)
    return (
      <Button className="secret-launcher" onClick={() => setExpanded(true)}>
        Open clue journal
      </Button>
    );
  return (
    <Panel
      title="Clue journal"
      className="secret-notebook"
      aria-label="Clue journal"
    >
      <Button onClick={() => setExpanded(false)}>Hide clue journal</Button>
      {ids.map((id) => {
        const chain = SECRET_CHAINS[id];
        const done = journal?.steps[id] ?? 0;
        const next = nextSecretStop(journal, id);
        return (
          <section key={id}>
            <strong>
              {chain.title} · {done}/{chain.stops.length}
            </strong>
            <p>{done === 0 ? chain.rumor : chain.stops[done - 1]?.clue}</p>
            {next && (
              <>
                <small>
                  {done > 0
                    ? `Next: ${ROOMS[next.venue].name}`
                    : "Look around here."}
                </small>
                <p>
                  {venue === next.venue
                    ? "Approach the small gold clue stand."
                    : "Travel to the next venue."}
                </p>
                <Button
                  disabled={near !== id || venue !== next.venue}
                  onClick={() => {
                    onInspect(id);
                  }}
                >
                  Inspect clue
                </Button>
              </>
            )}
            <ol>
              {chain.stops.slice(0, done).map((stop) => (
                <li key={stop.venue}>{stop.evidence}</li>
              ))}
            </ol>
            {!next && <p role="status">Keepsake: {chain.reward}</p>}
            {!next && id === "lantern" && (
              <p>
                After-hours entrance clues are on Nightlife Row. Look for the
                amber lantern behind the Back Room or the blue lamp farther down
                Bassline’s alley.
              </p>
            )}
          </section>
        );
      })}
    </Panel>
  );
}
