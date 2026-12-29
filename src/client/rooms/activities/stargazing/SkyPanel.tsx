// The telescope's sky journal in the room's HUD, part of `activities/stargazing`
// and mounted over the canvas by `../../../ui/panels/RoomPanels.tsx` for the
// Marquise rooftop. Closed it is a "Use telescope" button that asks the scene
// (`Telescope.tsx`, through `./session.ts`) to walk the player over; open it
// shows an eyepiece with the chosen target's star dots, the eight targets
// with their viewing windows, and an Observe button that records a sighting
// into the device-local journal (`./journal.ts`). Rules (targets, windows,
// weather gate) live in `src/game/events/stargazing.ts`.
import { useEffect, useState } from "react";
import { cityTime } from "../../../../game/city/weather/cityClock.ts";
import { parseDateFlag } from "../../../../game/city/weather/season.ts";
import {
  SKY_TARGETS,
  skyAvailable,
  skyComplete,
} from "../../../../game/events/stargazing.ts";
import {
  cityDate,
  cityHour,
  readWeather,
  useCityHour,
  useCityWeather,
} from "../../../city/weather/daylight.ts";
import { locationSearch } from "../../../flags.ts";
import { account } from "../../../net/account.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { keepSkySighting, readSkyJournal, skyProfileKey } from "./journal.ts";
import { telescopeDesk } from "./session.ts";
import "./stargazing.css";

/**
 * The sky "moment" the rules judge a sighting against: the city hour (0-24),
 * the rain amount (0..1) and the city day number (honoring a `?date=` flag),
 * where the meteor trail shows every third day.
 */
function journalMoment(hour: number, rain: number) {
  return {
    hour,
    rain,
    day: cityTime(parseDateFlag(locationSearch()) ?? cityDate()).day,
  };
}

/**
 * The telescope panel. Account guard: a signed-in (non-guest) player whose
 * cloud save has not loaded yet cannot observe (`waitingForAccount`), so a
 * sighting is never written under a profile that is about to change. `observe`
 * re-reads the clock, weather and profile at click time rather than trusting
 * what was rendered, then saves through `keepSkySighting`.
 */
export function SkyPanel() {
  const { open, requested } = telescopeDesk.use();
  const { me, cloudReady } = account.use();
  const waitingForAccount = !!me && !me.isGuest && !cloudReady;
  // the journal as last read from this device, and the profile key it belongs to
  const [journal, setJournal] = useState(() => readSkyJournal());
  const [profile, setProfile] = useState(skyProfileKey);
  const [selected, setSelected] = useState<(typeof SKY_TARGETS)[number]>(
    SKY_TARGETS[0],
  );
  const [note, setNote] = useState("");
  const hour = useCityHour();
  const { rain } = useCityWeather();
  const available = skyAvailable(journalMoment(hour, rain));
  // re-read the profile and journal each time the panel opens (or the account
  // changes), and clear any stale message
  useEffect(() => {
    if (open) {
      setProfile(skyProfileKey());
      setJournal(readSkyJournal());
      setNote("");
    }
  }, [open, me?.id, cloudReady]);
  const observe = () => {
    if (
      !telescopeDesk.get().open ||
      (account.get().me?.isGuest === false && !account.get().cloudReady)
    )
      return;
    const moment = journalMoment(cityHour(), readWeather().rain);
    if (!skyAvailable(moment).includes(selected.id)) {
      setNote("This target is out of view right now.");
      return;
    }
    // the account changed under the open panel: refuse, and ask for a re-pick
    if (profile !== skyProfileKey()) {
      setProfile(skyProfileKey());
      setJournal(readSkyJournal());
      setNote("Your profile changed. Choose a target again.");
      return;
    }
    const result = keepSkySighting(journal, selected.id, moment, profile);
    setJournal(result.journal);
    setNote(
      result.saved
        ? `${selected.title} recorded in your sky journal.`
        : "Could not save this sighting. Please try again.",
    );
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
          onClick={() => telescopeDesk.set({ requested: !requested })}
        >
          {requested ? "Cancel walk to telescope" : "Use telescope"}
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
      {/* star dots are percent positions in the eyepiece; the moon is one big dot */}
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
                {/* the viewing window, as in `skyAvailable` (city hours) */}
                {target.window === "early"
                  ? "7 PM–midnight"
                  : target.window === "late"
                    ? "Midnight–6 AM"
                    : target.window === "meteor"
                      ? "Every third city day, 10 PM–2 AM"
                      : "7 PM–6 AM"}{" "}
                ·{" "}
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
          waitingForAccount ||
          !available.includes(selected.id) ||
          journal.includes(selected.id)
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
