// A player reaches the physical rooftop telescope, aims in the stylized sky,
// records discoveries and files a real eyepiece print in the existing album.
import { useEffect, useRef, useState } from "react";
import {
  CELESTIAL_TARGETS,
  FOCUSED,
  availableCelestial,
  aimFor,
  aimQuality,
  constellationComplete,
  moonPhase,
  type Aim,
  type CelestialTarget,
} from "../../../../game/hobbies/celestial.ts";
import { SKY_TARGETS } from "../../../../game/events/stargazing.ts";
import { useCityHour, useCityWeather } from "../../../city/weather/daylight.ts";
import { account } from "../../../net/account.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { playSoundFile } from "../../../../audio/soundFiles.ts";
import { downloadPhoto, filePhoto } from "../../../world/Photo.tsx";
import { celestialMoment } from "./celestialMoment.ts";
import { drawEyepiece } from "./eyepiece.ts";
import { readSkyJournal, skyProfileKey } from "./journal.ts";
import { telescopeDesk } from "./session.ts";

const WINDOWS = {
  early: "7 PM–midnight",
  late: "Midnight–6 AM",
  any: "7 PM–6 AM",
  meteor: "Every third city day, 10 PM–2 AM",
  seasonal: "Late spring/summer nights; 8 PM–midnight in fall/winter",
  recurring: "Every fourth city date, 9 PM–midnight and following dawn",
} as const;
const DEFAULT_AIM: Aim = { azimuth: 50, elevation: 50 };

