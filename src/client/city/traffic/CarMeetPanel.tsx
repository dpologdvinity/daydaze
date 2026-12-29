// The city car-meet board: a launcher button that opens the live meet, a check-in
// that needs the actual parked car and the player standing beside it, and the
// next few scheduled meets (schedule rules in game/city/traffic/carMeets.ts).
// Hidden while she is driving or riding in a car.
import { useEffect, useState } from "react";
import { Button, Chip, Panel } from "../../ui/kit/index.ts";
import {
  canAttendMeet,
  upcomingMeets,
  type CarMeetJournal,
} from "../../../game/city/traffic/carMeets.ts";
import type { ParkedCar } from "../../../game/city/traffic/drive.ts";
import { CAR_MEET_XP } from "../../../game/city/events/cityEventKinds.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import { formatWait } from "../../../game/events/events.ts";
import { playerSpot } from "../../world/playerSpot.ts";
import { driving } from "../../world/driving.ts";
import { requestCityMap } from "../../ui/state/cityMapRequest.ts";
import { takePhoto } from "../../world/photoRequest.ts";
import "./carMeet.css";

// How many upcoming meets the schedule lists.
const SCHEDULE_SLOTS = 4;

// Local time of day for a millisecond timestamp, as hours and minutes.
function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * `car` is her parked car (or null), `journal` her meet history, and `onJoin`
 * checks in to a meet slot, resolving false if the check-in was not confirmed.
 */
export function CarMeetPanel({
  car,
  journal,
  onJoin,
}: {
  car: ParkedCar | null;
  journal?: CarMeetJournal | undefined;
  onJoin: (slot: number) => Promise<boolean>;
}) {
  const [now, setNow] = useState(() => wallSeconds() * 1000);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failedSlot, setFailedSlot] = useState<number>();
  useEffect(() => {
    const timer = window.setInterval(() => setNow(wallSeconds() * 1000), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const schedule = upcomingMeets(now, SCHEDULE_SLOTS, journal);
  const meet = schedule[0];
  if (!meet || driving.session || driving.passenger) return null;
  const checked = meet.attended;
  // The early return above guarantees the player is neither driving nor a passenger.
  const near = canAttendMeet(meet, car, [playerSpot.x, playerSpot.z], false);
  const distance = Math.round(
    Math.hypot(playerSpot.x - meet.at[0], playerSpot.z - meet.at[1]),
  );
  const minutesLeft = Math.max(1, Math.ceil((meet.ends - now) / 60_000));
  if (!open)
    return (
      <Button
        className="car-meet-launcher"
        type="button"
        onClick={() => setOpen(true)}
      >
        Car meets
      </Button>
    );
  return (
    <Panel
      title="City car meets"
      className="car-meet-board"
      aria-label="City car meets"
      onClose={() => setOpen(false)}
      closeLabel="Hide city car meets"
    >
      <div className="car-meet-current">
        <div className="car-meet-current-head">
          <strong>
            {meet.theme} · {meet.station.name}
          </strong>
          <Chip tone={checked ? "ok" : "accent"} dot>
            {checked ? "Attended" : "Live now"}
          </Chip>
        </div>
        <p className="car-meet-meta">
          {minutesLeft} min left · {distance} m away
        </p>
        <small className="car-meet-hint">
          Park in the center of the forecourt, get out, and stand beside your
          car.
        </small>
        <div className="car-meet-actions">
          <Button
            type="button"
            variant="primary"
            disabled={pending || checked || !near}
            onClick={() => {
              setPending(true);
              setFailedSlot(undefined);
              void onJoin(meet.slot)
                .then((joined) => {
                  if (!joined) setFailedSlot(meet.slot);
                })
                .catch(() => setFailedSlot(meet.slot))
                .finally(() => setPending(false));
            }}
          >
            {checked
              ? "Checked in"
              : pending
                ? "Checking in…"
                : "Show your car"}
          </Button>
          <Button type="button" onClick={requestCityMap}>
            Show meet on city map
          </Button>
          {checked && (
            <Button
              type="button"
              disabled={!near}
              onClick={() => takePhoto(meet.theme + " · " + meet.station.name)}
            >
              Take meet photo
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Hide meet board
          </Button>
        </div>
        <div className="car-meet-stats">
          <p>Meets attended: {journal?.attended ?? 0}</p>
          <small>{CAR_MEET_XP} Fame XP per meet</small>
          {!checked && failedSlot === meet.slot && (
            <p role="status">
              Check-in could not be confirmed. If you just parked, give your car
              a moment to sync and try again.
            </p>
          )}
        </div>
      </div>

      <section
        className="car-meet-schedule"
        aria-label="Upcoming meet schedule"
      >
        <h3>Upcoming schedule</h3>
        <ol className="car-meet-list" aria-label="Next car meets">
          {schedule.map((item, idx) => {
            const active = idx === 0;
            const when = active
              ? `${minutesLeft} min left`
              : `in ${formatWait(item.starts - now)}`;
            return (
              <li
                key={item.slot}
                className="car-meet-slot"
                data-active={active || undefined}
                data-attended={item.attended || undefined}
              >
                <div className="car-meet-slot-head">
                  <span className="car-meet-slot-title">
                    <strong>{item.theme}</strong>
                    <span>{item.stationName}</span>
                  </span>
                  <Chip
                    tone={item.attended ? "ok" : active ? "accent" : "neutral"}
                    dot={active || item.attended}
                  >
                    {item.attended ? "Attended" : active ? "Now" : "Upcoming"}
                  </Chip>
                </div>
                <div className="car-meet-slot-meta">
                  <span>
                    {formatClock(item.starts)}–{formatClock(item.ends)}
                  </span>
                  <span>{when}</span>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </Panel>
  );
}
