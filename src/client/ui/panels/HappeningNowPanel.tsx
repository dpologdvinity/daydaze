// The Happening Now discovery panel: surfaces live public hotspots (bounded,
// identity-free aggregate counts from GET /api/hotspots), upcoming scheduled
// sessions from the existing read-only event clocks, and nearby playable solo
// choices. Reuses normal room/walk-in travel routes (`hotspotTrip`). Works
// offline with truthful status and useful solo options; dismissible via Close
// or Escape.

import { useCallback, useEffect, useRef, useState, type JSX } from "react";
import { nextShowIn } from "../../../game/city/events/fireworks.ts";
import { nextParadeIn } from "../../../game/city/events/parade.ts";
import { nextPrideNightIn } from "../../../game/events/prideNight.ts";
import type { MinigameId } from "../../../game/hotspots.ts";
import { ROOMS, type RoomId } from "../../../game/rooms.ts";
import type { Spawn } from "../../../game/core/roomTypes.ts";
import type { HotspotsListing, HotspotVenue } from "../../../net/client/api.ts";
import {
  filterHotspots,
  hotspotStatus,
  hotspotTrip,
  pickUpcomingSessions,
  soloSuggestions,
  type HotspotStatus,
} from "../../../net/hotspots.ts";
import { ADULT_OK } from "../../adult.ts";
import {
  contestClock,
  nightClock,
  paradeClock,
  prideClock,
  showClock,
} from "../../city/events/eventClocks.ts";
import { armJoinCopy, onlineSession } from "../../net/session.ts";
import { Button, Chip, Panel } from "../kit/index.ts";
import { closeHappeningNow, happeningNow } from "../state/happeningNow.ts";

/** Milliseconds between directory refreshes while the panel is open. */
const REFRESH_MS = 20_000;

const STATUS_COPY: Record<HotspotStatus, string> = {
  offline: "Offline mode — showing scheduled events and solo spots.",
  loading: "Checking live public venues…",
  error: "Live counts are unavailable right now. Solo options still work.",
  stale: "Live counts may be out of date.",
  empty: "Quiet right now — no occupied public venues.",
  live: "Live public counts across this server tier.",
};

/**
 * Concise discovery view for active public venues, upcoming sessions, and
 * nearby playable choices. Mounted by `App.tsx`; opened from the game menu.
 */
export function HappeningNowPanel({
  currentRoom,
  onGo,
  onPlayGame,
}: {
  currentRoom: RoomId;
  onGo: (room: RoomId, spawn?: Spawn) => void;
  onPlayGame: (game: MinigameId) => void;
}): JSX.Element | null {
  const { open } = happeningNow.use();
  const session = onlineSession();
  const [data, setData] = useState<HotspotsListing | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(() => Date.now());
  const request = useRef({ generation: 0 });
  const title = useRef<HTMLHeadingElement>(null);

  const refresh = useCallback(async () => {
    if (!session) return;
    const id = ++request.current.generation;
    setLoading(true);
    const result = await session.hotspots();
    // A slower response from a previous room or panel opening must never
    // replace the newest snapshot or clear its loading state.
    if (id !== request.current.generation) return;
    if (result.ok) {
      setData(result.value);
      setFailed(false);
    } else {
      setFailed(true);
    }
    setLoading(false);
    setTick(Date.now());
  }, [session]);

  useEffect(() => {
    if (!open) return;
    const requests = request.current;
    const update = () => {
      setTick(Date.now());
      if (session) void refresh();
    };
    update();
    const id = window.setInterval(update, REFRESH_MS);
    // Refresh immediately on a room/socket transition as well as polling.
    const off = session?.on("status", update);
    return () => {
      requests.generation++;
      window.clearInterval(id);
      off?.();
    };
  }, [open, session, refresh, currentRoom]);

  useEffect(() => {
    if (!open) return;
    title.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeHappeningNow();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  const venues = data ? filterHotspots(data.venues, ADULT_OK) : [];
  const status = hotspotStatus({
    online: session !== null,
    loading,
    failed,
    data,
    venues,
    now: tick,
  });

  const sessions = pickUpcomingSessions({
    nightMs: nightClock(),
    contestMs: contestClock(),
    showSec: nextShowIn(showClock()),
    paradeSec: nextParadeIn(paradeClock()),
    prideSec: nextPrideNightIn(prideClock()),
    adultOk: ADULT_OK,
    limit: 4,
  });

  const solo = soloSuggestions(currentRoom, nightClock(), ADULT_OK);

  const goToVenue = (venue: HotspotVenue) => {
    closeHappeningNow();
    // A session without a joined transport room has no copy to switch.
    const trip = hotspotTrip(session?.room()?.roomId, venue);
    if (!trip.switchCopy) armJoinCopy(venue.hostRoom, venue.copy);
    const travel = trip.travel;
    const run = () => {
      if (travel) onGo(travel.room, travel.spawn);
    };
    if (trip.switchCopy && session) {
      void session.switchCopy(venue.copy).then((out) => {
        if (out.ok) run();
      });
    } else {
      run();
    }
  };

  return (
    <Panel
      title="Happening now"
      onClose={closeHappeningNow}
      closeLabel="Close Happening now"
      className="home-panel happening-now-panel"
      role="dialog"
      aria-modal="false"
      aria-label="Happening now"
      titleRef={title}
    >
      <div className="happening-status" role="status" aria-live="polite">
        <p>{STATUS_COPY[status]}</p>
        {session && (
          <Button
            variant="secondary"
            disabled={loading}
            onClick={() => void refresh()}
          >
            {loading ? "Refreshing…" : "Refresh"}
          </Button>
        )}
      </div>

      {data && venues.length > 0 && (
        <section aria-label="Active public venues">
          <h3>
            Active venues{" "}
            <Chip tone="accent" aria-label={`${data.total} online`}>
              {data.total} online
            </Chip>
          </h3>
          <ul>
            {venues.map((venue) => (
              <li key={venue.roomId}>
                <span>
                  <strong>{ROOMS[venue.roomId].name}</strong> #{venue.copy} ·{" "}
                  {venue.count} here{venue.full ? " (full)" : ""}
                </span>
                <Button
                  variant="secondary"
                  disabled={venue.full}
                  onClick={() => goToVenue(venue)}
                >
                  Go
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Upcoming sessions">
        <h3>Events &amp; sessions</h3>
        <ul>
          {sessions.map((item) => {
            const target = item.roomId;
            return (
              <li key={item.key} data-on={item.on}>
                <span>
                  <strong>{item.label}</strong> · {item.where} ({item.when})
                </span>
                {target && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      closeHappeningNow();
                      onGo(target);
                    }}
                  >
                    Visit
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="Play nearby">
        <h3>Play nearby &amp; solo</h3>
        {solo.nearby.length > 0 ? (
          <ul>
            {solo.nearby.map((spot) => (
              <li key={spot.id}>
                <span>{spot.label}</span>
                <Button
                  variant="secondary"
                  onClick={() => {
                    closeHappeningNow();
                    onPlayGame(spot.game);
                  }}
                >
                  Play
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p>No minigame pads right here — try one of these spots:</p>
        )}
        <div className="happening-destinations">
          {solo.destinations.map((roomId) => (
            <Button
              key={roomId}
              variant="secondary"
              onClick={() => {
                closeHappeningNow();
                onGo(roomId);
              }}
            >
              {ROOMS[roomId].name}
            </Button>
          ))}
        </div>
      </section>
    </Panel>
  );
}
