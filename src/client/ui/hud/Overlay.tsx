// The 2D HUD over the 3D world: the venue header and hint, coins, the closet
// (the Mirror tabs), shop and game panels, the city map, the Plate Rush phone
// app, and the dock of room actions, moods and camera views. `App.tsx` owns the
// game state and mounts this once, passing state and setters in as props; the
// overlay keeps only UI state. Room-specific panels and buttons are switched on
// by room id here (`room` is the transport room; `venue` is the walk-in venue
// the player is inside, or the room itself). Opening the closet reframes the
// camera and restores the old view on close. Most panels are lazy-imported, each
// behind its own `LazyPanel` so one failed download cannot blank the game.

import { activeTier, allows, byTier } from "../../../game/core/age.ts";
import type { ClosetSave } from "../../../game/avatar/closet.ts";
import type { ShiftsSave } from "../../../game/economy/shifts.ts";
import type { Progression } from "../../../game/progression/progression.ts";
import { ActionDock, DockAction } from "./ActionDock.tsx";
import { LazyPanel } from "./ReloadBoundary.tsx";
import { lazy, useEffect, useRef, useState, type ComponentProps } from "react";
import {
  type Look,
  type Mood,
  type SwimLook,
} from "../../../game/avatar/look.ts";
import type { DanceMoveId, Holds } from "../../../game/dance/moves.ts";
import { type Intensity } from "../../../game/effects/buzz.ts";
import type { Graphics } from "../../../game/graphics.ts";
import { driving } from "../../world/driving.ts";
import { collectionsBook } from "../state/collectionsBook.ts";
import { openStreak } from "./Streak.tsx";
import { GameMenu, MenuButton, closeMenu } from "../menus/GameMenu.tsx";
import { Button } from "../kit/index.ts";
import type { ContractSession } from "../../../game/economy/contractSession.ts";
import type { CrimeSave } from "../../../game/crime/record.ts";
import type { Caught } from "../panels/ShopliftPanel.tsx";
import { VendingPanel } from "../../vending/VendingPanel.tsx";
import { driverSays, taxiRide } from "../../city/traffic/taxiStore.ts";
import {
  fareFor,
  planRoute,
  routeLength,
} from "../../../game/city/traffic/taxi.ts";
import type { ParkedCar } from "../../../game/city/traffic/drive.ts";
import type { RoomId, Spawn } from "../../../game/rooms.ts";
import { type BodyShape } from "../../../game/avatar/body.ts";
import {
  type PurchaseResult,
  type ShopId,
} from "../../../game/economy/shop.ts";
import { drink } from "../../effects/drunk.ts";
import { consumeFood } from "../../food/store.ts";
import {
  serviceIsOpen,
  useServiceStatus,
} from "../../city/weather/daylight.ts";
import { PRICES } from "../../../game/venues/dining/market.ts";
import { take } from "../../effects/high.ts";
import type { MinigameId } from "../../../game/hotspots.ts";
import { VIEWS, type View } from "../../world/CameraRig.tsx";
import {
  clearCityMapRequest,
  useCityMapRequest,
} from "../state/cityMapRequest.ts";
import { RoomPanel } from "../panels/RoomPanels.tsx";
import { setSkates, skates, SKATE_ROOMS } from "../../world/skates.ts";
import { closeShop, openShop, shopRequest } from "../state/shopRequest.ts";
import type { PhotoContext } from "../../../game/photo/photoAssignments.ts";
import { cityHour, readWeather } from "../../city/weather/daylight.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { takePhoto } from "../../world/photoRequest.ts";
import { STORES as GALLERIA_STORES } from "../../../game/venues/outdoors/galleria.ts";
import {
  CocktailIcon,
  CollectionsIcon,
  FriendsIcon,
  MapIcon,
  PhotoIcon,
  PlateIcon,
  RideIcon,
  SkateIcon,
  SoundIcon,
  SoundOffIcon,
  StreakIcon,
} from "../icons.tsx";
import { holdChatSlot } from "../panels/ChatBar.tsx";
import { MoodSwitch } from "./MoodSwitch.tsx";
import type { ChallengeSave } from "../../../game/economy/challenges.ts";
import type { MirrorTab } from "../wardrobe/MirrorPanel.tsx";

import { seatsIn } from "../../../game/seats.ts";
import { seatRequest } from "../../world/Seats.tsx";
import {
  NEIGHBORHOOD_NAMES,
  useNeighborhood,
  useVenue,
} from "../../city/here.ts";
import { Segmented } from "../controls.tsx";
import { VenueGames } from "../panels/VenueGames.tsx";
import { friends } from "../../net/friends.ts";
import { ONLINE } from "../../net/online.ts";

