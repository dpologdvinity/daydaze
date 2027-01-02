// Active annual celebrations share map pins when they use the same street
// arrival. Preview markers remain visible without offering actual travel.
import { CITY_BOUNDS } from "../../../game/city/layout.ts";
import type { FestivalMarker } from "../../../game/events/festivals/discovery.ts";
import type { Spawn } from "../../../game/rooms.ts";
import { markerProps } from "./mapMarkerProps.ts";

const [X0, Z0] = CITY_BOUNDS[0];
export function FestivalMapMarkers({
  markers,
  preview,
  locked,
  onGo,
  fareTo,
}: {
  markers: readonly FestivalMarker[];
  preview: boolean;
  locked: boolean;
  onGo: (spawn: Spawn) => void;
  fareTo?: ((spawn: Spawn) => number) | undefined;
}) {
  return (
    <g>
      {markers.map(({ route, labels }) => {
        const cx = route.spawn.position[0] - X0;
        const cy = route.spawn.position[1] - Z0;
        const label = `${preview ? "Preview: " : "Go to "}${labels.join(", ")} at ${route.name}`;
        const fare = fareTo ? ` · ${fareTo(route.spawn)} coins` : "";
        return (
          <g
            key={`${cx},${cy}`}
            className="city-map-pin festival-map-pin"
            {...(preview
              ? { "aria-hidden": true }
              : markerProps(label + fare, locked, () => {
                  if (!locked) onGo(route.spawn);
                }))}
          >
            <title>
              {label}
              {fare}
            </title>
            <circle
              cx={cx}
              cy={cy}
              r={7}
              fill="#ffe176"
              stroke="#482f6e"
              strokeWidth={2}
            />
            <text
              x={cx}
              y={cy + 3}
              textAnchor="middle"
              fontSize={9}
              fill="#35224e"
              aria-hidden="true"
            >
              ★
            </text>
          </g>
        );
      })}
    </g>
  );
}
