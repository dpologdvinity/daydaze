// The city car-meet board checks the actual parked car and nearby player.
import { useEffect, useState } from "react";
import { Button, Panel } from "../ui/kit/index.ts";
import {
  canAttendMeet,
  meetAt,
  type CarMeetJournal,
} from "../../game/city/carMeets.ts";
import type { ParkedCar } from "../../game/city/drive.ts";
import { wallSeconds } from "../../game/core/clock.ts";
import { playerSpot } from "../world/playerSpot.ts";
import { driving } from "../world/driving.ts";
import { requestCityMap } from "../ui/cityMapRequest.ts";
import { takePhoto } from "../world/photoRequest.ts";
import "./carMeet.css";

export function CarMeetPanel({
  car,
  journal,
  guest,
  onJoin,
}: {
  car: ParkedCar | null;
  journal?: CarMeetJournal | undefined;
  guest: boolean;
  onJoin: () => void;
}) {
  const [now, setNow] = useState(() => wallSeconds() * 1000);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(wallSeconds() * 1000), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const meet = meetAt(now);
  const next = meetAt(meet.ends);
  const checked = (journal?.slot ?? -1) >= meet.slot;
  const near = canAttendMeet(
    meet,
    car,
    [playerSpot.x, playerSpot.z],
    !!driving.session || !!driving.passenger,
  );
  if (driving.session || driving.passenger) return null;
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
      <Button type="button" onClick={() => setOpen(false)}>
        Hide meet board
      </Button>
      <Button type="button" onClick={requestCityMap}>
        Show meet on city map
      </Button>
      <strong>
        {meet.theme} · {meet.station.name}
      </strong>
      <p>
        {Math.ceil((meet.ends - now) / 60000)} min left ·{" "}
        {Math.round(
          Math.hypot(playerSpot.x - meet.at[0], playerSpot.z - meet.at[1]),
        )}{" "}
        m away
      </p>
      <small>
        Park in the center of the forecourt, get out, and stand beside your car.
      </small>
      <Button type="button" disabled={checked || !near} onClick={onJoin}>
        {checked ? "Checked in" : "Show your car"}
      </Button>
      {guest && <small>20 Fame XP per meet</small>}
      <p>Meets attended: {journal?.attended ?? 0}</p>
      {checked && (
        <Button
          type="button"
          disabled={!near}
          onClick={() => takePhoto(meet.theme + " · " + meet.station.name)}
        >
          Take meet photo
        </Button>
      )}
      <p>
        Next: {next.theme} at {next.station.name}
      </p>
    </Panel>
  );
}
