// The nearest stop's arrival sign and the passenger's accessible ride controls.
import { Panel } from "../../ui/kit/index.ts";
import { BUS_STOPS } from "../../../game/city/traffic/transit.ts";
import { busMotion, busRide } from "./busRide.ts";
/**
 * Dock panel for the Line 1 bus: hidden unless she stands near a stop or is
 * riding. Boarding and leaving are only requests (`busMotion.request`) that
 * CityTransit validates against the live bus pose.
 */
export function BusPanel() {
  const s = busRide.use();
  if (!s.riding && s.near < 0) return null;
  const name =
    BUS_STOPS[s.riding ? (s.stop >= 0 ? s.stop : s.next) : s.near].name;
  const here = s.stop === s.near;
  return (
    <Panel
      title="City bus"
      className="game-panel bus-panel"
      aria-label="City bus"
    >
      <p className="game-score">Line 1 · {name}</p>
      <p role="status">
        {s.riding
          ? s.stop >= 0
            ? "At the stop · doors open"
            : `Next stop: ${name}`
          : here
            ? "Bus here · doors open"
            : `Next bus in ${s.eta} s`}
      </p>
      <button
        type="button"
        className="game-main"
        disabled={s.riding ? s.stop < 0 : !here}
        onClick={() => {
          busMotion.request = s.riding ? "leave" : "board";
        }}
      >
        {s.riding ? "Get off" : "Ride the bus"}
      </button>
      {s.riding && (
        <p>Stay seated while the bus is moving. Get off at any stop.</p>
      )}
    </Panel>
  );
}
