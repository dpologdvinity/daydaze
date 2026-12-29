// The gas pump prompt: polls the city drive session every 200 ms and, with the
// car stopped (under 0.5 m/s) at a station and the tank not full, offers a full
// fill-up for coins with start click, low pump motor loop, and shutoff click.

import { useCallback, useEffect, useRef, useState, type JSX } from "react";
import {
  createFuelPumpAudio,
  type FuelPumpAudio,
} from "../../../audio/fuelPump.ts";
import {
  FULL_TANK_COINS,
  fillCost,
  stationAt,
} from "../../../game/city/traffic/gasStations.ts";
import type { CitySession } from "../../../game/speedway/session.ts";
import { driving } from "../../world/driving.ts";

// What the prompt shows: the station she is at and the price of a full fill-up.
type Stop = { name: string; cost: number };
// A fill in progress: its timer, the session being filled, the fuel level at
// the start and the price quoted when she pressed the button.
type FillState = {
  timer: number;
  session: CitySession;
  startFuel: number;
  totalCost: number;
};

/** Full tank fills in ~1.8 s so the pump click, motor loop, and shutoff read clearly. */
const FUEL_RATE_PER_SEC = 0.55;
/** How often (ms) the tank level is advanced while filling. */
const TICK_MS = 50;

/** Coins due for the fuel delivered so far: all of `totalCost` once full, else pro rata (at least 1). */
function costForDelivered(
  startFuel: number,
  currentFuel: number,
  totalCost: number,
): number {
  if (currentFuel >= 0.999) return totalCost;
  const delivered = currentFuel - startFuel;
  if (delivered <= 0.005) return 0;
  return Math.min(
    totalCost,
    Math.max(1, Math.round(delivered * FULL_TANK_COINS)),
  );
}

/** Charges the originating session for delivered fuel, or reverts it on failure. */
function settleFill(
  state: FillState,
  completed: boolean,
  onSpend: (price: number) => boolean,
): boolean {
  const s = state.session;
  const due = costForDelivered(state.startFuel, s.fuel, state.totalCost);
  if (due <= 0) return true;
  if (onSpend(due)) {
    if (completed) s.fuel = 1;
    return true;
  }
  // Revert uncharged fuel so a failed payment never grants free gas.
  s.fuel = state.startFuel;
  return false;
}

/** At a pump with the car stopped: fill the tank for coins. */
export function FuelStop({
  coins,
  onSpend,
}: {
  coins: number;
  /** Takes `price` coins; false when you can't afford it. */
  onSpend: (price: number) => boolean;
}): JSX.Element | null {
  const [stop, setStop] = useState<Stop | null>(null);
  const [fueling, setFueling] = useState(false);
  const audioRef = useRef<FuelPumpAudio | null>(null);
  const fillRef = useRef<FillState | null>(null);
  const onSpendRef = useRef(onSpend);
  onSpendRef.current = onSpend;

  const stopFill = useCallback((completed: boolean) => {
    const state = fillRef.current;
    if (!state) return;
    fillRef.current = null;
    window.clearInterval(state.timer);
    setFueling(false);

    const paid = settleFill(state, completed, onSpendRef.current);
    audioRef.current?.stop(completed && paid);
  }, []);

  useEffect(() => {
    audioRef.current = createFuelPumpAudio();
    return () => {
      const state = fillRef.current;
      if (state) {
        window.clearInterval(state.timer);
        fillRef.current = null;
        // Settle or revert delivered fuel so unmounting never gives free gas.
        settleFill(state, false, onSpendRef.current);
      }
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const s = driving.session;
      const active = fillRef.current;
      if (active && s !== active.session) {
        stopFill(false);
      }
      const station =
        s?.kind === "city" &&
        Math.abs(s.car.speed) < 0.5 &&
        (fillRef.current !== null || s.fuel < 0.995)
          ? stationAt(s.car.position)
          : null;
      setStop((prev) => {
        if (!station || s?.kind !== "city") return null;
        const cost = fillCost(s.fuel);
        return prev?.name === station.name && prev.cost === cost
          ? prev
          : { name: station.name, cost };
      });
    }, 200);
    return () => window.clearInterval(id);
  }, [stopFill]);

  if (!stop && !fueling) return null;
  const short = stop !== null && coins < stop.cost;

  const startFill = () => {
    if (fillRef.current) {
      stopFill(false);
      return;
    }
    const s = driving.session;
    if (
      !stop ||
      s?.kind !== "city" ||
      Math.abs(s.car.speed) >= 0.5 ||
      s.fuel >= 0.995 ||
      !stationAt(s.car.position)
    ) {
      return;
    }
    // Recalculate cost from the live session at click time for both check and settlement.
    const totalCost = fillCost(s.fuel);
    if (coins < totalCost) return;
    const startFuel = s.fuel;
    setFueling(true);
    audioRef.current?.start();
    const timer = window.setInterval(() => {
      const current = driving.session;
      if (
        current !== s ||
        Math.abs(s.car.speed) >= 0.5 ||
        !stationAt(s.car.position)
      ) {
        stopFill(false);
        return;
      }
      s.fuel = Math.min(1, s.fuel + FUEL_RATE_PER_SEC * (TICK_MS / 1000));
      if (s.fuel >= 1) {
        stopFill(true);
      }
    }, TICK_MS);
    fillRef.current = { timer, session: s, startFuel, totalCost };
  };

  return (
    <section
      className="fuel-stop"
      aria-label={`Pump at ${stop?.name ?? "station"}`}
    >
      <button type="button" disabled={!fueling && short} onClick={startFill}>
        {fueling ? "Stop pump" : `Fill up: ${stop?.cost ?? 0} coins`}
      </button>
      {!fueling && short && <p>Not enough coins for a full tank.</p>}
    </section>
  );
}