export function SkyPanel() {
  const { open, requested, journal, record, setLens } = telescopeDesk.use();
  const { me, cloudReady } = account.use();
  const waiting = me?.isGuest === false && !cloudReady;
  const [selected, setSelected] = useState<CelestialTarget>("orion");
  const [aim, setAim] = useState(DEFAULT_AIM);
  const [profile, setProfile] = useState(skyProfileKey);
  const [note, setNote] = useState("");
  const field = useRef<HTMLCanvasElement | null>(null);
  const hour = useCityHour();
  const { rain } = useCityWeather();
  const moment = celestialMoment(hour, rain);
  const target =
    CELESTIAL_TARGETS.find(({ id }) => id === selected) ?? CELESTIAL_TARGETS[0];
  const visible = availableCelestial(moment);
  const available = visible.includes(selected);
  const guide = aimFor(selected, moment);
  const quality = available
    ? aimQuality(aim, selected, moment, journal.lens)
    : 0;
  const focused = quality >= FOCUSED;
  const recorded =
    journal.observed.includes(selected) &&
    (selected !== "moon" || journal.phases.includes(moonPhase(moment.cycle)));

  // Adopt the existing profile-scoped classic journal when the real stand
  // opens. Account loading or switching never lets a stale profile observe.
  useEffect(() => {
    if (!open || waiting) return;
    setProfile(skyProfileKey());
    setNote("");
    telescopeDesk.get().adoptLegacy?.(readSkyJournal());
  }, [open, me?.id, waiting]); // account readiness, not every new book snapshot
  useEffect(() => {
    if (open && field.current)
      drawEyepiece(
        field.current,
        selected,
        aim,
        celestialMoment(hour, rain),
        journal.lens,
      );
  }, [open, selected, aim, hour, rain, journal.lens, moment.cycle]);

  function capture(photo: boolean) {
    const desk = telescopeDesk.get();
    if (!desk.open || !desk.readReach?.() || waiting || !record) return;
    if (profile !== skyProfileKey()) {
      setProfile(skyProfileKey());
      setNote("Your profile changed. Choose a target again.");
      return;
    }
    const actual = celestialMoment();
    if (
      !availableCelestial(actual).includes(selected) ||
      aimQuality(aim, selected, actual, journal.lens) < FOCUSED
    ) {
      setNote(
        "The target is out of view or not focused. Adjust the telescope.",
      );
      return;
    }
    if (photo) {
      const canvas = field.current;
      if (!canvas || !drawEyepiece(canvas, selected, aim, actual, journal.lens))
        return;
      void playSoundFile("camera");
      const print = filePhoto(
        canvas,
        `Telescope - ${target.title}`,
        new Date(),
      );
      if (!print) {
        setNote("The photograph could not be created. Please try again.");
        return;
      }
      downloadPhoto(print);
      if (!print.saved) {
        setNote(
          "The print downloaded, but the album is full or unavailable. Try again to earn photo credit.",
        );
        return;
      }
      const credited = record(selected, aim, true);
      setNote(
        credited || desk.journal.photos.includes(selected)
          ? `${target.title} photographed and filed in your album.`
          : "Image filed, but the observation changed. Re-aim to earn photo credit.",
      );
    } else if (record(selected, aim, false)) {
      setNote(`${target.title} recorded in your sky journal.`);
    }
  }

  if (!open)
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

  const classicCount = SKY_TARGETS.filter(({ id }) =>
    journal.observed.includes(id),
  ).length;
  return (
    <Panel
      title="Telescope"
      className="game-panel star-observer"
      role="dialog"
      aria-label="Sky journal"
    >
      <header>
        <strong>
          Sky journal · {classicCount}/{SKY_TARGETS.length} classic targets
        </strong>
        <button
          type="button"
          onClick={() => telescopeDesk.set({ open: false })}
          aria-label="Close sky journal"
        >
          ×
        </button>
      </header>
      <p>
        Discoveries {journal.observed.length}/{CELESTIAL_TARGETS.length} ·
        Photos {journal.photos.length}/3 · Moon phases {journal.phases.length}/4
      </p>
      <canvas
        width={320}
        height={320}
        className="star-eyepiece"
        ref={field}
        role="img"
        aria-label={
          available
            ? `${target.title} through telescope`
            : "Clouded or daylight sky"
        }
      />
      <fieldset className="scope-controls">
        <legend>Optics</legend>
        <button
          type="button"
          aria-pressed={journal.lens === "wide"}
          onClick={() => setLens?.("wide")}
        >
          Wide lens
        </button>
        <button
          type="button"
          aria-pressed={journal.lens === "zoom"}
          onClick={() => setLens?.("zoom")}
        >
          Zoom lens
        </button>
        <label>
          Azimuth{" "}
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={aim.azimuth}
            onChange={(e) =>
              setAim({ ...aim, azimuth: Number(e.target.value) })
            }
          />
          <output>{aim.azimuth}</output>
        </label>
        <label>
          Elevation{" "}
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={aim.elevation}
            onChange={(e) =>
              setAim({ ...aim, elevation: Number(e.target.value) })
            }
          />
          <output>{aim.elevation}</output>
        </label>
        {available && (
          <p>
            Guide: azimuth {guide.azimuth}, elevation {guide.elevation}
          </p>
        )}
        <p role="status" aria-live="polite">
          {focused
            ? "Focused"
            : available
              ? `Focus ${quality}%`
              : "Out of view"}
        </p>
        {selected === "moon" && available && (
          <p>Moon phase: {moonPhase(moment.cycle).replaceAll("-", " ")}</p>
        )}
      </fieldset>
      <p aria-live="polite">
        {note ||
          "Choose a target, adjust both axes, and photograph or record it on a clear night."}
      </p>
      <div className="scope-actions">
        <button
          type="button"
          className="star-observe"
          disabled={waiting || !focused || recorded || !record}
          onClick={() => capture(false)}
        >
          Observe {target.title}
        </button>
        <button
          type="button"
          className="star-observe"
          disabled={waiting || !focused || !record}
          onClick={() => capture(true)}
        >
          Photograph {target.title}
        </button>
      </div>
      <ul aria-label="Sky targets">
        {CELESTIAL_TARGETS.map((object) => (
          <li key={object.id}>
            <button
              type="button"
              aria-pressed={selected === object.id}
              onClick={() => {
                setSelected(object.id);
                setNote("");
              }}
            >
              {object.title}
              <small>
                {WINDOWS[object.window]} ·{" "}
                {journal.observed.includes(object.id)
                  ? "Recorded"
                  : visible.includes(object.id)
                    ? "Visible"
                    : "Out of view"}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {constellationComplete(journal) && (
        <p>Your constellation chart is ready to display in your apartment.</p>
      )}
    </Panel>
  );
}
