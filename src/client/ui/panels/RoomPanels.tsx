// Which game controls each room shows, lazily imported so a room's panels load
// with the room, not up front. Rooms with several games get a tab row
// (`games`); only the picked tab's panel is mounted, so a game left running
// keeps going only if its state lives in its own store. `RoomPanel` is mounted
// by `hud/Overlay.tsx` with the current venue. The panels themselves live next
// to their rooms under `src/client/rooms/` and `src/client/city/`.

import { Button } from "../kit/index.ts";
import { lazy, useState, type ComponentType } from "react";
import { LazyPanel } from "../hud/ReloadBoundary.tsx";
import type { RoomId } from "../../../game/rooms.ts";

/** A lazy component for the export `name` of a dynamically imported module. */
const panel = <K extends string>(
  load: () => Promise<Record<K, ComponentType>>,
  name: K,
) => lazy(() => load().then((m) => ({ default: m[name] })));

/** A room with more than one game: a row of tabs (first game selected) picks
 * whose controls show. Takes `[tab label, panel]` pairs in tab order. */
const games = (...list: [label: string, Panel: ComponentType][]) =>
  function Games() {
    const [pick, setPick] = useState(0);
    const picked = list[pick];
    const label = picked?.[0];
    const Panel = picked?.[1];
    return (
      <>
        <div className="game-tabs" role="group" aria-label="Games here">
          {list.map(([tabLabel], i) => (
            <Button
              key={tabLabel}
              type="button"
              aria-pressed={i === pick}
              onClick={() => setPick(i)}
            >
              {tabLabel}
            </Button>
          ))}
        </div>
        {Panel && (
          <LazyPanel key={label}>
            <Panel />
          </LazyPanel>
        )}
      </>
    );
  };

/** Each game room's controls, loaded with the room rather than up front. A
 * room absent from the map has no panel (its games open from the dock). */
