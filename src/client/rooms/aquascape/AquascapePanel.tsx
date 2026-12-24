// Own-home controls for customizing the tank without replacing its furniture.
import { Panel } from "../../ui/kit/index.ts";
import {
  DEFAULT_AQUASCAPE,
  TANK_FISH,
  type Aquascape,
} from "../../../game/home/aquascape.ts";

export function AquascapePanel({
  config = DEFAULT_AQUASCAPE,
  discovered,
  onChange,
}: {
  config?: Aquascape | undefined;
  discovered: boolean;
  onChange: (config: Aquascape) => void;
}) {
  return (
    <Panel
      title="Aquascaping"
      className="room-game-panel"
      aria-label="Aquascaping"
    >
      <div className="game-row" role="group" aria-label="Fish">
        {TANK_FISH.map((fish) => (
          <button
            key={fish}
            type="button"
            disabled={fish !== "goldfish" && !discovered}
            aria-pressed={config.fish === fish}
            onClick={() => onChange({ ...config, fish })}
          >
            {fish}
          </button>
        ))}
      </div>
      {!discovered && (
        <small>Visit Uptown Aquarium to discover more freshwater fish.</small>
      )}
      <div className="game-row" role="group" aria-label="Hardscape">
        {(["wood", "stone"] as const).map((hardscape) => (
          <button
            key={hardscape}
            type="button"
            aria-pressed={config.hardscape === hardscape}
            onClick={() => onChange({ ...config, hardscape })}
          >
            {hardscape}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-pressed={config.plants}
        onClick={() => onChange({ ...config, plants: !config.plants })}
      >
        Plants
      </button>
      <div className="game-row" role="group" aria-label="Tank lighting">
        {(["cool", "warm"] as const).map((lighting) => (
          <button
            key={lighting}
            type="button"
            aria-pressed={config.lighting === lighting}
            onClick={() => onChange({ ...config, lighting })}
          >
            {lighting} light
          </button>
        ))}
      </div>
    </Panel>
  );
}
