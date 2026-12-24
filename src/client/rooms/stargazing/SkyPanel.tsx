// The telescope's sky journal in the room's HUD.
import { useEffect, useState } from "react";
import { cityTime } from "../../../game/city/cityClock.ts";
import {
  SKY_TARGETS,
  skyAvailable,
  skyComplete,
} from "../../../game/stargazing.ts";
import { cityHour, useCityHour, useCityWeather } from "../../city/daylight.ts";
import { Panel } from "../../ui/kit/index.ts";
import { keepSkySighting, readSkyJournal, skyProfileKey } from "./journal.ts";
import { telescopeDesk } from "./session.ts";
import "./stargazing.css";

function journalMoment(hour: number, rain: number) {
  return { hour, rain, day: cityTime(new Date()).day };
}

export function SkyPanel() {
  const { open, requested } = telescopeDesk.use();
  const [journal, setJournal] = useState(() => readSkyJournal());
  const [profile, setProfile] = useState(skyProfileKey);
  const [selected, setSelected] = useState<(typeof SKY_TARGETS)[number]>(
    SKY_TARGETS[0],
  );
  const [note, setNote] = useState("");
  const hour = useCityHour();
  const { rain } = useCityWeather();
  const available = skyAvailable(journalMoment(hour, rain));
  useEffect(() => {
    if (open) {
      setProfile(skyProfileKey());
      setJournal(readSkyJournal());
      setNote("");
    }
  }, [open]);
  const observe = () => {
    if (!telescopeDesk.get().open) return;
    const moment = journalMoment(cityHour(), rain);
    if (!skyAvailable(moment).includes(selected.id)) {
      setNote("This target is out of view right now.");
      return;
    }
    if (profile !== skyProfileKey()) {
      setProfile(skyProfileKey());
      setJournal(readSkyJournal());
      setNote("Your profile changed. Choose a target again.");
      return;
    }
    const next = keepSkySighting(journal, selected.id, moment, profile);
    setJournal(next);
    setNote(`${selected.title} recorded in your sky journal.`);
  };
  if (!open) {
    return (
      <Panel
        title="Telescope"
        className="room-game-panel"
        aria-label="Telescope"
      >
        <button
          type="button"
          className="game-main"
          onClick={() => telescopeDesk.set({ requested: true })}
        >
          {requested ? "Walking to telescope" : "Use telescope"}
        </button>
      </Panel>
    );
  }
  return (
    <Panel
      title="Telescope"
      className="game-panel star-observer"
      role="dialog"
      aria-label="Sky journal"
    >
      <header>
        <strong>
          Sky journal · {journal.length}/{SKY_TARGETS.length}
        </strong>
        <button
          type="button"
          onClick={() => telescopeDesk.set({ open: false })}
          aria-label="Close sky journal"
        >
          ×
        </button>
      </header>
      <div
        className="star-eyepiece"
        role="img"
        aria-label={
          available.includes(selected.id)
            ? selected.title
            : "Clouded or daylight sky"
        }
      >
        {available.includes(selected.id) &&
          selected.points.map(([x, y], index) => (
            <span
              key={index}
              className={selected.id === "moon" ? "moon-dot" : "star-dot"}
              style={{ left: `${x}%`, top: `${y}%` }}
            />
          ))}
      </div>
      <p aria-live="polite">
        {note ||
          (available.length
            ? "Choose a target to see through the telescope."
            : "The rooftop telescope works on clear nights.")}
      </p>
      <ul aria-label="Sky targets">
        {SKY_TARGETS.map((target) => (
          <li key={target.id}>
            <button
              type="button"
              aria-pressed={selected.id === target.id}
              onClick={() => {
                setSelected(target);
                setNote("");
              }}
            >
              {target.title}
              <small>
                {journal.includes(target.id)
                  ? "Recorded"
                  : available.includes(target.id)
                    ? "Visible"
                    : "Out of view"}
              </small>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="star-observe"
        disabled={
          !available.includes(selected.id) || journal.includes(selected.id)
        }
        onClick={observe}
      >
        Observe {selected.title}
      </button>
      {skyComplete(journal) && (
        <p>Your star chart is ready to display in your apartment.</p>
      )}
    </Panel>
  );
}
