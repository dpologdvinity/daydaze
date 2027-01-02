// An optional night-life clue guide and nearby door action. App checks the
// actual position and current opening window again before starting travel.
import { useEffect, useState } from "react";
import {
  AFTER_HOURS,
  AFTER_HOURS_IDS,
  afterHoursStatus,
  nearAfterHoursDoor,
  type AfterHoursId,
} from "../../../game/venues/nightlife/afterHours.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { useCityHour } from "../../city/weather/daylight.ts";
import { playerSpot } from "../../world/playerSpot.ts";
import { driving } from "../../world/driving.ts";
import { taxiRide } from "../../city/traffic/taxiStore.ts";
import { Button, Panel } from "../kit/index.ts";
import "./afterHours.css";

/** A driver, a passenger, or someone in a taxi cannot operate a hidden door. */
export function afterHoursOnFoot(): boolean {
  const taxi = taxiRide.get().phase;
  return (
    !driving.session &&
    !driving.passenger &&
    !driving.approaching &&
    taxi !== "choosing" &&
    taxi !== "riding"
  );
}

export function AfterHoursPanel({
  room,
  venue,
  visited,
  onEnter,
}: {
  room: RoomId;
  venue: RoomId;
  visited: readonly AfterHoursId[];
  onEnter: (id: AfterHoursId) => void;
}) {
  const hour = useCityHour();
  const [expanded, setExpanded] = useState(false);
  const [near, setNear] = useState<AfterHoursId | null>(null);
  useEffect(() => {
    const refresh = () =>
      setNear(
        AFTER_HOURS_IDS.find((id) =>
          nearAfterHoursDoor(id, room, venue, playerSpot, afterHoursOnFoot()),
        ) ?? null,
      );
    refresh();
    const timer = window.setInterval(refresh, 250);
    return () => window.clearInterval(timer);
  }, [room, venue]);
  const inside = AFTER_HOURS_IDS.find((id) => AFTER_HOURS[id].room === venue);
  if (inside && !expanded && !afterHoursStatus(inside, hour).open) return null;
  // At a hidden door the nearby interaction appears without opening the guide.
  if (!expanded && !near && !inside)
    return (
      <Button className="after-hours-launch" onClick={() => setExpanded(true)}>
        After-hours clues
      </Button>
    );
  const ids = expanded
    ? AFTER_HOURS_IDS
    : near
      ? [near]
      : inside
        ? [inside]
        : [];
  return (
    <Panel
      title="After hours"
      className="after-hours-guide"
      aria-label="After hours"
    >
      <Button onClick={() => setExpanded(!expanded)}>
        {expanded ? "Hide clues" : "All clues"}
      </Button>
      {ids.map((id) => {
        const route = AFTER_HOURS[id];
        const status = afterHoursStatus(id, hour);
        return (
          <section key={id}>
            <strong>{route.title}</strong>
            <p>
              {route.hours} · {status.theme?.label ?? "Closed"}
            </p>
            {visited.includes(id) && <small>Discovered ★</small>}
            {inside === id ? (
              <p>
                {route.activity} You can leave through the regular exit at any
                time.
              </p>
            ) : (
              <>
                <p>{route.clue}</p>
                {near === id && (
                  <Button disabled={!status.open} onClick={() => onEnter(id)}>
                    {status.open ? "Enter hidden door" : "Door closed"}
                  </Button>
                )}
              </>
            )}
          </section>
        );
      })}
    </Panel>
  );
}