// Panels only some rooms show, loaded on first render so the first page load
// stays small; each renders inside a Suspense (usually via LazyPanel) that
// shows nothing meanwhile.
const FoodHud = lazy(() =>
  import("../phone/FoodHud.tsx").then((m) => ({ default: m.FoodHud })),
);
const VenueCard = lazy(() =>
  import("./VenueCard.tsx").then((m) => ({ default: m.VenueCard })),
);
const TaxiPanel = lazy(() =>
  import("../../city/traffic/TaxiPanel.tsx").then((m) => ({
    default: m.TaxiPanel,
  })),
);
const FuelStop = lazy(() =>
  import("../../city/traffic/FuelStop.tsx").then((m) => ({
    default: m.FuelStop,
  })),
);
const InviteButton = lazy(() =>
  import("../../net/InviteButton.tsx").then((m) => ({
    default: m.InviteButton,
  })),
);
const Dressing = lazy(() =>
  import("../wardrobe/Dressing.tsx").then((m) => ({ default: m.Dressing })),
);
const DancePicker = lazy(() =>
  import("../panels/DancePicker.tsx").then((m) => ({ default: m.DancePicker })),
);
const HoldPicker = lazy(() =>
  import("../panels/DancePicker.tsx").then((m) => ({ default: m.HoldPicker })),
);
const GasMartPanel = lazy(() =>
  import("../../inventory/GasMartPanel.tsx").then((m) => ({
    default: m.GasMartPanel,
  })),
);
const PouchPanel = lazy(() =>
  import("../../inventory/PouchPanel.tsx").then((m) => ({
    default: m.PouchPanel,
  })),
);
const WeedShopPanel = lazy(() =>
  import("../../inventory/WeedShopPanel.tsx").then((m) => ({
    default: m.WeedShopPanel,
  })),
);
const SmokingPrompt = lazy(() =>
  import("../../city/street/SmokingPrompt.tsx").then((m) => ({
    default: m.SmokingPrompt,
  })),
);
const CityFindAction = lazy(() =>
  import("../../city/events/CityFindAction.tsx").then((m) => ({
    default: m.CityFindAction,
  })),
);
const CarPicker = lazy(() =>
  import("../../city/traffic/CarPicker.tsx").then((m) => ({
    default: m.CarPicker,
  })),
);
const LadderPanel = lazy(() =>
  import("../menus/ProgressionMenu.tsx").then((m) => ({
    default: m.LadderPanel,
  })),
);
const TitlePicker = lazy(() =>
  import("../menus/ProgressionMenu.tsx").then((m) => ({
    default: m.TitlePicker,
  })),
);
const ShopPanel = lazy(() =>
  import("../panels/ShopPanel.tsx").then((m) => ({ default: m.ShopPanel })),
);
const WeeklyBoards = lazy(() =>
  import("../panels/WeeklyBoards.tsx").then((m) => ({
    default: m.WeeklyBoards,
  })),
);

/**
 * Mounts the shop dialog only while a counter is open (`shopRequest`, set by
 * `openShop`) and closes it on Escape. Takes the ShopPanel's own props.
 */
function ShopPanelGate(props: ComponentProps<typeof ShopPanel>) {
  const { open } = shopRequest.use();
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeShop();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  return open ? (
    <LazyPanel onContinue={closeShop}>
      <ShopPanel {...props} />
    </LazyPanel>
  ) : null;
}

const ElPanel = lazy(() =>
  import("../../city/traffic/ElPanel.tsx").then((m) => ({
    default: m.ElPanel,
  })),
);
const VolleyStop = lazy(() =>
  import("../../city/park/VolleyStop.tsx").then((m) => ({
    default: m.VolleyStop,
  })),
);
const FieldGamesPanel = lazy(() =>
  import("../../city/park/FieldGamesPanel.tsx").then((m) => ({
    default: m.FieldGamesPanel,
  })),
);
const ParkPanel = lazy(() =>
  import("../../city/park/ParkPanel.tsx").then((m) => ({
    default: m.ParkPanel,
  })),
);
const BandPanel = lazy(() =>
  import("../../city/events/BandPanel.tsx").then((m) => ({
    default: m.BandPanel,
  })),
);
const BusPanel = lazy(() =>
  import("../../city/traffic/BusPanel.tsx").then((m) => ({
    default: m.BusPanel,
  })),
);
const FoodVendorPanel = lazy(() =>
  import("../../city/street/FoodVendorPanel.tsx").then((m) => ({
    default: m.FoodVendorPanel,
  })),
);
const DealershipPanel = lazy(() =>
  import("../../city/traffic/DealershipPanel.tsx").then((m) => ({
    default: m.DealershipPanel,
  })),
);
const RecordPlayer = lazy(() =>
  import("../../city/events/RecordsPanel.tsx").then((m) => ({
    default: m.RecordPlayer,
  })),
);
const RecordsPanel = lazy(() =>
  import("../../city/events/RecordsPanel.tsx").then((m) => ({
    default: m.RecordsPanel,
  })),
);
const PiercingPanel = lazy(() =>
  import("../panels/PiercingPanel.tsx").then((m) => ({
    default: m.PiercingPanel,
  })),
);
const DanceOffHud = lazy(() =>
  import("../../rooms/nightlife/pulse/DanceOffHud.tsx").then((m) => ({
    default: m.DanceOffHud,
  })),
);
const CityMap = lazy(() =>
  import("../panels/CityMap.tsx").then((m) => ({ default: m.CityMap })),
);
const ContractsApp = lazy(() =>
  import("../phone/ContractsApp.tsx").then((m) => ({
    default: m.ContractsApp,
  })),
);
const DeliveryApp = lazy(() =>
  import("../phone/DeliveryApp.tsx").then((m) => ({ default: m.DeliveryApp })),
);
const Mirror = lazy(() =>
  import("../wardrobe/MirrorPanel.tsx").then((m) => ({ default: m.Mirror })),
);

// The moods the player can pick from the dock. Sit and lean need furniture, so
// they are entered at a seat, not picked here (`mood` can still be "sit").
const PLAYER_MOODS: readonly { id: Mood; label: string }[] = [
  { id: "idle", label: "Idle" },
  { id: "pose", label: "Pose" },
  { id: "dance", label: "Dance" },
];

