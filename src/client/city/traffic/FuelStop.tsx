// The gas pump prompt: polls the city drive session every 200 ms and, with the
// car stopped (under 0.5 m/s) at a station and the tank not full, offers a full
// fill-up for coins with start click, low pump motor loop, and shutoff click.

import { useEffect, useRef, useState, type JSX } from "react";
import {
  createFuelPumpAudio,
  type FuelPumpAudio,
} from "../../../audio/fuelPump.ts";
import {
  FULL_TANK_COINS,
  fillCost,
  stationAt,
} from "../../../game/city/traffic/gasStations.ts";
import { driving } from "../../world/driving.ts";

type Stop = { name: string; cost: number };
type FillState = {
  timer: number;
  startFuel: number;
  totalCost: number;
};

/** Full tank fills in ~1.8 s so the pump click, motor loop, and shutoff read clearly. */
const FUEL_RATE_PER_SEC = 0.55;
const TICK_MS = 50;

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

  const stopFill = (completed: boolean) => {
    const state = fillRef.current;
    if (!state) return;
    fillRef.current = null;
    window.clearInterval(state.timer);
    setFueling(false);

    const s = driving.session;
    const paid =
      s?.kind === "city"
        ? (() => {
            const due = costForDelivered(
              state.startFuel,
              s.fuel,
              state.totalCost,
            );
            if (due <= 0) return true;
            if (onSpendRef.current(due)) {
              if (completed) s.fuel = 1;
              return true;
            }
            // Revert uncharged fuel so a failed payment never grants free gas.
            s.fuel = state.startFuel;
            return false;
          })()
        : false;

    audioRef.current?.stop(completed && paid);
  };

  useEffect(() => {
    audioRef.current = createFuelPumpAudio();
    return () => {
      const state = fillRef.current;
      if (state) {
        window.clearInterval(state.timer);
        fillRef.current = null;
      }
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const s = driving.session;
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
  }, []);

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
      short ||
      s?.kind !== "city" ||
      Math.abs(s.car.speed) >= 0.5 ||
      s.fuel >= 0.995 ||
      !stationAt(s.car.position)
    ) {
      return;
    }
    const startFuel = s.fuel;
    const totalCost = stop.cost;
    setFueling(true);
    audioRef.current?.start();
    const timer = window.setInterval(() => {
      const current = driving.session;
      if (
        current?.kind !== "city" ||
        Math.abs(current.car.speed) >= 0.5 ||
        !stationAt(current.car.position)
      ) {
        stopFill(false);
        return;
      }
      current.fuel = Math.min(
        1,
        current.fuel + FUEL_RATE_PER_SEC * (TICK_MS / 1000),
      );
      if (current.fuel >= 1) {
        stopFill(true);
      }
    }, TICK_MS);
    fillRef.current = { timer, startFuel, totalCost };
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