const PANELS: Partial<Record<RoomId, ComponentType>> = {
  "water-park": games(
    [
      "Cliff dive",
      panel(
        () => import("../../rooms/water/waterpark/DivePanel.tsx"),
        "DivePanel",
      ),
    ],
    [
      "Speed slide",
      panel(
        () => import("../../rooms/water/waterpark/SlidePanel.tsx"),
        "SlidePanel",
      ),
    ],
    [
      "Pool volleyball",
      panel(
        () => import("../../rooms/water/waterpark/PoolVolleyPanel.tsx"),
        "PoolVolleyPanel",
      ),
    ],
    [
      "Water guns",
      panel(
        () => import("../../rooms/water/waterpark/WaterGunPanel.tsx"),
        "WaterGunPanel",
      ),
    ],
  ),
  precinct: panel(
    () => import("../../rooms/civic/precinct/PatrolPanel.tsx"),
    "PatrolPanel",
  ),
  "haunted-house": panel(
    () => import("../../rooms/activities/haunted/EscapePanel.tsx"),
    "EscapePanel",
  ),
  karaoke: panel(
    () => import("../../rooms/nightlife/karaoke/KaraokePanel.tsx"),
    "KaraokePanel",
  ),
  "back-room": panel(
    () => import("../../rooms/nightlife/backroom/CardsPanel.tsx"),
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
        () => import("../../rooms/water/marina/FishingPanel.tsx"),
        "BoardwalkFishingPanel",
      ),
    ],
  ),
  bowling: panel(
    () => import("../../rooms/activities/bowling/BowlingPanel.tsx"),
    "BowlingPanel",
  ),
  "mini-golf": panel(
    () => import("../../rooms/water/minigolf/GolfPanel.tsx"),
    "GolfPanel",
  ),
  dome: panel(
    () => import("../../rooms/activities/dome/HoopsPanel.tsx"),
    "HoopsPanel",
  ),
  skatepark: panel(
    () => import("../../rooms/activities/skatepark/SkatePanel.tsx"),
    "SkatePanel",
  ),
  gridiron: panel(
    () => import("../../rooms/activities/gridiron/FieldGoalPanel.tsx"),
    "FieldGoalPanel",
  ),
  "driving-range": panel(
    () => import("../../rooms/activities/range/RangePanel.tsx"),
    "RangePanel",
  ),
  museum: games(
    [
      "Exhibits",
      panel(
        () => import("../../rooms/activities/museum/ExhibitsPanel.tsx"),
        "ExhibitsPanel",
      ),
    ],
    [
      "Donations",
      panel(
        () => import("../../rooms/activities/museum/DonationsPanel.tsx"),
        "DonationsPanel",
      ),
    ],
  ),
  aquarium: games(
    [
      "Seal show",
      panel(
        () => import("../../rooms/water/aquarium/SealPanel.tsx"),
        "SealPanel",
      ),
    ],
    [
      "Reef Spotter",
      panel(
        () => import("../../rooms/water/aquarium/ReefPanel.tsx"),
        "ReefPanel",
      ),
    ],
  ),
  "ice-rink": games(
    [
      "Ice show",
      panel(
        () => import("../../rooms/activities/icerink/ShowPanel.tsx"),
        "ShowPanel",
      ),
    ],
    [
      "Curling",
      panel(
        () => import("../../rooms/activities/icerink/CurlingPanel.tsx"),
        "CurlingPanel",
      ),
    ],
  ),
  "open-water": games(
    [
      "Dive shack",
      panel(
        () => import("../../rooms/water/ocean/ShackPanel.tsx"),
        "ShackPanel",
      ),
    ],
    [
      "Fishing",
      panel(
        () => import("../../rooms/water/marina/FishingPanel.tsx"),
        "OpenWaterFishingPanel",
      ),
    ],
  ),
  "reef-dive": panel(
    () => import("../../rooms/water/ocean/DivePanel.tsx"),
    "DivePanel",
  ),
  "mermaid-cove": panel(
    () => import("../../rooms/water/cove/SirenPanel.tsx"),
    "SirenPanel",
  ),
  catwalk: panel(
    () => import("../../rooms/activities/catwalk/RunwayPanel.tsx"),
    "RunwayPanel",
  ),
  pulse: panel(
    () => import("../../rooms/nightlife/pulse/BattleHud.tsx"),
    "PulseBattlePanel",
  ),
  "roller-rink": panel(
    () => import("../../rooms/nightlife/pulse/BattleHud.tsx"),
    "RinkBattlePanel",
  ),
  courtside: panel(
    () => import("../../rooms/activities/courtside/TennisPanel.tsx"),
    "TennisPanel",
  ),
  marina: games(
    [
      "Fishing",
      panel(
        () => import("../../rooms/water/marina/FishingPanel.tsx"),
        "FishingPanel",
      ),
    ],
    [
      "Derby",
      panel(
        () => import("../../rooms/water/marina/DerbyPanel.tsx"),
        "DerbyPanel",
      ),
    ],
    [
      "Jet-ski race",
      panel(
        () => import("../../rooms/water/marina/JetSkiPanel.tsx"),
        "JetSkiPanel",
      ),
    ],
  ),
  gym: panel(
    () => import("../../rooms/activities/gym/RoutinePanel.tsx"),
    "RoutinePanel",
  ),
  stadium: panel(
    () => import("../../rooms/activities/stadium/PenaltyPanel.tsx"),
    "PenaltyPanel",
  ),
  "music-studio": panel(
    () => import("../../rooms/activities/studio/StudioPanel.tsx"),
    "StudioPanel",
  ),
  paintball: panel(
    () => import("../../rooms/activities/lasertag/LaserTagPanel.tsx"),
    "PaintballPanel",
  ),
  zoo: games(
    [
      "Photo hunt",
      panel(
        () => import("../../rooms/activities/zoo/SafariPanel.tsx"),
        "SafariPanel",
      ),
    ],
    [
      "Feeding time",
      panel(
        () => import("../../rooms/activities/zoo/FeedingPanel.tsx"),
        "FeedingPanel",
      ),
    ],
    [
      "Adopt a pet",
      panel(
        () => import("../../rooms/activities/zoo/PetPanel.tsx"),
        "PetPanel",
      ),
    ],
    [
      "Pet show",
      panel(
        () => import("../../rooms/activities/zoo/PetShowPanel.tsx"),
        "PetShowPanel",
      ),
    ],
  ),
  "sushi-bar": panel(
    () => import("../../rooms/shops/sushi/SushiPanel.tsx"),
    "SushiPanel",
  ),
  "ramen-shop": panel(
    () => import("../../rooms/shops/food/RamenPanel.tsx"),
    "RamenPanel",
  ),
  "kamayan-hall": panel(
    () => import("../../rooms/shops/food/CookOffPanel.tsx"),
    "CookOffPanel",
  ),
  "halo-halo-cafe": panel(
    () => import("../../rooms/shops/food/HaloHaloPanel.tsx"),
    "HaloHaloPanel",
  ),
  "boba-matcha": panel(
    () => import("../../rooms/shops/food/BobaPanel.tsx"),
    "BobaPanel",
  ),
  salon: panel(
    () => import("../../rooms/shops/salon/NailPanel.tsx"),
    "NailPanel",
  ),
  "wine-bar": panel(
    () => import("../../rooms/nightlife/cellar/PourPanel.tsx"),
    "PourPanel",
  ),
  "boardwalk-arcade": panel(
    () => import("../../rooms/water/boardwalk/SkeePanel.tsx"),
    "SkeePanel",
  ),
  "surf-shack": panel(
    () => import("../../rooms/water/surf/SurfPanel.tsx"),
    "SurfPanel",
  ),
  pottery: games(
    [
      "Pottery",
      panel(
        () => import("../../rooms/activities/pottery/PotteryPanel.tsx"),
        "PotteryPanel",
      ),
    ],
    [
      "Craft workshop",
      panel(
        () => import("../../rooms/home/crafting/CraftPanel.tsx"),
        "CraftPanel",
      ),
    ],
  ),
  gallery: games(
    [
      "Easel",
      panel(
        () => import("../../rooms/activities/gallery/PaintPanel.tsx"),
        "PaintPanel",
      ),
    ],
    [
      "Consignment",
      panel(
        () => import("../../rooms/activities/gallery/ConsignPanel.tsx"),
        "ConsignPanel",
      ),
    ],
    [
      "Legal mural wall",
      panel(
        () => import("../../rooms/activities/gallery/MuralPanel.tsx"),
        "MuralPanel",
      ),
    ],
  ),
  florist: panel(
    () => import("../../rooms/shops/florist/BouquetPanel.tsx"),
    "BouquetPanel",
  ),
  patisserie: panel(
    () => import("../../rooms/shops/patisserie/TowerPanel.tsx"),
    "TowerPanel",
  ),
  "espresso-lab": panel(
    () => import("../../rooms/shops/espresso/BaristaPanel.tsx"),
    "BaristaPanel",
  ),
  "laser-tag": games(
    [
      "Laser tag",
      panel(
        () => import("../../rooms/activities/lasertag/LaserTagPanel.tsx"),
        "LaserTagPanel",
      ),
    ],
    [
      "Target range",
      panel(
        () => import("../../rooms/activities/lasertag/RangePanel.tsx"),
        "RangePanel",
      ),
    ],
  ),
  speedway: panel(
    () => import("../../rooms/activities/speedway/SpeedwayPanels.tsx"),
    "SpeedwayPanels",
  ),
  farm: games(
    [
      "Farm",
      panel(
        () => import("../../rooms/activities/farm/FarmPanel.tsx"),
        "FarmPanel",
      ),
    ],
    [
      "Fishing",
      panel(
        () => import("../../rooms/water/marina/FishingPanel.tsx"),
        "FarmFishingPanel",
      ),
    ],
  ),
  forest: panel(
    () => import("../../rooms/water/marina/FishingPanel.tsx"),
    "ForestFishingPanel",
  ),
  garden: panel(
    () => import("../../rooms/activities/garden/GardenPanel.tsx"),
    "GardenPanel",
  ),
  market: panel(
    () => import("../../rooms/shops/market/ProduceSellPanel.tsx"),
    "ProduceSellPanel",
  ),
  "hotel-rooftop": panel(
    () => import("../../rooms/activities/stargazing/SkyPanel.tsx"),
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
    <LazyPanel key={room}>
      <Panel />
    </LazyPanel>
  ) : null;
}
