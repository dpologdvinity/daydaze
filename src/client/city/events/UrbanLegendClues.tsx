// The urban legend clue stands and optional sightings in the outdoor city.
// Only the nearby landmark mounts; all props use small built-in geometry and
// no real lights, sound jumps, or costly effects.
import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import {
  activeLegend,
  inspectLegend,
  legendPoint,
  nearbyLegend,
  type LegendId,
  type LegendJournal,
} from "../../../game/hobbies/urbanLegends.ts";
import { walkInVenueAt } from "../../../game/city/buildings/walkIns.ts";
import type { PickHandler } from "../../rooms/shared/Floor.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { driving } from "../../world/driving.ts";
import { useWalkInVenue } from "../here.ts";
import {
  useCityHour,
  useCityWeather,
  cityHour,
  readWeather,
} from "../weather/daylight.ts";
import { secretDesk } from "../../rooms/activities/museum/secretJournal.ts";
import { urbanLegendDesk } from "./urbanLegendDesk.ts";

export function LegendMarker({
  id,
  journal,
  active,
  onPick,
}: {
  id: LegendId;
  journal: LegendJournal | undefined;
  active: boolean;
  onPick: PickHandler;
}) {
  const [x, z] = legendPoint(journal, id);
  const heard = journal?.steps[id] !== undefined;
  const visible = heard && active;
  return (
    <>
      <group
        name={`urban-legend-${id}`}
        position={[x, 0.16, z]}
        onClick={(event) => {
          if (event.delta > 6) return;
          event.stopPropagation();
          onPick([x, z]);
        }}
      >
        <mesh position={[0, 0.35, 0]}>
          <cylinderGeometry args={[0.12, 0.2, 0.7, 8]} />
          <meshStandardMaterial color="#554369" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.74, 0]}>
          <boxGeometry args={[0.65, 0.1, 0.48]} />
          <meshStandardMaterial color="#cfaa72" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.83, 0]}>
          <boxGeometry args={[0.36, 0.09, 0.27]} />
          <meshBasicMaterial color={visible ? "#bdf6ff" : "#f3dcac"} />
        </mesh>
        {visible &&
          id === "ghost" &&
          (journal?.quiet ? (
            <mesh position={[0, 1.15, 0]}>
              <octahedronGeometry args={[0.3]} />
              <meshBasicMaterial color="#c8f4ff" />
            </mesh>
          ) : (
            <group position={[0, 1.65, 0]}>
              <mesh position={[0, 0.42, 0]}>
                <sphereGeometry args={[0.26, 12, 8]} />
                <meshBasicMaterial
                  color="#c1ecff"
                  transparent
                  opacity={0.58}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[0, -0.16, 0]}>
                <coneGeometry args={[0.45, 1, 12]} />
                <meshBasicMaterial
                  color="#b5d7ff"
                  transparent
                  opacity={0.46}
                  depthWrite={false}
                />
              </mesh>
            </group>
          ))}
        {visible &&
          id === "lights" &&
          [0.55, 0.9, 1.3].map((radius) => (
            <mesh
              key={radius}
              rotation-x={-Math.PI / 2}
              position={[0, 0.03, 0]}
            >
              <ringGeometry args={[radius, radius + 0.04, 24]} />
              <meshBasicMaterial color="#67f5d8" />
            </mesh>
          ))}
      </group>
      {/* Actual roof of the 30 m Skylark tower, recording station below. */}
      {visible && id === "signal" && (
        <mesh position={[172, 31, -27]} name="urban-legend-rooftop-signal">
          <sphereGeometry args={[1.1, 12, 8]} />
          <meshBasicMaterial color="#9bedff" />
        </mesh>
      )}
    </>
  );
}
/** Physical inspections are on foot, outside a walk-in and on the ground. */
function eligible(player: Player): boolean {
  return (
    Math.abs(player.pos.y) <= 0.8 &&
    !player.seat &&
    !player.ride &&
    !driving.session &&
    !driving.passenger
  );
}

export function UrbanLegendClues({
  player,
  onPick,
}: {
  player: Player;
  onPick: PickHandler;
}) {
  const venue = useWalkInVenue();
  const journal = secretDesk.use().journal?.legends;
  const hour = useCityHour();
  const { rain } = useCityWeather();
  const [visible, setVisible] = useState<LegendId | null>(null);
  const rendered = useRef<LegendId | null>(null);
  useEffect(() => {
    urbanLegendDesk.set({
      take: (id) => {
        const current = secretDesk.get().journal?.legends;
        const desk = urbanLegendDesk.get();
        const position = player.walk.pos;
        if (
          !desk.inspect ||
          !eligible(player) ||
          walkInVenueAt(...position) ||
          nearbyLegend(current, position) !== id
        )
          return "unavailable";
        const time = { hour: cityHour(), rain: readWeather().rain };
        if (current?.steps[id] === 2) return "unavailable";
        if (inspectLegend(current, id, position, time) === current)
          return "miss";
        return desk.inspect(id, position, time) ? "recorded" : "unavailable";
      },
    });
    return () =>
      urbanLegendDesk.set({ near: null, landmark: null, take: null });
  }, [player]);
  useFrame(() => {
    const current = secretDesk.get().journal?.legends;
    const position = player.walk.pos;
    const marker = nearbyLegend(current, position, 38);
    if (
      rendered.current !== marker ||
      urbanLegendDesk.get().landmark !== marker
    ) {
      rendered.current = marker;
      setVisible(marker);
      urbanLegendDesk.set({ landmark: marker });
    }
    const near =
      !venue && eligible(player) ? nearbyLegend(current, position) : null;
    if (near !== urbanLegendDesk.get().near) urbanLegendDesk.set({ near });
  });
  return visible ? (
    <LegendMarker
      id={visible}
      journal={journal}
      active={activeLegend(visible, { hour, rain })}
      onPick={onPick}
    />
  ) : null;
}