// The dim hint line under the venue name, one per room (a missing key fails
// the type check, so every new room needs an entry). `byTier(adult, teen)`
// swaps in alcohol-free wording below the adult tier.
const ROOM_HINTS: Record<RoomId, string> = {
  pottery:
    "Clay Day · Throw a pot, choose a glaze, and fire a piece for your apartment.",
  "velvet-room": "Daydaze VIP lounge. Tap the floor or use WASD to walk.",
  pulse: "Pulse. Tap the floor to walk, tap the DJ booth to play, or use WASD.",
  "violet-hour":
    "The Violet Hour. Tap the floor to walk, or chat with the regulars.",
  plaza: "The strip after dark. Walk into a glowing door.",
  "amusement-park":
    "Night carnival. Tap a boarding ring to ride, or use WASD to walk.",
  "water-park": "Swimsuits on. Tap the slide tower to ride.",
  "filipino-joint":
    "Point and Eat Kitchen. Tap the cashier for the next dish, then eat it.",
  "boba-matcha":
    "Jade Whisk and Pearl Ledger. Tap the server for a drink and sip it, or work the boba bar yourself.",
  "ube-bakery": "Purple Pandesal. Tap the baker for a treat, then eat it.",
  speedway: "Pit lane. Tap a spot to race or ride the bumper cars.",
  city: "The city after dark. Tap the street or use WASD, walk into a lit door, head south to the beach, or visit Uptown Park for field games.",
  apartment:
    "Your flat. Use the decorating panel to place furniture and lock the door. Tap the blue shelf to practice pocketing before you try a real shop.",
  "haunted-house":
    "The Haunted House. Find your way through the dark rooms past the ghosts, then back out to the park.",
  gridiron:
    "The Gridiron. Kick five field goals, each from further out: aim into the wind, then put your leg into it.",
  "driving-range":
    "Skyline Driving Range. Get a bucket of ten: set your backswing, strike it pure, and land them on the greens.",
  salon:
    "The Blowout Bar. Book with Dani for the salon's colors, take a chair by the mirrors, or work the nail station.",
  "video-store":
    "Rewind Video. Browse the tapes and the new releases, then play Throwback Trivia at Tasha's counter.",
  "back-room": byTier(
    "The Back Room. A speakeasy behind an unmarked door: order a drink from Odette, then take a stool or a leather booth.",
    "The Back Room. A hidden lounge behind an unmarked door: order a mocktail from Odette, then take a stool or a leather booth.",
  ),
  "wine-bar": byTier(
    "Cellar 214. A glass at the bar or a barrel table, or let Inès hand you the bottle: pour a flight of five to the line.",
    "Cellar 214. A sparkling juice at the bar or a barrel table, or let Inès hand you the bottle: pour a flight of five to the line.",
  ),
  "drive-in":
    "The Starlite Drive-In. Moon Girls is playing on the big screen: grab a picnic bench, or order from Dot at the window.",
  "boardwalk-arcade":
    "The Boardwalk Arcade. Roll nine balls of Skee-Ball up the middle lane: stop the aim, then the power. Firm and straight for the 50.",
  farm: "Sunny Acres Farm. Plant seeds, water the plots, harvest crops and sell fresh produce at the farm stand, or visit the animals in the pasture.",
  forest:
    "Larkspur Forest Trail. Follow the dirt path north through the woods, over the creek and up to the lookout. Deer, a fox and rabbits roam the clearings; tap a hiker to chat.",
  garden:
    "Suburbia Community Garden. Claim a raised bed, plant seeds, water thirsty soil, and harvest fresh produce with your neighbors.",
  "surf-shack":
    "Swell Surf Co. Grab a beach chair, or paddle out and ride a wave: lean to stay in the pocket, trick when you're charged.",
  gallery:
    "Gallery 44. Walk the show, sit on the bench, consign a pot at the desk, or paint at the easel: hang your piece and it stays on the open wall.",
  patisserie:
    "Sucre. Take a table under the chandelier, or build a macaron tower on the marble stand: drop each one dead over the last.",
  florist:
    "Petal & Stem. Pick stems from the buckets, choose a wrap and ribbon, and take a bouquet home for your apartment vase.",
  bookshop:
    "Dog-Ear Books. Browse the stacks, curl up in a wingback by the fire, and say hello to Marmalade asleep on the counter.",
  "hotel-rooftop":
    "The Marquise Rooftop. Swimsuits on, forty floors up: lie out on a lounger, sink into the hot tub, or get a drink from Simone at the pool bar.",
  "espresso-lab":
    "Espresso Lab. Grab a table, or take a shift at the barista station: build each ticket's drink from the recipe card, fast for tips.",
  "thrift-temple":
    "Thrift Temple. Tap Juno at the counter for today's find on the pedestal, half the boutique's price.",
  "tiki-bar": byTier(
    "The Coconut Grove. Order something with an umbrella from Malia, take a stool or a lounge by the fire, and watch the sun go down.",
    "The Coconut Grove. Order a coconut mocktail with an umbrella from Malia, take a stool or a lounge by the fire, and watch the sun go down.",
  ),
  "vinyl-vault":
    "Vinyl Vault. Dig the crates, play a sample of any record and buy the ones you love for the record player at home.",
  "jazz-club":
    "The Midnight Horn. A four-piece band plays under the spotlight; take a candlelit table or a stool at the bar.",
  dealership:
    "Daydaze Motors. Every road car turns on its own turntable: buy one from the price list and it waits at the curb.",
  zoo: "The Daydaze Zoo. Stroll the paths past giraffes and zebras, elephants, lions and tigers, a bear and an elk, penguins and flamingos, or start a safari photo hunt or feeding time.",
  "music-studio":
    "Loft Studios. Walk up to the piano, the drums, the marimba or the floor piano and play: tap the notes or press 1 to 8.",
  paintball:
    "Splat City. Gear up for sixty seconds of speedball: mark rivals when they lean out of their bunkers, and stay behind yours.",
  market: byTier(
    "Skyline Supply. Wander the aisles, sell your produce, then grab a snack or a water at Rosa's till: either takes the edge off a buzz.",
    "Skyline Supply. Wander the aisles, sell your produce, then grab a snack or a water at Rosa's till.",
  ),
  "laser-tag":
    "Photon Zone. Suit up for a 60-second round: tag rivals when they pop out of cover, and keep cover between you when they fire.",
  "green-haze":
    "Green Haze, 18+. Light up, try an edible or sip shroom tea at the counter, then sink into a couch. Tap a friend to pass the joint.",
  piercing:
    "Ink & Needle. Pick a spot and a piece of fine jewelry at the counter; Vix does the rest.",
  museum:
    "Museo ng Little Manila. Walk the hall, or pick an exhibit from the guide to read its plaque: the bahay kubo, the jeepney, the parol and more.",
  bistro: byTier(
    "Bistro Rue Vert. Tap Élodie at the zinc for steak frites, onion soup or a kir royale.",
    "Bistro Rue Vert. Tap Élodie at the zinc for steak frites, onion soup or a cassis soda.",
  ),
  lune: "Lune Tasting Room. Take a free chair at a table for two, and tap Margot at the pass for the next course.",
  "sushi-bar":
    "Belt Sushi Yard. Tap Aiko to order, or play Sushi Catch: grab plates off the belt.",
  "ramen-shop":
    "Steam Ladle Ramen. Tap Ren for a bowl, or work the counter yourself in Ramen Rush.",
  "halo-halo-cafe":
    "Halo-Halo Haus. Tap Joy at the counter for halo-halo, ube or leche flan, or work the counter yourself.",
  "skate-diner":
    "Skate-Up Drive-In Diner. Tap Dottie at the pass to order, grab a booth or a stool, and mind the servers gliding by on skates.",
  "mermaid-cove":
    "Mermaid Cove. The mermaids sing on the shells at the waterline: sing it back, one note longer each round. Or sit on a log and watch them swim.",
  catwalk:
    "The Catwalk. Walk the runway for the judges: strut, pose and twirl as each cue's ring closes. Dress for this week's theme and the crowd rates your fit.",
  "open-water":
    "Seaside Swim. Wade in and swim out among the fish: click the water to swim there. Rent scuba gear at the dive shack, then swim into the red buoy to dive.",
  "reef-dive":
    "The reef. Swim toward the sea life to spot it: find five kinds for a prize, and explore the wreck. Watch your air, and take the ladder up when it runs low.",
  courtside:
    "The Courtside Club. Play seven points against the club pro: swing as the ball reaches you, and a perfect swing deep in a rally is a winner.",
  marina:
    "Starboard Marina. Fish off the end of the long dock: cast out, then strike the moment the bobber dips. Talk to the harbormaster for the derby, or see Coral at the yacht club.",
  yacht:
    "The Starlight. Dance under the string lights, chat with the captain, grab a mocktail from Mia, or relax in the hot tub as the yacht loops the bay.",
  "boxing-gym":
    "Glitter Gloves Boxing. Spar with the trainer or challenge a nearby player.",
  gym: "Flip City Gymnastics. Start the floor routine and press as each ring closes to stick your tumbles for the judges.",
  skatepark:
    "Concrete Wave Skatepark. Drop in on the half-pipe and time your tricks at the lip, or put on skates and roll around.",
  "roller-rink":
    "The Starlite Roller Disco. Put on skates (tap Roxy at the rental counter, or the dock button) and roll laps to the disco.",
  galleria:
    "The Starlight Galleria. Tap a clerk at Glitterbox, Gloss & Glow or Curl & Chrome to shop, grab food at the food court, or ride the escalators' view.",
  "kamayan-hall":
    "Lechon and Kamayan Hall. Grab a seat at the boodle table, tap Tess at the carving station for the next dish, or sing videoke with Tita Joy.",
  dome: "The Dome. Play Hot Shots: sixty seconds to score from the spots round the arc. Bree sells snacks courtside.",
  stadium:
    "Seaside Stadium. Take five penalties against the keeper: pick your spot, then strike.",
  "mini-golf":
    "Lagoon Links, three holes on the sand. Press Play a round: turn your aim, then time the power and putt. Leilani runs the hut.",
  "la-noche":
    "La Noche, the Latin club. The band's playing salsa: dance on the floor, take a table, or tap Yara for a drink.",
  orbit:
    "Orbit 9, a club on a space station. Dance under the window, sip a soda at the bar, play Bassline at the decks or Star Siege on the cabinet, and tap the DJ for a request.",
  "arcade-bar": byTier(
    "Player 2, the arcade bar. Step up to a lit cabinet to play, or try Last Call at the bar. Kit pours.",
    "Player 2, the arcade bar. Step up to a lit cabinet to play, or try Last Call at the bar. Kit pours the sodas.",
  ),
  bowling:
    "Glow Bowl. Press Bowl a game for lane three: slide along the line, pick a hook, then time the aim and the power. Rent shoes from Dana.",
  karaoke:
    "The Karaoke Loft. Step up to the mic and sing along with the ball, cheer from a booth, or tap Jo for a drink.",
  warehouse:
    "Bassline, the techno warehouse down the alley. Dance under the red beams, play Bassline at the decks, or tap Ren at the pallet bar.",
  "sugar-rush":
    "Sugar Rush, the Y2K pop club. Dance on the LED floor, tap Kiki at the bar for a drink, or flop into a blow-up chair.",
  "rooftop-bar":
    "The Skylark, up on the roof. Tap the bartender for a drink, sit by the fire, or play Last Call at the end of the bar.",
  "ice-rink":
    "Park Ice Rink. Glide onto the ice, skate the ice show for the judges or throw a curling end, then warm up with cocoa by the door.",
  aquarium:
    "Uptown Aquarium. Walk the shark tunnel, watch the jellyfish, count fish at the reef in Reef Spotter, and say hi at the desk.",
  hospital: "Daydaze Hospital. Get treatment and take a moment to recover.",
  precinct:
    "Daydaze Precinct. Work a patrol shift: warn, ticket, escort or help.",
  jail: "City Jail. Wait out the sentence, play cards with the guard, or talk to Officer Dee.",
};

