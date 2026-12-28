// Which game controls each room shows, lazily imported so a room's panels load
// with the room, not up front. Rooms with several games get a tab row
// (`games`); a game left running in one tab keeps going in its own store.

import { Button } from "./kit/index.ts";
import { lazy, Suspense, useState, type ComponentType } from "react";
import type { RoomId } from "../../game/rooms.ts";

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
      panel(
        () => import("../rooms/water/waterpark/DivePanel.tsx"),
        "DivePanel",
      ),
    ],
    [
      "Speed slide",
      panel(
        () => import("../rooms/water/waterpark/SlidePanel.tsx"),
        "SlidePanel",
      ),
    ],
    [
      "Pool volleyball",
      panel(
        () => import("../rooms/water/waterpark/PoolVolleyPanel.tsx"),
        "PoolVolleyPanel",
      ),
    ],
    [
      "Water guns",
      panel(
        () => import("../rooms/water/waterpark/WaterGunPanel.tsx"),
        "WaterGunPanel",
      ),
    ],
  ),
  precinct: panel(
    () => import("../rooms/civic/precinct/PatrolPanel.tsx"),
    "PatrolPanel",
  ),
  "haunted-house": panel(
    () => import("../rooms/outdoors/haunted/EscapePanel.tsx"),
    "EscapePanel",
  ),
  karaoke: panel(
    () => import("../rooms/nightlife/karaoke/KaraokePanel.tsx"),
    "KaraokePanel",
  ),
  "back-room": panel(
    () => import("../rooms/nightlife/backroom/CardsPanel.tsx"),
    "CardsPanel",
  ),
  city: games(
    [
      "Driving",
      panel(() => import("../city/CityDrivePanel.tsx"), "CityDrivePanel"),
    ],
    [
      "Fishing",
      panel(
        () => import("../rooms/water/marina/FishingPanel.tsx"),
        "BoardwalkFishingPanel",
      ),
    ],
  ),
  bowling: panel(
    () => import("../rooms/outdoors/bowling/BowlingPanel.tsx"),
    "BowlingPanel",
  ),
  "mini-golf": panel(
    () => import("../rooms/water/minigolf/GolfPanel.tsx"),
    "GolfPanel",
  ),
  dome: panel(
    () => import("../rooms/outdoors/dome/HoopsPanel.tsx"),
    "HoopsPanel",
  ),
  skatepark: panel(
    () => import("../rooms/outdoors/skatepark/SkatePanel.tsx"),
    "SkatePanel",
  ),
  gridiron: panel(
    () => import("../rooms/outdoors/gridiron/FieldGoalPanel.tsx"),
    "FieldGoalPanel",
  ),
  "driving-range": panel(
    () => import("../rooms/outdoors/range/RangePanel.tsx"),
    "RangePanel",
  ),
  museum: games(
    [
      "Exhibits",
      panel(
        () => import("../rooms/outdoors/museum/ExhibitsPanel.tsx"),
        "ExhibitsPanel",
      ),
    ],
    [
      "Donations",
      panel(
        () => import("../rooms/outdoors/museum/DonationsPanel.tsx"),
        "DonationsPanel",
      ),
    ],
  ),
  aquarium: games(
    [
      "Seal show",
      panel(() => import("../rooms/water/aquarium/SealPanel.tsx"), "SealPanel"),
    ],
    [
      "Reef Spotter",
      panel(() => import("../rooms/water/aquarium/ReefPanel.tsx"), "ReefPanel"),
    ],
  ),
  "ice-rink": games(
    [
      "Ice show",
      panel(
        () => import("../rooms/outdoors/icerink/ShowPanel.tsx"),
        "ShowPanel",
      ),
    ],
    [
      "Curling",
      panel(
        () => import("../rooms/outdoors/icerink/CurlingPanel.tsx"),
        "CurlingPanel",
      ),
    ],
  ),
  "open-water": games(
    [
      "Dive shack",
      panel(() => import("../rooms/water/ocean/ShackPanel.tsx"), "ShackPanel"),
    ],
    [
      "Fishing",
      panel(
        () => import("../rooms/water/marina/FishingPanel.tsx"),
        "OpenWaterFishingPanel",
      ),
    ],
  ),
  "reef-dive": panel(
    () => import("../rooms/water/ocean/DivePanel.tsx"),
    "DivePanel",
  ),
  "mermaid-cove": panel(
    () => import("../rooms/water/cove/SirenPanel.tsx"),
    "SirenPanel",
  ),
  catwalk: panel(
    () => import("../rooms/outdoors/catwalk/RunwayPanel.tsx"),
    "RunwayPanel",
  ),
  courtside: panel(
    () => import("../rooms/outdoors/courtside/TennisPanel.tsx"),
    "TennisPanel",
  ),
  marina: games(
    [
      "Fishing",
      panel(
        () => import("../rooms/water/marina/FishingPanel.tsx"),
        "FishingPanel",
      ),
    ],
    [
      "Jet-ski race",
      panel(
        () => import("../rooms/water/marina/JetSkiPanel.tsx"),
        "JetSkiPanel",
      ),
    ],
  ),
  gym: panel(
    () => import("../rooms/outdoors/gym/RoutinePanel.tsx"),
    "RoutinePanel",
  ),
  stadium: panel(
    () => import("../rooms/outdoors/stadium/PenaltyPanel.tsx"),
    "PenaltyPanel",
  ),
  "music-studio": panel(
    () => import("../rooms/outdoors/studio/StudioPanel.tsx"),
    "StudioPanel",
  ),
  paintball: panel(
    () => import("../rooms/outdoors/lasertag/LaserTagPanel.tsx"),
    "PaintballPanel",
  ),
  zoo: games(
    [
      "Photo hunt",
      panel(
        () => import("../rooms/outdoors/zoo/SafariPanel.tsx"),
        "SafariPanel",
      ),
    ],
    [
      "Feeding time",
      panel(
        () => import("../rooms/outdoors/zoo/FeedingPanel.tsx"),
        "FeedingPanel",
      ),
    ],
    [
      "Adopt a pet",
      panel(() => import("../rooms/outdoors/zoo/PetPanel.tsx"), "PetPanel"),
    ],
    [
      "Pet show",
      panel(
        () => import("../rooms/outdoors/zoo/PetShowPanel.tsx"),
        "PetShowPanel",
      ),
    ],
  ),
  "sushi-bar": panel(
    () => import("../rooms/dining/sushi/SushiPanel.tsx"),
    "SushiPanel",
  ),
  "ramen-shop": panel(
    () => import("../rooms/dining/food/RamenPanel.tsx"),
    "RamenPanel",
  ),
  "kamayan-hall": panel(
    () => import("../rooms/dining/food/CookOffPanel.tsx"),
    "CookOffPanel",
  ),
  "halo-halo-cafe": panel(
    () => import("../rooms/dining/food/HaloHaloPanel.tsx"),
    "HaloHaloPanel",
  ),
  "boba-matcha": panel(
    () => import("../rooms/dining/food/BobaPanel.tsx"),
    "BobaPanel",
  ),
  salon: panel(
    () => import("../rooms/dining/salon/NailPanel.tsx"),
    "NailPanel",
  ),
  "wine-bar": panel(
    () => import("../rooms/nightlife/cellar/PourPanel.tsx"),
    "PourPanel",
  ),
  "boardwalk-arcade": panel(
    () => import("../rooms/water/boardwalk/SkeePanel.tsx"),
    "SkeePanel",
  ),
  "surf-shack": panel(
    () => import("../rooms/water/surf/SurfPanel.tsx"),
    "SurfPanel",
  ),
  pottery: games(
    [
      "Pottery",
      panel(
        () => import("../rooms/outdoors/pottery/PotteryPanel.tsx"),
        "PotteryPanel",
      ),
    ],
    [
      "Craft workshop",
      panel(
        () => import("../rooms/home/crafting/CraftPanel.tsx"),
        "CraftPanel",
      ),
    ],
  ),
  gallery: panel(
    () => import("../rooms/outdoors/gallery/PaintPanel.tsx"),
    "PaintPanel",
  ),
  florist: panel(
    () => import("../rooms/dining/florist/BouquetPanel.tsx"),
    "BouquetPanel",
  ),
  patisserie: panel(
    () => import("../rooms/dining/patisserie/TowerPanel.tsx"),
    "TowerPanel",
  ),
  "espresso-lab": panel(
    () => import("../rooms/dining/espresso/BaristaPanel.tsx"),
    "BaristaPanel",
  ),
  "laser-tag": games(
    [
      "Laser tag",
      panel(
        () => import("../rooms/outdoors/lasertag/LaserTagPanel.tsx"),
        "LaserTagPanel",
      ),
    ],
    [
      "Target range",
      panel(
        () => import("../rooms/outdoors/lasertag/RangePanel.tsx"),
        "RangePanel",
      ),
    ],
  ),
  speedway: panel(
    () => import("../rooms/outdoors/speedway/SpeedwayPanels.tsx"),
    "SpeedwayPanels",
  ),
  farm: games(
    [
      "Farm",
      panel(() => import("../rooms/outdoors/farm/FarmPanel.tsx"), "FarmPanel"),
    ],
    [
      "Fishing",
      panel(
        () => import("../rooms/water/marina/FishingPanel.tsx"),
        "FarmFishingPanel",
      ),
    ],
  ),
  forest: panel(
    () => import("../rooms/water/marina/FishingPanel.tsx"),
    "ForestFishingPanel",
  ),
  garden: panel(
    () => import("../rooms/outdoors/garden/GardenPanel.tsx"),
    "GardenPanel",
  ),
  "hotel-rooftop": panel(
    () => import("../rooms/outdoors/stargazing/SkyPanel.tsx"),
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
