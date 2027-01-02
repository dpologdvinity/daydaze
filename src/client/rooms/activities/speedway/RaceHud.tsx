// The race HUD and walk-up menu, part of `activities/speedway` (mounted by
// `SpeedwayPanels.tsx`): while driving, the lap, place, lap clock, best lap
// and status (it does not show speed), read ten times a second; on foot, the
// Speedway menu with the night pink-slip race and the drive and race spots.
import { useEffect, useState, type JSX } from "react";
import { hudOf, type Hud } from "../../../../game/speedway/session.ts";
import { SPEEDWAY_SPOTS } from "../../../../game/speedway/spots.ts";
import {
  testDriveDesk,
  selectTestDrive,
  requestTestDrive,
} from "./testDriveDesk.ts";
import { ROAD_CARS } from "../../../../game/driving/roster.ts";
import { STARTER } from "../../../../game/venues/dining/garage.ts";
import { isAfterDark } from "../../../../game/city/street/smokingSpots.ts";
import { cityHour } from "../../../city/weather/daylight.ts";
import { pinkSlipDesk } from "./pinkSlipDesk.ts";
import { driving } from "../../../world/driving.ts";

/** m:ss.cc, the lap clock's format. */
export function formatLap(ms: number): string {
  const hundredths = Math.max(0, Math.floor(ms / 10));
  const m = Math.floor(hundredths / 6000);
  const s = Math.floor(hundredths / 100) % 60;
  return `${m}:${String(s).padStart(2, "0")}.${String(hundredths % 100).padStart(2, "0")}`;
}

/**
 * The drive's HUD numbers, polled every 100 ms from the shared drive session
 * (each caller runs its own timer); null when on foot.
 */
export function useHud(): Hud | null {
  const [hud, setHud] = useState<Hud | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = driving.session;
      setHud(s ? hudOf(s) : null);
    }, 100);
    return () => window.clearInterval(id);
  }, []);
  return hud;
}

/** Status line text for race phases that name one; otherwise pit or draft info. */
const STATUS: Partial<Record<string, string>> = {
  countdown: "Get ready",
  finished: "Finished",
};

/**
 * The race or bumper car readout, in the top corner while driving: lap of
 * laps, place of field, lap clock and best, the pink-slip message and retry
 * button when a wager is on, and a status (get ready, finished, pit box, or
 * drafting over 15%). Bumper cars show the hit count instead.
 */
export function RaceHud(): JSX.Element | null {
  const hud = useHud();
  const { message, entry, retryWin, finish } = pinkSlipDesk.use();
  if (!hud) return null;
  if (hud.phase === "bumpers") {
    return (
      <section className="race-hud" aria-label="Bumper cars">
        <p>Bumps {hud.hits}</p>
      </section>
    );
  }
  return (
    <section
      className="race-hud"
      aria-label={hud.practice ? "Free test drive" : "Race"}
    >
      {hud.practice && <p>Free loaner test drive · no race payout</p>}
      <p>
        Lap {Math.max(1, hud.lap)} of {hud.laps}
      </p>
      <p>
        Place {hud.place} of {hud.field}
      </p>
      <p role="timer" aria-label="Lap time">
        {formatLap(hud.lapMs)}
      </p>
      <p>Best {hud.bestMs === null ? "--" : formatLap(hud.bestMs)}</p>
      {entry && message && <p role="status">{message}</p>}
      {entry && retryWin && (
        <button type="button" onClick={() => finish(true)}>
          Retry saving win
        </button>
      )}
      <p role="status">
        {STATUS[hud.phase] ??
          (hud.inPit
            ? "Pit Box"
            : (hud.draft ?? 0) > 0.15
              ? `Drafting +${Math.round((hud.draft ?? 0) * 100)}%`
              : "")}
      </p>
    </section>
  );
}

/**
 * Walk-up choices for the Speedway, shown while on foot and not mid-wager:
 * the pink-slip race (a staked garage car against a rival's, offered only
 * after dark and only once the scene is mounted; your starter car cannot be
 * staked) and a button per drive or race spot. A pink-slip start re-checks
 * the hour at click time since the button can lag the clock by a second.
 */
export function SpeedwayMenu(): JSX.Element | null {
  const hud = useHud();
  const desk = pinkSlipDesk.use();
  const trial = testDriveDesk.use();
  const [stake, setStake] = useState("");
  const [prize, setPrize] = useState("");
  const [night, setNight] = useState(() => isAfterDark(cityHour()));
  useEffect(() => {
    const id = window.setInterval(
      () => setNight(isAfterDark(cityHour())),
      1000,
    );
    return () => window.clearInterval(id);
  }, []);
  if (hud || desk.entry) return null;
  const owned = ROAD_CARS.filter(
    (car) => car.id !== STARTER && desk.garage.includes(car.id),
  );
  const rivals = ROAD_CARS.filter((car) => !desk.garage.includes(car.id));
  const chosenStake = owned.some((car) => car.id === stake)
    ? stake
    : (owned[0]?.id ?? "");
  const chosenPrize = rivals.some((car) => car.id === prize)
    ? prize
    : (rivals[0]?.id ?? "");
  return (
    <section className="speedway-menu" aria-label="Speedway activities">
      <p role="status">{desk.message}</p>
      {desk.retryWin && (
        <button type="button" onClick={() => desk.finish(true)}>
          Retry saving win
        </button>
      )}
      <details className="pink-slip-menu">
        <summary>Night pink-slip race</summary>
        <p>Win both cars. Lose or leave early and your staked car is gone.</p>
        {!night && <p>Available after dark.</p>}
        {owned.length === 0 && (
          <p>Buy a second car to enter; your starter cannot be staked.</p>
        )}
        {owned.length > 0 && rivals.length > 0 && (
          <>
            <label>
              Stake{" "}
              <select
                value={chosenStake}
                onChange={(e) => setStake(e.target.value)}
              >
                {owned.map((car) => (
                  <option key={car.id} value={car.id}>
                    {car.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Rival's car{" "}
              <select
                value={chosenPrize}
                onChange={(e) => setPrize(e.target.value)}
              >
                {rivals.map((car) => (
                  <option key={car.id} value={car.id}>
                    {car.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!night || desk.sceneMount === null}
              onClick={() => {
                if (isAfterDark(cityHour()))
                  void desk.begin(chosenStake, chosenPrize);
              }}
            >
              Race for pink slips
            </button>
          </>
        )}
      </details>
      <details className="pink-slip-menu">
        <summary>Free road-car test drive</summary>
        <p>
          Try any model on the Boardwalk Loop. No stake, purchase or race
          payout.
        </p>
        <label>
          Loaner{" "}
          <select
            value={trial.id}
            onChange={(event) => selectTestDrive(event.target.value)}
          >
            {ROAD_CARS.map((car) => (
              <option key={car.id} value={car.id}>
                {car.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={requestTestDrive}>
          Start free test drive
        </button>
      </details>
      {SPEEDWAY_SPOTS.map((spot) => (
        <button
          type="button"
          key={spot.id}
          onClick={() => {
            driving.request = spot.id;
          }}
        >
          {spot.label}
        </button>
      ))}
    </section>
  );
}