/**
 * Everything drawn over the canvas for the current room. All game state is
 * owned by the caller and passed in with its setters; the overlay keeps only UI
 * state (phone, map, closet tab). Only the props whose meaning is not obvious
 * from the name are documented below.
 */
export function Overlay({
  room,
  roomName,
  onPhotoCapture,
  look,
  setLook,
  swim,
  setSwim,
  coins,
  progression,
  shifts,
  contracts,
  onOpenContracts,
  onAcceptContract,
  onDeclineContract,
  onTitle,
  wardrobe,
  onBuy,
  crime,
  onSteal,
  onCaught,
  body,
  setBody,
  closet,
  setCloset,
  onRide,
  onPlayGame,
  onCityTravel,
  muted,
  graphics,
  setGraphics,
  setMuted,
  mood,
  setMood,
  dance,
  setDance,
  holds,
  setHolds,
  effects,
  setEffects,
  highAudio = true,
  setHighAudio,
  softParanoia = false,
  setSoftParanoia,
  view,
  setView,
  panelOpen,
  setPanelOpen,
  dollFrozen,
  setDollFrozen,
  challenges,
  car,
  setCar,
  onSpend,
  garage,
  onRepairCar,
  onBuyCar,
  records,
  onBuyRecord,
}: {
  room: RoomId;
  roomName: string;
  onPhotoCapture: (shot: PhotoContext) => void;
  look: Look;
  setLook: (look: Look) => void;
  swim: SwimLook;
  setSwim: (swim: SwimLook) => void;
  coins: number;
  progression: Progression;
  shifts: ShiftsSave;
  contracts: ContractSession | undefined;
  onOpenContracts: () => Promise<boolean>;
  onAcceptContract: (id: string) => Promise<boolean>;
  onDeclineContract: (id: string) => Promise<boolean>;
  onTitle: (title: string | null) => void;
  wardrobe: readonly string[];
  onBuy: (id: string, store?: ShopId, day?: number) => PurchaseResult;
  crime: CrimeSave;
  onSteal: (id: string, storeId: string) => void;
  onCaught: (caught: Caught) => void;
  body: BodyShape;
  setBody: (body: BodyShape) => void;
  closet: ClosetSave;
  setCloset: (closet: ClosetSave) => void;
  onRide: () => void;
  onPlayGame: (game: MinigameId) => void;
  /** Fast travel within the city, from the city map. */
  onCityTravel: (spawn: Spawn) => void;
  muted: boolean;
  setMuted: (muted: boolean) => void;
  graphics: Graphics;
  setGraphics: (graphics: Graphics) => void;
  mood: Mood;
  setMood: (mood: Mood) => void;
  dance: DanceMoveId;
  setDance: (move: DanceMoveId) => void;
  holds: Holds;
  setHolds: (holds: Holds) => void;
  effects: Intensity;
  setEffects: (effects: Intensity) => void;
  highAudio?: boolean;
  setHighAudio?: ((highAudio: boolean) => void) | undefined;
  softParanoia?: boolean;
  setSoftParanoia?: ((softParanoia: boolean) => void) | undefined;
  view: View;
  setView: (view: View) => void;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  /** The dressing-room doll's pose is held still. */
  dollFrozen: boolean;
  setDollFrozen: (frozen: boolean) => void;
  challenges: ChallengeSave;
  /** Your car in the city, and its picker's changes. */
  car: ParkedCar;
  setCar: (car: ParkedCar) => void;
  /** Takes coins for a purchase; false when there aren't enough. */
  onSpend: (price: number) => boolean;
  /** The road cars you own, and buying one at the dealership. */
  garage: readonly string[];
  onRepairCar: () => void;
  onBuyCar: (id: string) => void;
  /** Records you own, and buying one at Vinyl Vault. */
  records: readonly string[];
  onBuyRecord: (id: string) => void;
}) {
  // A closed-sign message while the market is shut (null when open or elsewhere).
  const marketClosed = useServiceStatus(room === "market" ? "market" : null);
  const neighborhood = useNeighborhood();
  // inside a walk-in venue's shell, its panels, HUD and games show as in its
  // own room; `room` stays the transport room for city-only UI
  const venue = useVenue(room);
  // The venue with a counter shop button in the dock (null elsewhere), and its closed message.
  const shopVenue =
    venue === "thrift-temple" || venue === "salon" ? venue : null;
  const shopClosed = useServiceStatus(shopVenue);
  // The Plate Rush delivery app and the city map dialog are open.
  const [phone, setPhone] = useState(false);
  const [contractsOpen, setContractsOpen] = useState(false);
  const [contractsReady, setContractsReady] = useState(false);
  const [contractsBusy, setContractsBusy] = useState(false);
  const [contractNotice, setContractNotice] = useState("");
  async function updateContracts(
    action: () => Promise<boolean>,
    opening = false,
  ) {
    if (contractsBusy) return;
    if (opening) setContractsReady(false);
    setContractsBusy(true);
    setContractNotice("");
    try {
      const ok = await action();
      if (opening) setContractsReady(ok);
      if (!ok) setContractNotice("Couldn't update contracts. Try again.");
    } catch {
      setContractNotice("Couldn't update contracts. Try again.");
    } finally {
      setContractsBusy(false);
    }
  }
  const [mapOpen, setMapOpen] = useState(false);
  // the top-right cluster, where the dressing room button is portaled into
  const [clusterHost, setClusterHost] = useState<HTMLElement | null>(null);
  // in a taxi the map picks the destination and prices each one
  const taxi = taxiRide.use();
  // sitting in the cab: no driving your own car or taking a seat
  const inCab = taxi.phase === "choosing" || taxi.phase === "riding";
  // skates come off indoors, where rolling isn't allowed
  const { on: skating } = skates.use();
  useEffect(() => {
    if (!SKATE_ROOMS.has(room)) setSkates(false);
  }, [room]);
  // the bus stop's map board asks for the map from inside the world
  const mapRequested = useCityMapRequest();
  useEffect(() => {
    if (!mapRequested) return;
    clearCityMapRequest();
    setMapOpen(true);
  }, [mapRequested]);
  // The Mirror's current tab; it also picks the camera framing (see the effect below).
  const [tab, setTab] = useState<MirrorTab>("face");
  // the closet loads the first time it opens (the drawer is always mounted)
  const [closetOpened, setClosetOpened] = useState(false);
  if (panelOpen && !closetOpened) setClosetOpened(true);
  // the creator frames the doll for the tab: close on the face for face and
  // makeup, the full look for the rest; closing it restores the old view
  // The camera view to restore when the closet closes; null while it is closed.
  const before = useRef<View | null>(null);
  // the view as of now, remembered when the closet opens (the effect below
  // runs on opening and tab changes, not on every view change)
  const viewNow = useRef(view);
  useEffect(() => {
    viewNow.current = view;
  }, [view]);
  useEffect(() => {
    if (panelOpen) {
      before.current ??= viewNow.current;
      setView(
        tab === "face" || tab === "makeup" || tab === "hair" ? "face" : "full",
      );
    } else if (before.current) {
      setView(before.current);
      before.current = null;
    }
  }, [panelOpen, tab, setView]);
  return (
    <>
      {/* The top-left venue card; in the city it names the neighborhood. */}
      <LazyPanel>
        <VenueCard
          room={room}
          name={room === "city" ? NEIGHBORHOOD_NAMES[neighborhood] : roomName}
          hint={ROOM_HINTS[room]}
          coins={coins}
          progression={progression}
        />
      </LazyPanel>
      {/* Top-right cluster: map (city only) and Menu buttons; the dressing-room
          toggle portals in here too, via `clusterHost`. */}
      <div
        className="hud-cluster"
        role="group"
        aria-label="Quick controls"
        ref={setClusterHost}
      >
        {room === "city" && (
          <Button
            variant="icon"
            className="hud-btn map-open"
            aria-label="City map"
            disabled={inCab}
            onClick={() => {
              closeMenu();
              setMapOpen(true);
            }}
          >
            <MapIcon />
            <span className="hud-btn-label" aria-hidden="true">
              City map
            </span>
          </Button>
        )}
        <MenuButton />
      </div>

      {contractsOpen && (
        <LazyPanel onContinue={() => setContractsOpen(false)}>
          <ContractsApp
            state={contractsReady ? contracts : undefined}
            venue={venue}
            busy={contractsBusy}
            notice={contractNotice}
            onRetry={() => void updateContracts(onOpenContracts, true)}
            onAccept={(id) => void updateContracts(() => onAcceptContract(id))}
            onDecline={(id) =>
              void updateContracts(() => onDeclineContract(id))
            }
            onGo={onCityTravel}
            onClose={() => setContractsOpen(false)}
          />
        </LazyPanel>
      )}
      {phone && (
        <LazyPanel onContinue={() => setPhone(false)}>
          <DeliveryApp
            coins={coins}
            onSpend={onSpend}
            onClose={() => setPhone(false)}
          />
        </LazyPanel>
      )}
      <LazyPanel>
        <FoodHud />
      </LazyPanel>

      <LazyPanel>
        <Dressing
          open={panelOpen}
          onOpenChange={setPanelOpen}
          frozen={dollFrozen}
          onFrozenChange={setDollFrozen}
          toggleHost={clusterHost}
        >
          {closetOpened && (
            // a failed download shows the Reload card; the drawer stays closable
            <LazyPanel>
              <Mirror
                tab={tab}
                setTab={setTab}
                look={look}
                setLook={setLook}
                swim={swim}
                setSwim={setSwim}
                wardrobe={wardrobe}
                body={body}
                setBody={setBody}
                closet={closet}
                setCloset={setCloset}
                effects={effects}
                setEffects={setEffects}
                highAudio={highAudio}
                setHighAudio={setHighAudio}
                softParanoia={softParanoia}
                setSoftParanoia={setSoftParanoia}
              />
            </LazyPanel>
          )}
        </Dressing>
      </LazyPanel>

      {/* Shop dialog for the counter `openShop` asked for, then the per-room game panels. */}
      <ShopPanelGate
        coins={coins}
        wardrobe={wardrobe}
        look={look}
        setLook={setLook}
        onBuy={onBuy}
        crime={crime}
        onSteal={onSteal}
        onCaught={onCaught}
      />
      <RoomPanel room={venue} />
      {room === "city" && (
        <LazyPanel>
          <FuelStop coins={coins} onSpend={onSpend} />
        </LazyPanel>
      )}
      {room === "city" && (
        <>
          <LazyPanel>
            <VolleyStop />
          </LazyPanel>
          <LazyPanel>
            <ParkPanel />
          </LazyPanel>
          <LazyPanel>
            <FieldGamesPanel />
          </LazyPanel>
          <LazyPanel>
            <BandPanel />
          </LazyPanel>
          <LazyPanel>
            <BusPanel />
          </LazyPanel>
          <LazyPanel>
            <FoodVendorPanel coins={coins} onSpend={onSpend} />
          </LazyPanel>
        </>
      )}
      <VendingPanel coins={coins} onSpend={onSpend} />
      {/* Drug-related panels exist only where the active content tier allows them. */}
      {allows(activeTier(), "drugs") && (
        <>
          <LazyPanel>
            <PouchPanel />
          </LazyPanel>
          <LazyPanel>
            <SmokingPrompt room={room} />
          </LazyPanel>
          {room === "city" && (
            <LazyPanel>
              <GasMartPanel />
            </LazyPanel>
          )}
          {room === "green-haze" && (
            <LazyPanel>
              <WeedShopPanel shop="dispensary" title="Dispensary" />
            </LazyPanel>
          )}
        </>
      )}
      {room === "vinyl-vault" && (
        <LazyPanel>
          <RecordsPanel coins={coins} records={records} onBuy={onBuyRecord} />
        </LazyPanel>
      )}
      {venue === "dealership" && (
        <LazyPanel>
          <DealershipPanel
            coins={coins}
            garage={garage}
            onBuy={onBuyCar}
            damage={car.damage ?? 0}
            onRepair={onRepairCar}
          />
        </LazyPanel>
      )}
      {room === "piercing" && (
        <LazyPanel>
          <PiercingPanel
            look={look}
            setLook={setLook}
            wardrobe={wardrobe}
            onBuy={onBuy}
          />
        </LazyPanel>
      )}
      {venue === "pulse" && (
        <LazyPanel>
          <DanceOffHud dancing={mood === "dance"} />
        </LazyPanel>
      )}

      {mapOpen && room === "city" && (
        <LazyPanel onContinue={() => setMapOpen(false)}>
          <CityMap
            onGo={(spawn) => {
              setMapOpen(false);
              onCityTravel(spawn);
            }}
            onClose={() => setMapOpen(false)}
            challenges={challenges}
          />
        </LazyPanel>
      )}
      {taxi.phase === "choosing" && room === "city" && (
        <LazyPanel onContinue={() => taxiRide.set({ request: "cancel" })}>
          <CityMap
            fareTo={(spawn) =>
              fareFor(routeLength(planRoute(taxi.from, spawn.position)))
            }
            onGo={(spawn) => {
              const fare = fareFor(
                routeLength(planRoute(taxi.from, spawn.position)),
              );
              if (onSpend(fare)) taxiRide.set({ fare, request: { go: spawn } });
              else driverSays("action-leaving-without-paying");
            }}
            onClose={() => taxiRide.set({ request: "cancel" })}
            challenges={challenges}
          />
        </LazyPanel>
      )}
      <div className="dock">
        <div className="dock-actions" role="group" aria-label="Room actions">
          <ActionDock>
            {room === "city" && (
              <LazyPanel>
                <ElPanel />
              </LazyPanel>
            )}
            {room === "city" && (
              <LazyPanel>
                <TaxiPanel />
              </LazyPanel>
            )}
            {room === "city" && (
              <LazyPanel>
                <CityFindAction />
              </LazyPanel>
            )}
            {/* Ranked actions: `priority` orders them (lower first); the ActionDock
                folds the overflow into "More actions". Other children are plain buttons. */}
            {room === "city" && !inCab && (
              <DockAction
                id="drive"
                priority={2}
                label="Drive your car"
                onClick={() => (driving.request = "city-drive")}
              />
            )}
            {room === "apartment" && (
              <LazyPanel>
                <RecordPlayer records={records} />
              </LazyPanel>
            )}
            {!inCab && (seatsIn(room).length > 0 || room === "apartment") && (
              <DockAction
                id="seat"
                priority={3}
                label="Take a seat"
                onClick={() => (seatRequest.nearest = true)}
              />
            )}
            {room === "water-park" && (
              <button type="button" className="ride" onClick={onRide}>
                <RideIcon />
                Ride a slide
              </button>
            )}
            {/* Venues with a bar: the drink button reads "mocktail" below the adult tier. */}
            {(venue === "velvet-room" ||
              venue === "back-room" ||
              venue === "tiki-bar" ||
              venue === "hotel-rooftop" ||
              venue === "drive-in" ||
              venue === "wine-bar" ||
              venue === "yacht") && (
              <button
                type="button"
                className="drink"
                onClick={() => drink("cocktail")}
              >
                <CocktailIcon />
                {byTier("Have a drink", "Have a mocktail")}
              </button>
            )}
            {room === "market" && (
              <>
                {marketClosed && <span role="status">{marketClosed}</span>}
                <button
                  type="button"
                  className="drink"
                  disabled={!!marketClosed}
                  onClick={() => {
                    if (serviceIsOpen("market") && onSpend(PRICES.snack))
                      consumeFood("food");
                  }}
                >
                  Buy a snack ({PRICES.snack} coins)
                </button>
                <button
                  type="button"
                  className="drink"
                  disabled={!!marketClosed}
                  onClick={() => {
                    if (serviceIsOpen("market") && onSpend(PRICES.water))
                      consumeFood("drink");
                  }}
                >
                  Buy a water ({PRICES.water} coins)
                </button>
              </>
            )}
            {/* The 18+ dispensary's substance buttons (the room is listed in ADULT_ROOMS, game/core/age.ts). */}
            {room === "green-haze" && (
              <>
                <button
                  type="button"
                  className="drink"
                  onClick={() => take("joint")}
                >
                  Light a joint
                </button>
                <button
                  type="button"
                  className="drink"
                  onClick={() => take("edible")}
                >
                  Eat an edible
                </button>
                <button
                  type="button"
                  className="drink"
                  onClick={() => take("tea")}
                >
                  Sip shroom tea
                </button>
                <button
                  type="button"
                  className="drink"
                  onClick={() => take("tab")}
                >
                  Drop a tab
                </button>
                <button
                  type="button"
                  className="drink"
                  onClick={() => take("pill")}
                >
                  Pop a molly
                </button>
                <button
                  type="button"
                  className="drink"
                  onClick={() => take("line")}
                >
                  Do a line
                </button>
              </>
            )}
          </ActionDock>
        </div>
        <div className="dock-say">
          {mood === "dance" && (
            <LazyPanel>
              <DancePicker move={dance} onPick={setDance} />
            </LazyPanel>
          )}
          {(mood === "pose" || mood === "sit") && (
            <LazyPanel>
              <HoldPicker
                kind={mood}
                hold={holds[mood]}
                onPick={(id) => setHolds({ ...holds, [mood]: id })}
              />
            </LazyPanel>
          )}
          <div className="dock-say-row">
            <MoodSwitch value={mood} onPick={setMood} options={PLAYER_MOODS} />
            {/* ChatBar draws itself in here (panels/ChatBar.tsx) through `holdChatSlot` */}
            <div className="dock-chat" ref={holdChatSlot} />
          </div>
        </div>
        {/* the room's games and shops: compact chips at the bottom right */}
        <div className="dock-nav">
          <VenueGames room={venue} onPlay={onPlayGame} />
          {shopVenue && (
            <nav className="venue-games" aria-label="Shops in this room">
              <button
                type="button"
                onClick={() =>
                  shopVenue === "thrift-temple"
                    ? openShop("thrift", "Thrift Temple", "thrift-temple")
                    : openShop("salon", "The Blowout Bar", "salon")
                }
              >
                {shopVenue === "thrift-temple"
                  ? "Shop at Thrift Temple"
                  : "Shop at the Blowout Bar"}
                {shopClosed && (
                  <>
                    <br />
                    {shopClosed}
                  </>
                )}
              </button>
            </nav>
          )}
          {room === "galleria" && (
            <nav className="venue-games" aria-label="Shops in this mall">
              {GALLERIA_STORES.map((store) =>
                store.shop ? (
                  <button
                    key={store.id}
                    type="button"
                    onClick={() =>
                      store.shop && openShop(store.shop, store.name, "galleria")
                    }
                  >
                    Shop at {store.name}
                  </button>
                ) : null,
              )}
            </nav>
          )}
        </div>
        {/* The game menu: settings, ladders and boards, then the tile list. */}
        <div className="dock-modes">
          <GameMenu
            graphics={graphics}
            setGraphics={setGraphics}
            settings={
              <>
                <LazyPanel>
                  <TitlePicker progression={progression} onTitle={onTitle} />
                </LazyPanel>
                <div className="title-picker">
                  Camera
                  <Segmented
                    className="views"
                    label="Camera"
                    value={view}
                    onPick={setView}
                    options={VIEWS}
                  />
                </div>
              </>
            }
          >
            <LazyPanel>
              <LadderPanel progression={progression} shifts={shifts} />
            </LazyPanel>
            <LazyPanel>
              <WeeklyBoards />
            </LazyPanel>
            <div className="game-menu-items" role="group" aria-label="Game">
              <button
                type="button"
                className="drink"
                aria-pressed={!muted}
                onClick={() => setMuted(!muted)}
              >
                {muted ? <SoundOffIcon /> : <SoundIcon />}
                {muted ? "Sound off" : "Sound on"}
              </button>
              <button
                type="button"
                className="drink"
                onClick={() => {
                  closeMenu();
                  // Snow is recorded as no rain: the photo context carries only a rain level.
                  const weather = readWeather();
                  takePhoto(
                    venue === "city"
                      ? NEIGHBORHOOD_NAMES[neighborhood]
                      : ROOMS[venue].name,
                    {
                      room: venue,
                      district: neighborhood,
                      hour: cityHour(),
                      rain: weather.kind === "snow" ? 0 : weather.rain,
                    },
                    onPhotoCapture,
                  );
                }}
              >
                <PhotoIcon />
                Take a photo
              </button>
              {room === "city" && (
                <button
                  type="button"
                  className="drink"
                  onClick={() => {
                    closeMenu();
                    setMapOpen(true);
                  }}
                >
                  <MapIcon size={28} />
                  City map
                </button>
              )}
              <button
                type="button"
                className="drink"
                aria-haspopup="dialog"
                onClick={() => {
                  closeMenu();
                  setPhone(true);
                }}
              >
                <PlateIcon />
                Plate Rush
              </button>
              <button
                type="button"
                className="drink"
                aria-haspopup="dialog"
                onClick={() => {
                  closeMenu();
                  void updateContracts(onOpenContracts, true);
                  setContractsOpen(true);
                }}
              >
                <CollectionsIcon />
                Contracts
              </button>
              <button
                type="button"
                className="drink"
                aria-haspopup="dialog"
                onClick={() => {
                  closeMenu();
                  collectionsBook.set({ open: true });
                }}
              >
                <CollectionsIcon />
                Collections
              </button>
              <button
                type="button"
                className="drink"
                aria-haspopup="dialog"
                onClick={() => {
                  closeMenu();
                  openStreak();
                }}
              >
                <StreakIcon />
                Daily streak
              </button>
              {ONLINE && (
                <button
                  type="button"
                  className="drink"
                  onClick={() => {
                    closeMenu();
                    friends.set({ open: !friends.get().open });
                  }}
                >
                  <FriendsIcon />
                  Friends
                </button>
              )}
              {SKATE_ROOMS.has(room) && (
                <button
                  type="button"
                  className="drink"
                  aria-pressed={skating}
                  onClick={() => setSkates(!skating)}
                >
                  <SkateIcon />
                  {skating ? "Take off skates" : "Put on skates"}
                </button>
              )}
            </div>
            <LazyPanel>
              <InviteButton />
            </LazyPanel>
            {room === "city" && (
              <LazyPanel>
                <CarPicker car={car} garage={garage} onChange={setCar} />
              </LazyPanel>
            )}
          </GameMenu>
        </div>
      </div>
    </>
  );
}
