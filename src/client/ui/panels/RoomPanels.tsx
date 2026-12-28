// Which game controls each room shows, lazily imported so a room's panels load
// with the room, not up front. Rooms with several games get a tab row
// (`games`); a game left running in one tab keeps going in its own store.

import { Button } from "../kit/index.ts";
import { lazy, Suspense, useState, type ComponentType } from "react";
import type { RoomId } from "../../../game/rooms.ts";

const panel = <K extends string>(
  load: () => Promise<Record<K, ComponentType>>,
  name: K,
) => lazy(() => load().then((m) => ({ default: m[name] })));

/** A room with more than one game: a row of tabs picks whose controls show
 * (a game left running keeps going in its own store). */
const games = (...list: [label: string, Panel: ComponentType][]) =>
  function Games() {
    const [pick, setPick] = useState(0);
    const Panel = list[pick]?.[1];
    return (
      <>
        <div className="game-tabs" role="group" aria-label="Games here">
          {list.map(([label], i) => (
            <Button
              key={label}
              type="button"
              aria-pressed={i === pick}
              onClick={() => setPick(i)}
            >
              {label}
            </Button>
          ))}
        </div>
        {Panel && <Panel />}
      </>
    );
  };

/** Each game room's controls, loaded with the room rather than up front. */
const PANELS: Partial<Record<RoomId, ComponentType>> = {
  "water-park": games(
    [
      "Cliff dive",
      panel(() => import("../../rooms/waterpark/DivePanel.tsx"), "DivePanel"),
    ],
    [
      "Speed slide",
      panel(() => import("../../rooms/waterpark/SlidePanel.tsx"), "SlidePanel"),
    ],
    [
      "Pool volleyball",
      panel(
        () => import("../../rooms/waterpark/PoolVolleyPanel.tsx"),
        "PoolVolleyPanel",
      ),
    ],
    [
      "Water guns",
      panel(
        () => import("../../rooms/waterpark/WaterGunPanel.tsx"),
        "WaterGunPanel",
      ),
    ],
  ),
  precinct: panel(
    () => import("../../rooms/precinct/PatrolPanel.tsx"),
    "PatrolPanel",
  ),
  "haunted-house": panel(
    () => import("../../rooms/haunted/EscapePanel.tsx"),
    "EscapePanel",
  ),
  karaoke: panel(
    () => import("../../rooms/karaoke/KaraokePanel.tsx"),
    "KaraokePanel",
  ),
  "back-room": panel(
    () => import("../../rooms/backroom/CardsPanel.tsx"),
    "CardsPanel",
  ),
  city: games(
    [
      "Driving",
      panel(
        () => import("../../city/traffic/CityDrivePanel.tsx"),
        "CityDrivePanel",
      ),
    ],
    [
      "Fishing",
      panel(
        () => import("../../rooms/marina/FishingPanel.tsx"),
        "BoardwalkFishingPanel",
      ),
    ],
  ),
  bowling: panel(
    () => import("../../rooms/bowling/BowlingPanel.tsx"),
    "BowlingPanel",
  ),
  "mini-golf": panel(
    () => import("../../rooms/minigolf/GolfPanel.tsx"),
    "GolfPanel",
  ),
  dome: panel(() => import("../../rooms/dome/HoopsPanel.tsx"), "HoopsPanel"),
  skatepark: panel(
    () => import("../../rooms/skatepark/SkatePanel.tsx"),
    "SkatePanel",
  ),
  gridiron: panel(
    () => import("../../rooms/gridiron/FieldGoalPanel.tsx"),
    "FieldGoalPanel",
  ),
  "driving-range": panel(
    () => import("../../rooms/range/RangePanel.tsx"),
    "RangePanel",
  ),
  museum: games(
    [
      "Exhibits",
      panel(
        () => import("../../rooms/museum/ExhibitsPanel.tsx"),
        "ExhibitsPanel",
      ),
    ],
    [
      "Donations",
      panel(
        () => import("../../rooms/museum/DonationsPanel.tsx"),
        "DonationsPanel",
      ),
    ],
  ),
  aquarium: games(
    [
      "Seal show",
      panel(() => import("../../rooms/aquarium/SealPanel.tsx"), "SealPanel"),
    ],
    [
      "Reef Spotter",
      panel(() => import("../../rooms/aquarium/ReefPanel.tsx"), "ReefPanel"),
    ],
  ),
  "ice-rink": games(
    [
      "Ice show",
      panel(() => import("../../rooms/icerink/ShowPanel.tsx"), "ShowPanel"),
    ],
    [
      "Curling",
      panel(
        () => import("../../rooms/icerink/CurlingPanel.tsx"),
        "CurlingPanel",
      ),
    ],
  ),
  "open-water": games(
    [
      "Dive shack",
      panel(() => import("../../rooms/ocean/ShackPanel.tsx"), "ShackPanel"),
    ],
    [
      "Fishing",
      panel(
        () => import("../../rooms/marina/FishingPanel.tsx"),
        "OpenWaterFishingPanel",
      ),
    ],
  ),
  "reef-dive": panel(
    () => import("../../rooms/ocean/DivePanel.tsx"),
    "DivePanel",
  ),
  "mermaid-cove": panel(
    () => import("../../rooms/cove/SirenPanel.tsx"),
    "SirenPanel",
  ),
  catwalk: panel(
    () => import("../../rooms/catwalk/RunwayPanel.tsx"),
    "RunwayPanel",
  ),
  courtside: panel(
    () => import("../../rooms/courtside/TennisPanel.tsx"),
    "TennisPanel",
  ),
  marina: games(
    [
      "Fishing",
      panel(
        () => import("../../rooms/marina/FishingPanel.tsx"),
        "FishingPanel",
      ),
    ],
    [
      "Jet-ski race",
      panel(() => import("../../rooms/marina/JetSkiPanel.tsx"), "JetSkiPanel"),
    ],
  ),
  gym: panel(() => import("../../rooms/gym/RoutinePanel.tsx"), "RoutinePanel"),
  stadium: panel(
    () => import("../../rooms/stadium/PenaltyPanel.tsx"),
    "PenaltyPanel",
  ),
  "music-studio": panel(
    () => import("../../rooms/studio/StudioPanel.tsx"),
    "StudioPanel",
  ),
  paintball: panel(
    () => import("../../rooms/lasertag/LaserTagPanel.tsx"),
    "PaintballPanel",
  ),
  zoo: games(
    [
      "Photo hunt",
      panel(() => import("../../rooms/zoo/SafariPanel.tsx"), "SafariPanel"),
    ],
    [
      "Feeding time",
      panel(() => import("../../rooms/zoo/FeedingPanel.tsx"), "FeedingPanel"),
    ],
    [
      "Adopt a pet",
      panel(() => import("../../rooms/zoo/PetPanel.tsx"), "PetPanel"),
    ],
    [
      "Pet show",
      panel(() => import("../../rooms/zoo/PetShowPanel.tsx"), "PetShowPanel"),
    ],
  ),
  "sushi-bar": panel(
    () => import("../../rooms/sushi/SushiPanel.tsx"),
    "SushiPanel",
  ),
  "ramen-shop": panel(
    () => import("../../rooms/food/RamenPanel.tsx"),
    "RamenPanel",
  ),
  "kamayan-hall": panel(
    () => import("../../rooms/food/CookOffPanel.tsx"),
    "CookOffPanel",
  ),
  "halo-halo-cafe": panel(
    () => import("../../rooms/food/HaloHaloPanel.tsx"),
    "HaloHaloPanel",
  ),
  "boba-matcha": panel(
    () => import("../../rooms/food/BobaPanel.tsx"),
    "BobaPanel",
  ),
  salon: panel(() => import("../../rooms/salon/NailPanel.tsx"), "NailPanel"),
  "wine-bar": panel(
    () => import("../../rooms/cellar/PourPanel.tsx"),
    "PourPanel",
  ),
  "boardwalk-arcade": panel(
    () => import("../../rooms/boardwalk/SkeePanel.tsx"),
    "SkeePanel",
  ),
  "surf-shack": panel(
    () => import("../../rooms/surf/SurfPanel.tsx"),
    "SurfPanel",
  ),
  pottery: games(
    [
      "Pottery",
      panel(
        () => import("../../rooms/pottery/PotteryPanel.tsx"),
        "PotteryPanel",
      ),
    ],
    [
      "Craft workshop",
      panel(() => import("../../rooms/crafting/CraftPanel.tsx"), "CraftPanel"),
    ],
  ),
  gallery: panel(
    () => import("../../rooms/gallery/PaintPanel.tsx"),
    "PaintPanel",
  ),
  florist: panel(
    () => import("../../rooms/florist/BouquetPanel.tsx"),
    "BouquetPanel",
  ),
  patisserie: panel(
    () => import("../../rooms/patisserie/TowerPanel.tsx"),
    "TowerPanel",
  ),
  "espresso-lab": panel(
    () => import("../../rooms/espresso/BaristaPanel.tsx"),
    "BaristaPanel",
  ),
  "laser-tag": games(
    [
      "Laser tag",
      panel(
        () => import("../../rooms/lasertag/LaserTagPanel.tsx"),
        "LaserTagPanel",
      ),
    ],
    [
      "Target range",
      panel(() => import("../../rooms/lasertag/RangePanel.tsx"), "RangePanel"),
    ],
  ),
  speedway: panel(
    () => import("../../rooms/speedway/SpeedwayPanels.tsx"),
    "SpeedwayPanels",
  ),
  farm: games(
    [
      "Farm",
      panel(() => import("../../rooms/farm/FarmPanel.tsx"), "FarmPanel"),
    ],
    [
      "Fishing",
      panel(
        () => import("../../rooms/marina/FishingPanel.tsx"),
        "FarmFishingPanel",
      ),
    ],
  ),
  forest: panel(
    () => import("../../rooms/marina/FishingPanel.tsx"),
    "ForestFishingPanel",
  ),
  garden: panel(
    () => import("../../rooms/garden/GardenPanel.tsx"),
    "GardenPanel",
  ),
  "hotel-rooftop": panel(
    () => import("../../rooms/stargazing/SkyPanel.tsx"),
    "SkyPanel",
  ),
};

/**
 * The game controls for `room`, or nothing for rooms without a game. Renders
 * nothing while the panel's chunk loads.
 */
export function RoomPanel({ room }: { room: RoomId }) {
  const Panel = PANELS[room];
  return Panel ? (
    <Suspense fallback={null}>
      <Panel />
    </Suspense>
  ) : null;
}
