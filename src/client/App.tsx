// The root component: owns the save (loaded from and written to localStorage on
// every change), the current room and travel fades, chat bubbles, shoplifting
// arrests and jail, minigame and prize payouts, and the online panels behind
// ?online=1. Everything else gets state and setters through props. Mounted by
// main.tsx; the 3D scene is world/World.tsx and the HUD lives in ui/.

import {
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ComponentProps,
  type SetStateAction,
} from "react";
import {
  recordPhotoAssignment,
  withPhotoAssignments,
} from "../game/photo/photoAssignments.ts";
import { recordCaught } from "../game/crime/record.ts";
import { dayOf } from "../game/economy/challenges.ts";
import { meet } from "../game/social/npcMemory.ts";
import { penaltyFor, type Penalty } from "../game/crime/shoplift.ts";
import type { BodyShape } from "../game/avatar/body.ts";
import { CAREER_DEFS } from "../game/economy/careers.ts";
import {
  DEFAULT_HOLDS,
  type DanceMoveId,
  type Holds,
} from "../game/dance/moves.ts";
import { chatDistort, type Intensity } from "../game/effects/buzz.ts";
import type { Graphics } from "../game/graphics.ts";
import { getBuzz } from "./effects/drunk.ts";
import { LazyPanel } from "./ui/hud/ReloadBoundary.tsx";
import { ONLINE, onlineSession, useOnlineRoom } from "./net/online.ts";
import { useOnlineConnection } from "./net/useOnlineConnection.ts";
import { leaveParty, listenForParty } from "./net/party.ts";
import { listenForPairs } from "./net/together.ts";
import { booth } from "./net/photoBoothStore.ts";
import { listenForCookOffs } from "./net/cookOff.ts";
import { listenForRides } from "./net/ride.ts";
import { listenForRaces } from "./net/raceFriend.ts";
import { endVisit, homeVisit, listenForHomes } from "./net/home.ts";
import { listenForDuels } from "./net/duel.ts";
import { chatPrefs } from "./net/chatPrefs.ts";
import { account, accountHobby } from "./net/account.ts";
import { useMuseumDonations } from "./rooms/activities/museum/useMuseumDonations.ts";
import { useCityFinds } from "./city/events/useCityFinds.ts";
import { useCrafting } from "./rooms/home/crafting/useCrafting.ts";
import { useCooking } from "./rooms/home/homeCooking/useCooking.ts";
import { useCloudSave } from "./net/cloudSave.ts";
import {
  flushCourierSettlements,
  flushScores,
  flushShifts,
  flushVisits,
  queueVisit,
  reportCityEvent,
  reportEventNights,
  reportLift,
  reportScore,
  reportShift,
  reportTitle,
} from "./net/progress.ts";
import { adoptServerProgress } from "../net/client/progressSync.ts";
import type { MinigameId } from "../game/hotspots.ts";
import { type ColdSave } from "../game/health/cold.ts";
import type { SneezeArg } from "../game/health/coldArgs.ts";

const ColdHud = lazy(() =>
  import("./ui/hud/ColdHud.tsx").then((m) => ({ default: m.ColdHud })),
);
const SneezeArgHud = lazy(() =>
  import("./ui/hud/SneezeArgHud.tsx").then((m) => ({
    default: m.SneezeArgHud,
  })),
);
import {
  applyFeverPatch,
  buyCoughDrops,
  buyFeverPatches,
  buyTissues,
  coughBlockedByDrop,
  DEFAULT_COLD,
  clearImmunity,
  coldRoll,
  coldStage,
  coughInfectionChance,
  drinkForCold,
  exposeToCold,
  feverLevel,
  cloudOnFloor,
  germCloudChance,
  grabTissue,
  markSneezed,
  pruneGermClouds,
  runFluTest,
  setResting,
  shouldDoubleCough,
  shouldReboundAfterMedicine,
  shouldShiver,
  shouldSneeze,
  shouldStumble,
  sneezeInfectionChance,
  startColdNow,
  stepCold,
  symptomsSuppressed,
  takeCoughDrop,
  takeMedicine,
  tissueReady,
  toggleMask,
} from "../game/health/cold.ts";
import { injure, treatInjury } from "../game/social/injury.ts";
import { coldDesk, spawnGermCloud } from "./world/cold.ts";
import { injuryDesk } from "./world/injury.ts";
import { playerSpot } from "./world/playerSpot.ts";
import { hitDirection } from "../game/social/reactions.ts";
import { react } from "./world/reaction.ts";
import { isJailed, jailAllowsTravel } from "../game/jail/jail.ts";
import { loadDialogue, pickLine } from "../game/dialogue/pick.ts";
import { jailAfterArrest } from "../game/police/arrest.ts";
import {
  encodeSwim,
  type Look,
  type Mood,
  type SwimLook,
  bodyOf,
} from "../game/avatar/look.ts";
import { shareBouquet, type HomeSave } from "../game/home/home.ts";
import type { GrowWallet } from "../game/home/grow.ts";
import { parkedOrHome, type ParkedCar } from "../game/city/traffic/drive.ts";
import { mayEnter } from "../game/core/age.ts";
import { buyCar, repairPrice } from "../game/venues/dining/garage.ts";
import { buyRecord } from "../game/economy/records.ts";
import { ADULT_NOTICE, ADULT_OK } from "./adult.ts";
import { arrive } from "../game/portals.ts";
import { DIVE_NOTICE, mayDive, wearsGear } from "../game/minigames/dive.ts";
import { afloat, scuba } from "./avatar/human/afloat.ts";
import { ROOMS, type RoomId, type Spawn } from "../game/rooms.ts";
import { pickNightPath, withNightDone } from "../game/firstNight.ts";
import { VENUE_PLACES } from "../game/city/places.ts";
import { friends } from "./net/friends.ts";
import {
  generateGuestName,
  ensureProfileId,
  loadSave,
  planPersist,
  sameSaveIdentity,
  SAVE_KEY,
  serializeSave,
  type SaveV1,
} from "../game/save.ts";
import { earn, spend, type PayGrade } from "../game/economy/wallet.ts";
import { buyItem } from "../game/economy/shop.ts";
import { courierResumeSpawn } from "../game/city/traffic/carCheckpoint.ts";
import { CITY_AREA } from "../game/city/layout.ts";
import { failCourier } from "../game/city/events/courier.ts";
import { cityHour, readWeather } from "./city/weather/daylight.ts";
import { useNeighborhood, useVenue } from "./city/here.ts";
import { readFlags } from "./flags.ts";
import { ReducedMotionContext, usePrefersReducedMotion } from "./motion.ts";
import { ChatBar } from "./ui/panels/ChatBar.tsx";
import { CloseIcon } from "./ui/icons.tsx";
import { Overlay } from "./ui/hud/Overlay.tsx";
import type { Caught } from "./ui/panels/ShopliftPanel.tsx";
import type { View } from "./world/CameraRig.tsx";
import { LoadingVeil } from "./ui/hud/LoadingVeil.tsx";
import { RoomAudio } from "./RoomAudio.tsx";
import {
  playCough,
  playNoseBlow,
  playSneeze,
  playSneezeBuildUp,
  playSniffle,
  preloadColdSounds,
} from "../audio/coldSounds.ts";
import { playSoundFile } from "../audio/soundFiles.ts";
import {
  brewFragrance,
  equipFragrance,
  fulfillCommission,
  restyleBottle,
} from "../game/hobbies/perfumery.ts";
import { isPopupKind } from "../game/city/events/popups.ts";
import { buyPopupItem } from "../game/city/events/popupMerchant.ts";
import { popupClocks } from "./city/events/eventClocks.ts";
import { playCheer, playFanfare } from "../audio/worldSounds.ts";
import {
  applyPrize,
  finishShift,
  scorePrize,
  rewardSteal,
  rewardCityEvent,
  rewardVisit,
  rewardLegacy,
  payHobbyMilestones,
} from "../game/progression/activities.ts";
import {
  addXp,
  levelOf,
  totalXp,
  titleLabel,
  selectTitle,
} from "../game/progression/progression.ts";
import { RankMoment } from "./ui/panels/Progression.tsx";
import { collectionsBook } from "./ui/state/collectionsBook.ts";
import { ALBUM_PLACES, claimSet } from "../game/economy/collections.ts";
import { ownLook } from "./ui/state/ownLook.ts";
import { clearPending, postPrize, prizeDesk } from "./ui/state/prizeDesk.ts";
import { shiftDesk } from "./ui/state/shiftDesk.ts";
import { npcDesk } from "./ui/state/npcDesk.ts";
import { petDesk } from "./rooms/activities/zoo/petDesk.ts";
import { usePetShowCompletion } from "./rooms/activities/zoo/usePetShowCompletion.ts";
import { recordFish } from "../game/hobbies/fishJournal.ts";
import {
  DERBY_FEE,
  enterContest,
  recordContestCatch,
  type ContestCatchResult,
} from "../game/events/contests.ts";
import { derbyDesk } from "./rooms/water/marina/derbyDesk.ts";
import { fishJournalDesk } from "./rooms/water/marina/fishJournalDesk.ts";
import { galleryConsign } from "./rooms/activities/gallery/consignSession.ts";
import { pottery } from "./rooms/activities/pottery/session.ts";
import { farmDesk } from "./rooms/activities/farm/farmSession.ts";
import { floristDesk } from "./rooms/shops/florist/session.ts";
import { advanceTrailSave, startTrail } from "../game/hobbies/museumTrails.ts";
import {
  canInspectSecret,
  inspectSecretSave,
  nextSecretStop,
  visibleSecretChains,
  type SecretChainId,
} from "../game/hobbies/secretChains.ts";
import {
  secretDesk,
  secretPlayerPosition,
} from "./rooms/activities/museum/secretJournal.ts";
import "./rooms/activities/museum/secretJournal.css";
import { changeAquascape } from "../game/home/aquascape.ts";
import type { Bouquet } from "../game/venues/dining/florist.ts";
import {
  arrangeGardenBouquet,
  type ArrangementOutcome,
} from "../game/hobbies/gardenBouquets.ts";
import { restoreFurniture } from "../game/hobbies/restoration.ts";
import {
  canAttendMeet,
  confirmCarMeet,
  meetAt,
  recordCarMeet,
} from "../game/city/traffic/carMeets.ts";
import { wallSeconds } from "../game/core/clock.ts";
import { gardenDesk } from "./rooms/activities/garden/gardenSession.ts";
import { pouchDesk } from "./inventory/pouchDesk.ts";
import { driving, releaseControls } from "./world/driving.ts";
import { arrestDesk, clearHeat, crime, heistAlarmHeat } from "./world/heat.ts";
import { bankPendingLoot, heistCallbacks } from "./rooms/shared/heistDesk.ts";
import { World } from "./world/World.tsx";
import type { ClosetSave } from "../game/avatar/closet.ts";

import { pinkSlipDesk } from "./rooms/activities/speedway/pinkSlipDesk.ts";

/** Length in ms of each half of a travel fade (out, then in). */
const FADE_MS = 300;
/** How long a chat bubble stays over a head, in ms. */
const BUBBLE_MS = 6000;

/** The raw save this tab last read or wrote; a different stored value is another tab's. */
let lastKnownRaw: string | null = null;

/** Reads the raw save from localStorage (null when empty or blocked) and remembers it as `lastKnownRaw`. */
function readStorage() {
  try {
    lastKnownRaw = localStorage.getItem(SAVE_KEY);
    return lastKnownRaw;
  } catch {
    // storage blocked (private mode, sandboxed iframe): start fresh
    return null;
  }
}

/** Reads the raw save without updating `lastKnownRaw`, to spot another tab's write. */
function peekStorage(): string | null {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

/** Writes the save and records it as known; false when storage is full or blocked. */
function writeStorage(save: SaveV1): boolean {
  try {
    const raw = serializeSave(save);
    localStorage.setItem(SAVE_KEY, raw);
    lastKnownRaw = raw;
    return true;
  } catch {
    // storage full or blocked; the session still works, it just won't persist
    return false;
  }
}

/** Where the player is: a room and the spawn they arrived at. */
type Visit = { room: RoomId; arrival: Spawn };

/** A visit to `room`, with `spawn` resolved against the room's own arrival rules (portals.ts). */
function visit(room: RoomId, spawn: Spawn): Visit {
  return { room, arrival: arrive(ROOMS[room], spawn) };
}

// Panels the first frame doesn't need (online invites, room and event
// panels): each loads when first rendered, behind a Suspense that shows nothing.
const PrizeCard = lazy(() =>
  import("./ui/panels/PrizeCard.tsx").then((m) => ({ default: m.PrizeCard })),
);
const UpdatePrompt = lazy(() =>
  import("./ui/hud/UpdatePrompt.tsx").then((m) => ({
    default: m.UpdatePrompt,
  })),
);
const WantedHud = lazy(() =>
  import("./ui/hud/WantedHud.tsx").then((m) => ({ default: m.WantedHud })),
);
const CityNews = lazy(() =>
  import("./city/events/CityNews.tsx").then((m) => ({ default: m.CityNews })),
);
const InjuryHud = lazy(() =>
  import("./ui/hud/InjuryHud.tsx").then((m) => ({ default: m.InjuryHud })),
);
const CityJoystick = lazy(() =>
  import("./city/CityJoystick.tsx").then((m) => ({ default: m.CityJoystick })),
);
const FightPanel = lazy(() =>
  import("./fight/FightPanel.tsx").then((m) => ({ default: m.FightPanel })),
);
const DuelPanel = lazy(() =>
  import("./net/DuelPanel.tsx").then((m) => ({ default: m.DuelPanel })),
);
const GameOverlay = lazy(() =>
  import("./ui/panels/Minigames.tsx").then((m) => ({ default: m.GameOverlay })),
);
const Collections = lazy(() =>
  import("./ui/panels/Collections.tsx").then((m) => ({
    default: m.Collections,
  })),
);
/** Mounts the collections book (lazy) only while `collectionsBook.open`. */
function CollectionsHost(props: ComponentProps<typeof Collections>) {
  const { open } = collectionsBook.use();
  return open ? (
    <LazyPanel onContinue={() => collectionsBook.set({ open: false })}>
      <Collections {...props} />
    </LazyPanel>
  ) : null;
}
const PhotoBoothPanel = lazy(() =>
  import("./ui/panels/PhotoBoothPanel.tsx").then((m) => ({
    default: m.PhotoBoothPanel,
  })),
);
/** A shutter-fired portrait stays mounted until it has been filed, even
 * during a room transition. Keep booth changes out of App's render loop. */
function BoothHost({
  room,
  look,
  body,
}: {
  room: RoomId;
  look: Look;
  body: BodyShape;
}) {
  const { open } = booth.use();
  if (room !== "amusement-park" && !open) return null;
  return (
    <LazyPanel>
      <PhotoBoothPanel
        look={look}
        body={body}
        inPark={room === "amusement-park"}
      />
    </LazyPanel>
  );
}
const TogetherPanel = lazy(() =>
  import("./net/TogetherPanel.tsx").then((m) => ({ default: m.TogetherPanel })),
);
const CookOffInvite = lazy(() =>
  import("./net/CookOffInvite.tsx").then((m) => ({ default: m.CookOffInvite })),
);
const PartyPanel = lazy(() =>
  import("./net/PartyPanel.tsx").then((m) => ({ default: m.PartyPanel })),
);
const RidePanel = lazy(() =>
  import("./net/RidePanel.tsx").then((m) => ({ default: m.RidePanel })),
);
const RacePanel = lazy(() =>
  import("./net/RacePanel.tsx").then((m) => ({ default: m.RacePanel })),
);
const ConnectionNote = lazy(() =>
  import("./net/ConnectionNote.tsx").then((m) => ({
    default: m.ConnectionNote,
  })),
);
const FriendsPanel = lazy(() =>
  import("./net/FriendsPanel.tsx").then((m) => ({ default: m.FriendsPanel })),
);
const PeerCard = lazy(() =>
  import("./net/PeerCard.tsx").then((m) => ({ default: m.PeerCard })),
);
const FurnitureShelf = lazy(() =>
  import("./ui/panels/FurnitureShelf.tsx").then((m) => ({
    default: m.FurnitureShelf,
  })),
);
const SecretJournalPanel = lazy(() =>
  import("./rooms/activities/museum/SecretJournalPanel.tsx").then((m) => ({
    default: m.SecretJournalPanel,
  })),
);
const TrailPanel = lazy(() =>
  import("./rooms/activities/museum/TrailPanel.tsx").then((m) => ({
    default: m.TrailPanel,
  })),
);
const AquascapePanel = lazy(() =>
  import("./rooms/home/aquascape/AquascapePanel.tsx").then((m) => ({
    default: m.AquascapePanel,
  })),
);
const GardenBouquetPanel = lazy(() =>
  import("./rooms/shops/florist/GardenBouquetPanel.tsx").then((m) => ({
    default: m.GardenBouquetPanel,
  })),
);
const PerfumeryPanel = lazy(() =>
  import("./rooms/shops/salon/PerfumeryPanel.tsx").then((m) => ({
    default: m.PerfumeryPanel,
  })),
);
const RestorationPanel = lazy(() =>
  import("./ui/panels/RestorationPanel.tsx").then((m) => ({
    default: m.RestorationPanel,
  })),
);
const CarMeetPanel = lazy(() =>
  import("./city/traffic/CarMeetPanel.tsx").then((m) => ({
    default: m.CarMeetPanel,
  })),
);
const ApartmentPanel = lazy(() =>
  import("./ui/panels/ApartmentPanel.tsx").then((m) => ({
    default: m.ApartmentPanel,
  })),
);
const ArrestSequence = lazy(() =>
  import("./ui/panels/ArrestSequence.tsx").then((m) => ({
    default: m.ArrestSequence,
  })),
);
const DebugPanel = lazy(() =>
  import("./ui/menus/DebugPanel.tsx").then((m) => ({ default: m.DebugPanel })),
);
const JailHud = lazy(() =>
  import("./ui/hud/JailHud.tsx").then((m) => ({ default: m.JailHud })),
);
const ShopliftPanel = lazy(() =>
  import("./ui/panels/ShopliftPanel.tsx").then((m) => ({
    default: m.ShopliftPanel,
  })),
);
const HeistHud = lazy(() =>
  import("./rooms/shared/HeistHud.tsx").then((m) => ({ default: m.HeistHud })),
);

/** The dev panel (press `), loaded only in development; production drops it. */
const DevPanel = import.meta.env.DEV
  ? lazy(() =>
      import("./world/DevTools.tsx").then((m) => ({ default: m.DevPanel })),
    )
  : null;

/** The heist and chase popup, loaded the first time the city is open. */
const CityEventPopup = lazy(() =>
  import("./ui/panels/CityEventPopup.tsx").then((m) => ({
    default: m.CityEventPopup,
  })),
);
const CourierHud = lazy(() =>
  import("./city/events/CourierHud.tsx").then((m) => ({
    default: m.CourierHud,
  })),
);

/** The first-visit walkthrough and its starter looks: first visits only. */
const FirstNight = lazy(() =>
  import("./ui/panels/FirstNight.tsx").then((m) => ({ default: m.FirstNight })),
);
const Onboarding = lazy(() =>
  import("./ui/menus/Onboarding.tsx").then((m) => ({ default: m.Onboarding })),
);

/** The streak calendar and celebration, loaded on first use. */
const StreakPanel = lazy(() =>
  import("./ui/panels/StreakPanel.tsx").then((m) => ({
    default: m.StreakPanel,
  })),
);

/** Outcome of a home-grow save change: whether it applied, and who to tell. */
type GrowReceipt = { ok: boolean; resolve: (ok: boolean) => void };
/** Outcome of a garden-bouquet arrangement: whether it applied, and who to tell. */
type BouquetReceipt = {
  ok: boolean;
  resolve: (outcome: ArrangementOutcome) => void;
};
/**
 * The reducer state: the save, plus receipts that tell a caller (after React
 * commits) whether its change took, and a counter that counts hospital treatments.
 */
type AppSave = {
  save: SaveV1;
  growReceipt: GrowReceipt | null;
  bouquetReceipt?: BouquetReceipt;
  treatmentCount?: number;
};
/** What `setSave` takes: a new save or updater, or a change that reports a receipt. */
type SaveAction =
  | SetStateAction<SaveV1>
  | { treatedAt: number }
  | {
      bouquetChange: Bouquet;
      signupPending: boolean;
      resolve: BouquetReceipt["resolve"];
    }
  | {
      growChange: (current: GrowWallet) => GrowWallet | null;
      resolve: GrowReceipt["resolve"];
    };

/**
 * Applies a SaveAction. Receipt actions compute the new save here, in the
 * reducer, so the receipt travels with the authoritative save until React
 * commits it (StrictMode may run reducers twice). A rejected treatment (no
 * injury or too few coins) returns the state unchanged.
 */
function reduceSave(current: AppSave, action: SaveAction): AppSave {
  if (typeof action !== "function" && "growChange" in action) {
    const next = action.growChange(current.save);
    return {
      ...current,
      save: next ? { ...current.save, ...next } : current.save,
      growReceipt: { ok: next !== null, resolve: action.resolve },
    };
  }
  if (typeof action !== "function" && "bouquetChange" in action) {
    const next = arrangeGardenBouquet(current.save, action.bouquetChange);
    return {
      ...current,
      save: next
        ? payHobbyMilestones(next, action.signupPending)
        : current.save,
      bouquetReceipt: { ok: next !== null, resolve: action.resolve },
    };
  }
  if (typeof action !== "function" && "treatedAt" in action) {
    const { injury, coins } = current.save;
    const result = treatInjury(injury, action.treatedAt, coins);
    if (!result) return current;
    return {
      ...current,
      save: { ...current.save, ...result },
      treatmentCount: (current.treatmentCount ?? 0) + 1,
    };
  }
  const save = typeof action === "function" ? action(current.save) : action;
  return save === current.save ? current : { ...current, save };
}

/**
 * The whole game: the 3D World, the overlay UI and the panels around it. Travel
 * to an 18+ room is refused with a notice unless the age gate allows it.
 */
export function App() {
  const flags = useMemo(() => readFlags(window.location.search), []);
  const touch = useMemo(
    () => window.matchMedia("(pointer: coarse)").matches,
    [],
  );
  const reducedMotion = usePrefersReducedMotion();
  const [dollFrozen, setDollFrozen] = useState(false);
  const [{ save, growReceipt, bouquetReceipt, treatmentCount }, setSave] =
    useReducer(reduceSave, null, () => {
      const loaded = payHobbyMilestones(
        ensureProfileId(
          loadSave(readStorage(), generateGuestName(Math.random)),
        ),
      );
      // the player's own doll parts start downloading with the page (a cached
      // fetch, so StrictMode's second call costs nothing)
      void import("./avatar/human/HumanDoll.tsx").then((m) =>
        m.preloadLook(loaded.look),
      );
      return { save: loaded, growReceipt: null };
    });
  // `latest` always holds the newest save for callbacks and other tabs;
  // `saveReplaced` is true when this render's save was another tab's;
  // `savePersisted` is true when this render's save was written to storage.
  const latest = useRef(save);
  const saveReplaced = useRef(false);
  const savePersisted = useRef(false);
  // a doll opened later starts moving: the freeze ends with the dressing room
  const dressingOpen = save.settings.panelOpen;
  useEffect(() => {
    if (!dressingOpen) setDollFrozen(false);
  }, [dressingOpen]);
  // Cross-tab: before each write take whatever another tab stored since we last
  // looked (the stored value is read now, so a late event can't be stale).
  const syncFromOtherTab = useCallback((): boolean => {
    const stored = peekStorage();
    const step = planPersist(
      latest.current,
      stored,
      lastKnownRaw,
      latest.current.name,
      account.get().me?.isGuest !== false,
    );
    if (!("adopt" in step)) return false;
    lastKnownRaw = stored;
    latest.current = step.adopt;
    setSave(step.adopt);
    return true;
  }, []);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SAVE_KEY) syncFromOtherTab();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [syncFromOtherTab]);
  useEffect(() => {
    latest.current = save;
    saveReplaced.current = syncFromOtherTab();
    savePersisted.current = !saveReplaced.current && writeStorage(save);
  }, [save, syncFromOtherTab]);
  useEffect(() => {
    pinkSlipDesk.set({ garage: save.garage });
  }, [save.garage]);
  useEffect(() => {
    let dispose: (() => void) | undefined;
    let live = true;
    void import("./rooms/activities/pinkSlipController.ts").then(
      ({ installPinkSlips }) => {
        if (live) dispose = installPinkSlips(latest, setSave, writeStorage);
      },
    );
    return () => {
      live = false;
      dispose?.();
    };
  }, []);
  useEffect(() => {
    injuryDesk.injury = save.injury;
  }, [save.injury]);
  useEffect(() => {
    injuryDesk.onImpact = () =>
      setSave((s) => ({ ...s, injury: injure(s.injury, Date.now()) }));
    return () => {
      injuryDesk.onImpact = null;
    };
  }, []);
  useEffect(() => {
    coldDesk.cold = save.cold;
  }, [save.cold]);
  const heardTreatment = useRef(treatmentCount);
  useEffect(() => {
    if (treatmentCount === heardTreatment.current) return;
    heardTreatment.current = treatmentCount;
    // The save effect runs first. A failed or superseded write stays silent.
    if (savePersisted.current) void playSoundFile("hospital-treatment", 0.65);
  }, [treatmentCount]);
  // play the coin sound when coins rise, except on a courier delivery (its own sounds)
  const previousCoins = useRef(save.coins);
  const previousCourier = useRef(save.courier.run);
  useEffect(() => {
    const delivered =
      previousCourier.current &&
      !save.courier.run &&
      save.courier.result === "delivered";
    // Courier delivery has its own cash and success recordings.
    if (save.coins > previousCoins.current && !delivered)
      void playSoundFile("coin");
    previousCoins.current = save.coins;
    previousCourier.current = save.courier.run;
  }, [save.coins, save.courier.run, save.courier.result]);

  const [here, setHere] = useState(() => {
    // a sentence still running resumes in the cell block
    const jailed = isJailed(save.jail, Date.now());
    // everyone starts on Downtown's square (the city) unless a link asks
    // otherwise; a sentence can't be skipped with ?room=
    const asked = jailed ? "jail" : (flags.room ?? flags.join?.room ?? "city");
    // Resume a saved contract in the city even when an old room link was used.
    const room =
      (!jailed && save.courier.run) || !mayEnter(asked, ADULT_OK)
        ? "city"
        : asked;
    const initialSpawn =
      room === "city" && !jailed && save.courier.run && !flags.at
        ? courierResumeSpawn(save.car, CITY_AREA, ROOMS[room].spawn)
        : (room === asked && flags.at) || ROOMS[room].spawn;
    return visit(room, initialSpawn);
  });
  // online play (?online=1): be in the same room as everyone else here,
  // the swimsuit along so others see it in swimwear rooms
  const onlineLook = useMemo(
    () => ({ ...save.look, swim: encodeSwim(save.swim) }),
    [save.look, save.swim],
  );
  useOnlineRoom(here.room, onlineLook, save.home);
  // visiting a friend's place: theirs is the home you see, read-only
  const visiting = homeVisit.use();
  const [visitHidden, setVisitHidden] = useState(false);
  useEffect(() => {
    setVisitHidden(false);
  }, [visiting.owner?.id]);
  useEffect(() => (ONLINE ? listenForHomes() : undefined), []);
  // card invites from the first frame, not once the lazy DuelPanel loads
  useEffect(() => (ONLINE ? listenForDuels() : undefined), []);
  // an account's progress is the server's: its replies replace the local XP
  // the highest XP the server has confirmed for this account: XP never goes down here
  const confirmedProgress = useRef<{
    id: string;
    xp: SaveV1["progression"]["xp"];
  } | null>(null);
  const adoptProgress = useCallback(
    (server: Parameters<typeof adoptServerProgress>[1]) => {
      const id = account.get().me?.id;
      if (!id) return;
      const previous =
        confirmedProgress.current?.id === id
          ? confirmedProgress.current.xp
          : server.xp;
      const xp = {
        street: Math.max(previous.street, server.xp.street),
        fame: Math.max(previous.fame, server.xp.fame),
        hustle: Math.max(previous.hustle, server.xp.hustle),
      };
      confirmedProgress.current = { id, xp };
      setSave((s) => adoptServerProgress(s, { ...server, xp }));
    },
    [],
  );
  const { me, cloudReady } = account.use();
  // Discovery and real event visits commit their saved claim with the XP. They
  // key off the venue she stands in, so walking into a city venue counts (#668).
  const venue = useVenue(here.room);
  // The first-night social option requires a live connection, not just the
  // online URL flag (which remains set if the server is unreachable).
  const nightOnline = useOnlineConnection(onlineSession());
  const photoDistrict = useNeighborhood();
  const captureLocation = useRef({ venue, district: photoDistrict });
  captureLocation.current = { venue, district: photoDistrict };
  useEffect(() => {
    const check = () => {
      const now = Date.now();
      setSave((s) => rewardVisit(s, venue, now, ADULT_OK));
      void reportEventNights(venue, now, adoptProgress);
      void flushScores(adoptProgress);
      void flushCourierSettlements(adoptProgress);
      void flushShifts(adoptProgress);
      // a walk-in's visit waits for the server to see her inside: retry
      void flushVisits(adoptProgress, venue);
    };
    // a place new to the album is also reported, once the account is ready
    if (
      mayEnter(venue, ADULT_OK) &&
      ALBUM_PLACES.includes(venue) &&
      !latest.current.visited.includes(venue)
    )
      queueVisit(venue);
    void flushVisits(adoptProgress, venue);
    check();
    const onOnline = () => {
      void flushVisits(adoptProgress, venue);
      void flushScores(adoptProgress);
      void flushCourierSettlements(adoptProgress);
      void flushShifts(adoptProgress);
    };
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(check, 30_000);
    // the server needs a moment to see her step into a walk-in venue
    const soon = window.setTimeout(
      () => void flushVisits(adoptProgress, venue),
      3000,
    );
    return () => {
      window.clearTimeout(soon);
      window.removeEventListener("online", onOnline);
      window.clearInterval(timer);
    };
  }, [venue, me, cloudReady, adoptProgress]);
  // the travel curtain is up (fading), and a trip is in flight (traveling);
  // the fade-out, swap and fade-in itself is in the travel callback below
  const [fading, setFading] = useState(false);
  const traveling = useRef(false);
  // a short line about a shut door, such as an 18+ venue's, or a cold event
  const [notice, setNotice] = useState<string | null>(null);
  useCityFinds(save, latest, setSave, setNotice);
  useMuseumDonations(save, latest, setSave);
  useLayoutEffect(
    () => secretDesk.set({ journal: save.secretChains }),
    [save.secretChains],
  );
  // Play the inspection cue only after a local clue actually lands in the save.
  const pendingSecret = useRef<{ id: SecretChainId; step: number } | null>(
    null,
  );
  useEffect(() => {
    const pending = pendingSecret.current;
    if (!pending || (save.secretChains?.steps[pending.id] ?? 0) <= pending.step)
      return;
    pendingSecret.current = null;
    void playSoundFile(
      nextSecretStop(save.secretChains, pending.id)
        ? "craft-paper"
        : "find-discovery",
      0.5,
    );
  }, [save.secretChains]);
  const [sneezeArg, setSneezeArg] = useState<SneezeArg | null>(null);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(id);
  }, [notice]);
  // Wire the 3D world's cold events (NPC sneezes, hits, tissue and medicine
  // buttons) to the save: each handler reads the latest save through setSave.
  useEffect(() => {
    coldDesk.onExpose = ({
      fromPos,
      fromYaw,
      sneezerMasked,
      severity = "mild",
      kind = "sneeze",
      coverKind = "none",
      indoor = false,
      fromY,
    }) => {
      spawnGermCloud({
        fromPos,
        ...(fromY === undefined ? {} : { fromY }),
        fromYaw,
        now: Date.now(),
        severity,
        source: kind,
        indoor,
        sneezerMasked,
        coverKind,
        fromId: "npc",
      });
      const calc =
        kind === "cough" ? coughInfectionChance : sneezeInfectionChance;
      const chance = calc({
        fromPos,
        fromYaw,
        toPos: [playerSpot.x, playerSpot.z],
        targetMasked: coldDesk.cold.masked,
        sneezerMasked,
        coverKind,
        indoor,
      });
      if (coldDesk.cold.masked) {
        const unmaskedChance = calc({
          fromPos,
          fromYaw,
          toPos: [playerSpot.x, playerSpot.z],
          targetMasked: false,
          sneezerMasked,
          coverKind,
          indoor,
        });
        if (unmaskedChance > 0) setNotice("Good thing you had a mask on.");
        return;
      }
      if (chance <= 0) return;
      // Contaminate nearby/held food when a sick NPC sneezes close by.
      if (kind === "sneeze") {
        coldDesk.contaminatedFoodUntil = Date.now() + 30_000;
        coldDesk.contaminatedSeverity = severity;
        react("sneezed-on");
        setNotice("Someone sneezed right next to you!");
      } else {
        setNotice("Someone coughed right next to you!");
      }
      if (coldRoll() < chance) {
        setSave((s) => ({
          ...s,
          cold: exposeToCold(s.cold, Date.now(), coldRoll(), severity),
        }));
      }
    };
    coldDesk.onFoodExposed = (severity) => {
      setNotice("Ugh, someone sneezed on that food...");
      setSave((s) => {
        const exposed = exposeToCold(
          { ...s.cold, masked: false },
          Date.now(),
          coldRoll(),
          severity,
        );
        return { ...s, cold: { ...exposed, masked: s.cold.masked } };
      });
    };
    coldDesk.onHitByNpc = (fromPos, hasCold, severity) => {
      const dir = hitDirection(
        coldDesk.yaw,
        [playerSpot.x, playerSpot.z],
        fromPos,
      );
      react(dir);
      setSave((s) => {
        let next = { ...s.cold, energy: Math.max(0, s.cold.energy - 8) };
        if (hasCold) {
          next = exposeToCold(
            { ...next, masked: false },
            Date.now(),
            coldRoll(),
            severity,
          );
        }
        return { ...s, cold: { ...next, masked: s.cold.masked } };
      });
    };
    coldDesk.onNotice = (msg) => setNotice(msg);
    coldDesk.onStartArg = (side, fromPos, npcHasCold, npcSeverity) => {
      void import("../game/health/coldArgs.ts").then(({ startSneezeArg }) =>
        setSneezeArg((cur) =>
          cur && !cur.done
            ? cur
            : startSneezeArg(
                side,
                fromPos,
                npcHasCold,
                npcSeverity,
                coldRoll(),
              ),
        ),
      );
    };
    // Handlers read the latest save, run side effects (sound, notices) once,
    // then queue a pure updater: updaters must not have side effects (#1809).
    coldDesk.onTissue = () => {
      const s = latest.current;
      if (Date.now() < coldDesk.sneezeBuildUpUntil) {
        coldDesk.pendingSneezeCovered = true;
      }
      const next = grabTissue(s.cold, Date.now());
      if (!next) {
        setNotice(s.cold.tissues < 1 ? "No tissues left." : "Tissue ready.");
        return;
      }
      playNoseBlow(0);
      setNotice("You wipe your nose. Your next sneeze is covered.");
      setSave((p) => ({ ...p, cold: next }));
    };
    coldDesk.onBuyTissues = () => {
      const s = latest.current;
      const r = buyTissues(s.cold, s.coins);
      if (!r) {
        setNotice("Can't buy tissues right now.");
        return;
      }
      setNotice("You bought a pack of tissues.");
      setSave((p) => ({ ...p, cold: r.cold, coins: r.coins }));
    };
    coldDesk.onCoughDrop = () => {
      const s = latest.current;
      const next = takeCoughDrop(s.cold, Date.now());
      if (!next) {
        setNotice(
          s.cold.coughDrops < 1
            ? "No cough drops left."
            : "Your throat is already soothed.",
        );
        return;
      }
      setNotice("Cough drop soothes your throat.");
      setSave((p) => ({ ...p, cold: next }));
    };
    coldDesk.onBuyCoughDrops = () => {
      const s = latest.current;
      const r = buyCoughDrops(s.cold, s.coins);
      if (!r) {
        setNotice("Can't buy cough drops right now.");
        return;
      }
      setNotice("You bought a pack of cough drops.");
      setSave((p) => ({ ...p, cold: r.cold, coins: r.coins }));
    };
    coldDesk.onFeverPatch = () => {
      const s = latest.current;
      const next = applyFeverPatch(s.cold, Date.now());
      if (!next) {
        setNotice(
          s.cold.feverPatches < 1
            ? "No fever patches left."
            : "You already have a fever patch on.",
        );
        return;
      }
      setNotice("Cooling fever patch applied — fever easing.");
      setSave((p) => ({ ...p, cold: next }));
    };
    coldDesk.onBuyFeverPatches = () => {
      const s = latest.current;
      const r = buyFeverPatches(s.cold, s.coins);
      if (!r) {
        setNotice("Can't buy fever patches right now.");
        return;
      }
      setNotice("You bought a pack of fever patches.");
      setSave((p) => ({ ...p, cold: r.cold, coins: r.coins }));
    };
    coldDesk.onFluTest = () => {
      const s = latest.current;
      const r = runFluTest(s.cold, Date.now(), s.coins);
      if (!r) {
        setNotice("Not enough coins for a flu test.");
        return;
      }
      setNotice(
        r.result === "flu"
          ? "Flu test positive: it's the flu! Rest up."
          : r.result === "severe"
            ? "Result: bad cold (not the flu)."
            : r.result === "mild"
              ? "Result: mild cold."
              : r.result === "incubating"
                ? "Result: early exposure (incubating)."
                : "Result: healthy!",
      );
      setSave((p) => ({ ...p, cold: r.cold, coins: r.coins }));
    };
    coldDesk.onDrink = () =>
      setSave((s) => ({ ...s, cold: drinkForCold(s.cold, Date.now()) }));
    coldDesk.onSneeze = () => {
      if (react("sneeze")) {
        const now = Date.now();
        coldDesk.lastPlayerSneezeAt = now;
        coldDesk.lastSneezeCovered = tissueReady(coldDesk.cold, now);
        playSneeze(0, bodyOf(latest.current.look) !== "masculine");
        setSave((s) => ({ ...s, cold: markSneezed(s.cold, now) }));
      }
    };
    // dev panel hooks (the debug cold controls); the player-facing ones are above
    coldDesk.onDebugStart = (severity) =>
      setSave((s) => ({
        ...s,
        cold: startColdNow(s.cold, Date.now(), severity),
      }));
    coldDesk.onDebugClear = () =>
      setSave((s) => ({
        ...s,
        cold: { ...DEFAULT_COLD, masked: s.cold.masked },
      }));
    coldDesk.onDebugClearImmunity = () =>
      setSave((s) => ({ ...s, cold: clearImmunity(s.cold) }));
    coldDesk.onDebugSetEnergy = (energy) =>
      setSave((s) => ({
        ...s,
        cold: {
          ...s.cold,
          energy: Math.max(0, Math.min(100, energy)),
          passedOut: energy <= 0 ? s.cold.passedOut : false,
        },
      }));
    coldDesk.onDebugToggleMask = () => {
      const next = toggleMask(latest.current.cold);
      setNotice(next.masked ? "Mask on." : "Mask off.");
      setSave((p) => ({ ...p, cold: next }));
    };
    coldDesk.onDebugToggleRest = () =>
      setSave((s) => ({
        ...s,
        cold: { ...s.cold, resting: !s.cold.resting, passedOut: false },
      }));
    coldDesk.onDebugMedicine = () => {
      const s = latest.current;
      const result = takeMedicine(s.cold, Date.now(), Math.max(s.coins, 100));
      if (!result) return;
      setNotice("Medicine eased your symptoms temporarily.");
      setSave((p) => ({ ...p, cold: result.cold }));
    };
    return () => {
      coldDesk.onExpose = null;
      coldDesk.onFoodExposed = null;
      coldDesk.onHitByNpc = null;
      coldDesk.onNotice = null;
      coldDesk.onStartArg = null;
      coldDesk.onTissue = null;
      coldDesk.onBuyTissues = null;
      coldDesk.onCoughDrop = null;
      coldDesk.onBuyCoughDrops = null;
      coldDesk.onFeverPatch = null;
      coldDesk.onBuyFeverPatches = null;
      coldDesk.onFluTest = null;
      coldDesk.onDrink = null;
      coldDesk.onSneeze = null;
      coldDesk.onDebugStart = null;
      coldDesk.onDebugClear = null;
      coldDesk.onDebugClearImmunity = null;
      coldDesk.onDebugSetEnergy = null;
      coldDesk.onDebugToggleMask = null;
      coldDesk.onDebugToggleRest = null;
      coldDesk.onDebugMedicine = null;
    };
  }, []);
  // The once-a-second cold tick: advances the cold model from the latest save
  // (stepCold), rolls sneezes, coughs and stumbles, lets lingering germ clouds
  // infect, and posts one notice at most. Timers it starts are cleared on cleanup.
  useEffect(() => {
    preloadColdSounds();
    let prevNow = Date.now();
    let buildUpTimer: number | null = null;
    let doubleCoughTimer: number | null = null;
    const timer = window.setInterval(() => {
      const now = Date.now();
      // seconds since the last tick, clamped to 0.1-5 s so a throttled background tab cannot jump the model
      const dt = Math.max(0.1, Math.min(5, (now - prevNow) / 1000));
      const cur = latest.current.cold;
      const isFemale = bodyOf(latest.current.look) !== "masculine";
      coldDesk.isFemale = isFemale;
      const moving = cur.resting ? false : coldDesk.moving;
      const inBed = coldDesk.onBedOrCouch || here.room === "hospital";
      const stepped = stepCold(cur, now, dt, { moving, inBed });
      let nextCold = stepped.cold;
      const event = stepped.event;
      let msg: string | null = null;

      if (event === "passed-out") {
        react("pass-out");
        msg = "You ran out of energy and passed out!";
      } else if (event === "forced-rest") {
        msg = "This cold wiped you out. Rest until you recover some energy.";
      } else if (event === "symptoms") {
        msg = "You feel a cold coming on...";
      } else if (event === "recovered") {
        msg = "Your cold cleared up!";
      } else if (event === "woke-up") {
        msg = "You caught your breath and can get back up.";
      }

      if (!nextCold.resting && shouldSneeze(nextCold, now, coldRoll)) {
        // most sneezes (80%) build up for 1.8 s first, giving time to grab a tissue
        if (coldRoll() < 0.8) {
          playSneezeBuildUp(0);
          coldDesk.sneezeBuildUpUntil = now + 1800;
          coldDesk.pendingSneezeCovered = tissueReady(nextCold, now);
          msg = "Achoo... cover it!";
          if (buildUpTimer !== null) window.clearTimeout(buildUpTimer);
          buildUpTimer = window.setTimeout(() => {
            buildUpTimer = null;
            coldDesk.sneezeBuildUpUntil = 0;
            if (react("sneeze")) {
              coldDesk.lastSneezeCovered = coldDesk.pendingSneezeCovered;
              coldDesk.pendingSneezeCovered = false;
              const sneezeNow = Date.now();
              coldDesk.lastPlayerSneezeAt = sneezeNow;
              spawnGermCloud({
                fromPos: [playerSpot.x, playerSpot.z],
                fromY: playerSpot.y,
                fromYaw: coldDesk.yaw,
                now: sneezeNow,
                severity: coldDesk.cold.severity ?? "mild",
                source: "sneeze",
                indoor: false,
                sneezerMasked: coldDesk.cold.masked,
                coverKind: coldDesk.lastSneezeCovered ? "elbow" : "none",
                fromId: "player",
              });
              playSneeze(0, isFemale);
            }
          }, 1800);
          nextCold = markSneezed(nextCold, now);
        } else if (react("sneeze")) {
          coldDesk.lastPlayerSneezeAt = now;
          coldDesk.lastSneezeCovered = tissueReady(nextCold, now);
          spawnGermCloud({
            fromPos: [playerSpot.x, playerSpot.z],
            fromY: playerSpot.y,
            fromYaw: coldDesk.yaw,
            now,
            severity: nextCold.severity ?? "mild",
            source: "sneeze",
            indoor: false,
            sneezerMasked: nextCold.masked,
            coverKind: coldDesk.lastSneezeCovered ? "elbow" : "none",
            fromId: "player",
          });
          playSneeze(0, isFemale);
          nextCold = markSneezed(nextCold, now);
        }
      } else {
        if (shouldStumble(nextCold, now, moving, coldRoll())) {
          react("stumble");
        }
        const stageNow = coldStage(nextCold, now);
        if (shouldReboundAfterMedicine(nextCold, prevNow, now, coldRoll())) {
          nextCold = { ...nextCold, energy: Math.max(0, nextCold.energy - 5) };
          msg = msg ?? "Your medicine wore off — symptoms are rebounding!";
        }
        if (
          (stageNow === "mild" ||
            stageNow === "severe" ||
            stageNow === "flu") &&
          !symptomsSuppressed(nextCold, now)
        ) {
          if (nextCold.resting || nextCold.passedOut) {
            if (
              !coughBlockedByDrop(nextCold, now, coldRoll()) &&
              coldRoll() <
                (stageNow === "severe" || stageNow === "flu" ? 0.35 : 0.18)
            ) {
              const bad = stageNow === "severe" || stageNow === "flu";
              playCough(bad, 0, isFemale);
              spawnGermCloud({
                fromPos: [playerSpot.x, playerSpot.z],
                fromY: playerSpot.y,
                fromYaw: coldDesk.yaw,
                now,
                severity: stageNow,
                source: "cough",
                indoor: coldDesk.onBedOrCouch || here.room === "hospital",
                sneezerMasked: nextCold.masked,
                coverKind: tissueReady(nextCold, now) ? "tissue" : "none",
                fromId: "player",
              });
              if (shouldDoubleCough(nextCold, now, coldRoll())) {
                if (doubleCoughTimer !== null)
                  window.clearTimeout(doubleCoughTimer);
                doubleCoughTimer = window.setTimeout(() => {
                  doubleCoughTimer = null;
                  playCough(bad, 0, isFemale);
                }, 650);
              }
            }
          } else {
            if (
              coldRoll() <
              (stageNow === "severe" || stageNow === "flu" ? 0.12 : 0.06)
            ) {
              playSniffle(0);
            }
            if (shouldShiver(nextCold, now, coldRoll())) {
              msg = msg ?? "You shiver with fever chills.";
            }
          }
        }
      }
      if (coldDesk.germClouds.length > 0) {
        const activeClouds = pruneGermClouds(coldDesk.germClouds, now);
        coldDesk.germClouds = activeClouds;
        if (!nextCold.masked) {
          for (const cloud of activeClouds) {
            if (!cloudOnFloor(cloud, playerSpot.y)) continue;
            const chance = germCloudChance(
              cloud,
              [playerSpot.x, playerSpot.z],
              now,
              nextCold.masked,
              "player",
            );
            if (chance > 0 && coldRoll() < chance) {
              nextCold = exposeToCold(
                nextCold,
                now,
                coldRoll(),
                cloud.severity,
              );
              msg = msg ?? "You walked through lingering germs!";
              break;
            }
          }
        }
      }
      prevNow = now;
      if (nextCold !== cur) {
        setSave((s) => (s.cold === cur ? { ...s, cold: nextCold } : s));
      }
      if (msg) setNotice(msg);
    }, 1000);
    return () => {
      window.clearInterval(timer);
      if (buildUpTimer !== null) window.clearTimeout(buildUpTimer);
      if (doubleCoughTimer !== null) window.clearTimeout(doubleCoughTimer);
    };
  }, [here.room]);
  /**
   * Fades out, swaps rooms behind the curtain, fades back in. Returns true when
   * a trip started; false (with a notice) when jail, the age gate or the dive
   * rules refuse it, or a trip is already running. `releasing` skips the jail check.
   * Leaving the city abandons a courier run.
   */
  const travel = useCallback(
    (room: RoomId, spawn: Spawn, releasing = false) => {
      if (
        !releasing &&
        !jailAllowsTravel(latest.current.jail, Date.now(), room)
      ) {
        setNotice("Finish your sentence or pay bail to leave.");
        return false;
      }
      if (!mayEnter(room, ADULT_OK)) {
        setNotice(ADULT_NOTICE);
        return false;
      }
      if (!mayDive(room, scuba.get().rented)) {
        setNotice(DIVE_NOTICE);
        return false;
      }
      if (traveling.current) return false;
      traveling.current = true;
      bankPendingLoot(here.room);
      if (here.room === "city") setSave((s) => failCourier(s, "abandoned"));
      void playSoundFile("room-door-open", 0.7);
      setFading(true);
      window.setTimeout(() => {
        setHere(visit(room, spawn));
        void playSoundFile("room-door-close", 0.7);
        setFading(false);
        traveling.current = false;
      }, FADE_MS);
      return true;
    },
    [here.room],
  );

  // following a party leader through a door; a sentence in the cells
  // can't be walked out of that way
  const goWithParty = useCallback(
    (room: RoomId) => {
      if (here.room === "jail") leaveParty();
      else travel(room, ROOMS[room].spawn);
    },
    [travel, here.room],
  );

  // invites from the first frame, not once the lazy panel loads
  useEffect(() => {
    if (!ONLINE) return undefined;
    const offs = [
      listenForPairs(),
      listenForCookOffs(),
      listenForRides(),
      listenForRaces(),
    ];
    return () => offs.forEach((off) => off());
  }, []);
  useEffect(
    () => (ONLINE ? listenForParty(goWithParty) : undefined),
    [goWithParty],
  );

  // the session's sea state is set in one place on every arrival, however
  // she got here (a door, an arrest, a visit, a party): rented gear is on
  // only in the sea rooms, and she is never left afloat in a dry room
  useEffect(() => {
    scuba.set({ wearing: wearsGear(here.room, scuba.get().rented) });
    afloat.on = false;
  }, [here.room]);

  // walking out of a friend's apartment ends the visit (only a real exit:
  // starting a visit from elsewhere mustn't cancel it)
  const lastRoom = useRef(here.room);
  useEffect(() => {
    if (lastRoom.current === "apartment" && here.room !== "apartment")
      endVisit();
    lastRoom.current = here.room;
  }, [here.room]);
  // a visit starts: off to the apartment; turned away: back to the city
  useEffect(() => {
    if (visiting.owner && here.room !== "apartment")
      travel("apartment", ROOMS.apartment.spawn);
  }, [visiting.owner, here.room, travel]);
  useEffect(() => {
    if (!visiting.bounced) return;
    homeVisit.set({ bounced: false });
    setNotice(visiting.note);
    if (here.room === "apartment") travel("city", ROOMS.city.spawn);
  }, [visiting.bounced, visiting.note, here.room, travel]);
  const shownHome =
    visiting.owner && here.room === "apartment"
      ? (visiting.home ?? { locked: false, guests: "look", furniture: [] })
      : save.home;

  // Scene and HUD state that is not saved: the nametag element, mood, dance
  // pick, held items, camera view and the current chat bubble.
  const tag = useRef<HTMLDivElement>(null);
  const [mood, setMood] = useState<Mood>("idle");
  const [dance, setDance] = useState<DanceMoveId>("groove");
  const [holds, setHolds] = useState<Holds>(DEFAULT_HOLDS);
  const [view, setView] = useState<View>(flags.view ?? "room");
  const [chat, setChat] = useState<{ text: string; at: number } | null>(null);
  useEffect(() => {
    if (!chat) return;
    const bubbleMs = flags.still || flags.debug ? 60_000 : BUBBLE_MS;
    const id = window.setTimeout(() => setChat(null), bubbleMs);
    return () => window.clearTimeout(id);
  }, [chat, flags.still, flags.debug]);

  // Small setters handed to panels as props; each writes one slice of the save.
  const setLook = (look: Look) => setSave((s) => ({ ...s, look }));
  const setSwim = (swim: SwimLook) => setSave((s) => ({ ...s, swim }));
  const setBody = (body: BodyShape) => setSave((s) => ({ ...s, body }));
  const setCloset = (closet: ClosetSave) => setSave((s) => ({ ...s, closet }));
  const setMuted = (muted: boolean) =>
    setSave((s) => ({ ...s, settings: { ...s.settings, muted } }));
  const setEffects = (effects: Intensity) =>
    setSave((s) => ({ ...s, settings: { ...s.settings, effects } }));
  const setHighAudio = (highAudio: boolean) =>
    setSave((s) => ({ ...s, settings: { ...s.settings, highAudio } }));
  const setSoftParanoia = (softParanoia: boolean) =>
    setSave((s) => ({ ...s, settings: { ...s.settings, softParanoia } }));
  const setGraphics = (graphics: Graphics) =>
    setSave((s) => ({ ...s, settings: { ...s.settings, graphics } }));
  // signed in, every change goes up to the account a few seconds later.
  // A restored account save remounts the rank-up watcher, so ranks it brings
  // back aren't celebrated as new ones.
  const [restores, setRestores] = useState(0);
  const restoreSave = useCallback(
    (next: SaveV1 | ((current: SaveV1) => SaveV1)) => {
      setSave(next);
      setRestores((n) => n + 1);
    },
    [],
  );
  useCloudSave(save, restoreSave, adoptProgress);
  const onCook = useCooking(save, latest, setSave);
  useCrafting(save, latest, setSave);
  // the strict chat filter: set in the Friends panel, read by the chat
  const setStrictChat = (strictChat: boolean) =>
    setSave((s) => ({ ...s, settings: { ...s.settings, strictChat } }));
  useEffect(
    () => chatPrefs.set({ strict: save.settings.strictChat }),
    [save.settings.strictChat],
  );
  const setPanelOpen = useCallback(
    (panelOpen: boolean) =>
      setSave((s) => ({ ...s, settings: { ...s.settings, panelOpen } })),
    [],
  );
  // Landings are saved immediately, including catches from incomplete trips.
  useEffect(
    () => fishJournalDesk.set({ journal: save.fishJournal }),
    [save.fishJournal],
  );
  useEffect(() => {
    fishJournalDesk.set({
      record: (spot, caught) =>
        setSave((s) => {
          const journal = recordFish(s.fishJournal, spot, caught);
          return journal === s.fishJournal ? s : { ...s, fishJournal: journal };
        }),
    });
    return () => fishJournalDesk.set({ record: null });
  }, []);
  // Marina Derby bridge: mirrors contests and coins, charges the entry fee
  // and pays podium + participation coins atomically in one save write.
  useEffect(
    () => derbyDesk.set({ contests: save.contests, coins: save.coins }),
    [save.contests, save.coins],
  );
  useEffect(() => {
    derbyDesk.set({
      enter: (windowId) => {
        const cur = latest.current;
        if (Object.hasOwn(cur.contests.windows, windowId)) return false;
        if (spend(cur.coins, DERBY_FEE) === null) return false;
        let entered = false;
        setSave((s) => {
          const nextContests = enterContest(s.contests, windowId);
          if (nextContests === s.contests) return s;
          const nextCoins = spend(s.coins, DERBY_FEE);
          if (nextCoins === null) return s;
          entered = true;
          return { ...s, contests: nextContests, coins: nextCoins };
        });
        return entered;
      },
      recordCatch: (startedAt, finishedAt, kg) => {
        let result: ContestCatchResult | null = null;
        setSave((s) => {
          const recorded = recordContestCatch(
            s.contests,
            "marina-derby",
            startedAt,
            finishedAt,
            kg,
          );
          if (!recorded) return s;
          result = recorded;
          return {
            ...s,
            contests: recorded.contests,
            coins: earn(s.coins, recorded.coins),
          };
        });
        return result;
      },
    });
    return () => derbyDesk.set({ enter: null, recordCatch: null });
  }, []);
  // the Zoo's adoption panel reads the saved pet and changes it through `act`
  const petAccountBound = accountHobby(save);
  useEffect(
    () =>
      petDesk.set({
        pet: save.pet,
        name: save.name,
        accountBound: petAccountBound,
      }),
    [save.pet, save.name, petAccountBound],
  );
  usePetShowCompletion(save, latest, setSave);
  useEffect(
    () =>
      petDesk.set({
        act: (change) => setSave((s) => ({ ...s, pet: change(s.pet) })),
      }),
    [],
  );
  // Sunny Acres Farm's panel reads the saved farm and coins and writes them back
  useEffect(
    () => farmDesk.set({ farm: save.farm, coins: save.coins }),
    [save.farm, save.coins],
  );
  useEffect(
    () =>
      farmDesk.set({
        commit: (next, coinDelta) => {
          const { signupPending } = account.get();
          setSave((s) =>
            payHobbyMilestones(
              {
                ...s,
                farm: next.farm,
                coins: Math.max(0, earn(s.coins, coinDelta)),
              },
              signupPending,
            ),
          );
        },
      }),
    [],
  );
  useEffect(
    () => pottery.set({ pots: save.pots, saved: save.pottery }),
    [save.pots, save.pottery],
  );
  useEffect(() => {
    pottery.set({
      commit: (pots) =>
        setSave((s) => ({
          ...s,
          pots,
          pottery: pots.at(-1) ?? null,
        })),
    });
    return () => pottery.set({ commit: null });
  }, []);
  // Gallery 44 consignment desk reads the saved shelf pots, consigned state,
  // and coins and writes them back in one save update.
  useEffect(
    () =>
      galleryConsign.set({
        pots: save.pots,
        consigned: save.consigned,
        coins: save.coins,
      }),
    [save.pots, save.consigned, save.coins],
  );
  useEffect(() => {
    galleryConsign.set({
      commit: (next) =>
        setSave((s) => ({
          ...s,
          pots: next.pots,
          pottery: next.pots.at(-1) ?? null,
          consigned: next.consigned,
          coins: next.coins,
        })),
    });
    return () => galleryConsign.set({ commit: null });
  }, []);
  // Petal & Stem's panel reads the saved bouquet and coins and writes them back
  useEffect(
    () => floristDesk.set({ bouquet: save.bouquet, coins: save.coins }),
    [save.bouquet, save.coins],
  );
  useEffect(
    () =>
      floristDesk.set({
        commit: (next) =>
          setSave((s) => ({ ...s, bouquet: next.bouquet, coins: next.coins })),
      }),
    [],
  );
  // Suburbia Community Garden panel reads the saved garden and coins and writes them back
  useEffect(
    () => gardenDesk.set({ garden: save.garden, coins: save.coins }),
    [save.garden, save.coins],
  );
  useEffect(
    () =>
      gardenDesk.set({
        commit: (next, coinDelta) => {
          const { signupPending } = account.get();
          setSave((s) =>
            payHobbyMilestones(
              {
                ...s,
                garden: next.garden,
                coins: Math.max(0, earn(s.coins, coinDelta)),
              },
              signupPending,
            ),
          );
        },
      }),
    [],
  );
  // The weed pouch, collection, gift day and coins: the pouch panels, shops and the
  // lounger read them from pouchDesk and write back through `commit`
  useEffect(() => {
    // Cross-tab adoption may already have replaced this render's save.
    const current = latest.current;
    pouchDesk.set({
      inventory: current.inventory,
      strainCollection: current.strainCollection,
      grow: current.grow,
      atOwnHome: here.room === "apartment" && !visiting.owner,
      giftDay: current.giftDay,
      coins: current.coins,
    });
  }, [
    save.inventory,
    save.strainCollection,
    save.grow,
    save.giftDay,
    save.coins,
    here.room,
    visiting.owner,
  ]);
  useEffect(
    () =>
      pouchDesk.set({
        commit: (next) =>
          setSave((s) => ({
            ...s,
            inventory: next.inventory,
            strainCollection: next.strainCollection,
            giftDay: next.giftDay,
            coins: next.coins,
          })),
        commitGrow: (growChange) =>
          new Promise<boolean>((resolve) => {
            // Use the same priority as asynchronous save updates already in
            // the queue, so the receipt reflects all of them.
            setTimeout(() => setSave({ growChange, resolve }), 0);
          }),
      }),
    [],
  );
  // Resolve receipts after React commits: false/"rejected" when the change was
  // refused or another tab replaced the save, "temporary" when storage failed.
  useEffect(() => {
    growReceipt?.resolve(growReceipt.ok && !saveReplaced.current);
  }, [growReceipt]);
  useEffect(() => {
    if (bouquetReceipt)
      bouquetReceipt.resolve(
        !bouquetReceipt.ok || saveReplaced.current
          ? "rejected"
          : savePersisted.current
            ? "saved"
            : "temporary",
      );
  }, [bouquetReceipt]);
  const setHome = (home: HomeSave) => setSave((s) => ({ ...s, home }));
  // Swapping cars parks the old one with its damage in garageDamage and
  // restores the new one's remembered damage.
  const setCar = (car: ParkedCar) =>
    setSave((s) => {
      const garageDamage = { ...s.garageDamage };
      const previous = s.car;
      if (previous && previous.id !== car.id) {
        if (previous.damage) garageDamage[previous.id] = previous.damage;
        return {
          ...s,
          garageDamage,
          car: { ...car, damage: garageDamage[car.id] ?? 0 },
        };
      }
      return { ...s, car };
    });
  const setJail = (jail: SaveV1["jail"]) => setSave((s) => ({ ...s, jail }));
  // The practice shelf opens the shoplift panel; a caught attempt runs the arrest first.
  const [shopping, setShopping] = useState(false);
  const [arrest, setArrest] = useState<{
    caught: Caught;
    penalty: Penalty;
  } | null>(null);
  const caught = useCallback(
    (found: Caught) => {
      setShopping(false);
      const penalty = penaltyFor(found.store, found.price, save.crime.offences);
      setArrest({ caught: found, penalty });
    },
    [save.crime.offences],
  );
  const finishArrest = useCallback(() => {
    if (!arrest) return;
    const now = Date.now();
    const { store } = arrest.caught;
    const { penalty } = arrest;
    setSave((s) => ({
      ...failCourier(s, "seized"),
      crime: recordCaught(s.crime, store.id, now, penalty),
      jail: jailAfterArrest(now, penalty) ?? s.jail,
      // the fine takes what the player has, up to the fine
      coins:
        penalty.kind === "fine"
          ? (spend(s.coins, penalty.coins) ?? 0)
          : s.coins,
    }));
    setArrest(null);
    if (penalty.kind === "jail") {
      clearHeat();
      travel("jail", ROOMS.jail.spawn);
    } else {
      setChat({
        text:
          penalty.kind === "warning"
            ? `Officer: a warning, and a day's ban from ${store.name}.`
            : `Officer: a ${penalty.coins} coin fine, paid on the spot.`,
        at: now,
      });
    }
  }, [arrest, travel]);
  useEffect(() => {
    arrestDesk.onCapture = (jail) => {
      if (traveling.current) return false;
      releaseControls();
      driving.request = "leave";
      setSave((s) => ({ ...failCourier(s, "seized"), jail }));
      travel("jail", ROOMS.jail.spawn);
      return true;
    };
    return () => {
      arrestDesk.onCapture = null;
    };
  }, [travel]);
  useEffect(() => {
    heistCallbacks.onPayout = (coins, xp) => {
      setSave((s) => {
        const res = addXp(s.progression, "street", xp);
        return {
          ...s,
          coins: earn(s.coins, coins + res.coins),
          progression: res.progression,
        };
      });
    };
    heistCallbacks.onAlarm = (minStars) => heistAlarmHeat(minStars);
    heistCallbacks.onEject = (target, spawn) => {
      releaseControls();
      travel(target, spawn);
    };
    heistCallbacks.onNotice = (text) => setNotice(text);
    return () => {
      heistCallbacks.onPayout = null;
      heistCallbacks.onAlarm = null;
      heistCallbacks.onEject = null;
      heistCallbacks.onNotice = null;
    };
  }, [travel]);

  // Released players arrive outside the jail, by the gate.
  const release = useCallback(() => {
    setSave((s) => ({ ...s, jail: { endsAt: null } }));
    travel("city", ROOMS.jail.portals[0].targetSpawn, true);
    void loadDialogue().then(
      () => {
        const { text } = pickLine({
          role: "police",
          situation: "state-released-from-jail",
          rng: Math.random,
        });
        setChat({ text, at: Date.now() });
      },
      () => {},
    );
  }, [travel]);
  // wall-clock time at this render, for time-limited UI (jail, buffs); not a ticking clock
  const now = Date.now();
  // bumped by the Overlay's ride button; World rides the next slide on each bump
  const [rides, setRides] = useState(0);
  const [game, setGame] = useState<MinigameId | null>(null);
  // a finished game pays its grade; quitting early (null) pays nothing
  const endGame = (grade: PayGrade | null) => {
    setGame(null);
    if (grade && game) setSave((s) => rewardLegacy(s, game, grade));
  };
  // a finished sports game pays its grade, and a bonus for a personal best
  const { pending, shown } = prizeDesk.use();
  useEffect(() => prizeDesk.set({ bests: save.bests }), [save.bests]);
  useEffect(() => ownLook.set({ look: save.look }), [save.look]);
  useEffect(() => {
    if (!pending) return;
    const now = Date.now();
    const result = scorePrize(
      latest.current,
      pending.game,
      pending.score,
      now,
      pending.coinMultiplier,
    );
    if (!result) {
      clearPending();
      return;
    }
    // the chosen first-night path finishes with its ordinary prize: no extra pay
    setSave((s) =>
      withNightDone(applyPrize(s, pending.game, result), pending.game),
    );
    const at = postPrize(result.prize, result.daily, result.xp);
    clearPending();
    // an account's score also goes to the server, which pays the real XP
    void reportScore(pending.game, pending.score, at, adoptProgress);
    if (!latest.current.settings.muted)
      playFanfare(
        result.prize.grade === "S" ? 1 : result.prize.grade === "A" ? 0.6 : 0,
      );
  }, [pending, adoptProgress]);
  // a finished paid shift pays its wage and XP on its ladder, and posts the slip
  const shiftPending = shiftDesk.use().pending;
  useEffect(() => {
    if (!shiftPending) return;
    const now = Date.now();
    const { job, result } = shiftPending;
    // the slip is read from the last render; the save itself is updated from
    // its latest state, so a prize paid in the same tick is not overwritten
    const r = finishShift(latest.current, job, result, now);
    setSave((s) => finishShift(s, job, result, now).save);
    // an account's shift is judged and its XP paid by the server (a result
    // no station can produce changes nothing and isn't sent)
    if (r.save !== latest.current) void reportShift(job, result, adoptProgress);
    shiftDesk.set({
      pending: null,
      slip: {
        job,
        coins: r.coins,
        xp: r.xp,
        clean: r.clean,
        slow: r.slow,
        night: r.night,
        promotion: r.promotion
          ? `${CAREER_DEFS[r.promotion.career].label} · ${r.promotion.name}`
          : null,
        bonus: r.promotion?.bonus ?? 0,
      },
    });
  }, [shiftPending, adoptProgress]);
  // recurring NPCs read their memories of the player from the desk (a layout
  // effect, so it is filled before any NPC's greeting effect runs); each
  // meeting they report is folded into the save (once per day per NPC)
  useLayoutEffect(
    () => npcDesk.set({ memories: save.npcs, player: save.name }),
    [save.npcs, save.name],
  );
  const metNpcs = npcDesk.use().met;
  useEffect(() => {
    if (metNpcs.length === 0) return;
    const day = dayOf(Date.now());
    setSave((s) => {
      const npcs = metNpcs.reduce((all, key) => meet(all, key, day), s.npcs);
      return npcs === s.npcs ? s : { ...s, npcs };
    });
    npcDesk.set({ met: [] });
  }, [metNpcs]);
  // opening the game on a new day counts toward the streak (and again if the
  // tab stays open past midnight); a milestone pays and celebrates
  useEffect(() => {
    let live = true;
    const count = () =>
      // the rules load on demand, not with the first download
      void import("./streakCheckIn.ts").then(
        (m) => live && m.countToday(latest, setSave),
      );
    count();
    const id = window.setInterval(count, 60_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);

  return (
    <ReducedMotionContext.Provider value={reducedMotion}>
      <main className="app">
        <LoadingVeil />
        <div className="status-cards">
          {shown && (
            <LazyPanel>
              <PrizeCard />
            </LazyPanel>
          )}
          <RankMoment
            key={restores}
            progression={save.progression}
            muted={save.settings.muted}
          />
          <LazyPanel>
            <UpdatePrompt />
          </LazyPanel>
        </div>
        <LazyPanel>
          <StreakPanel streak={save.streak} />
        </LazyPanel>
        <CollectionsHost
          visited={save.visited}
          finds={save.finds}
          donations={save.donations}
          wardrobe={save.wardrobe}
          claimed={save.sets}
          bests={save.bests}
          crafts={save.crafts}
          cooking={save.cooking}
          pet={save.pet}
          farm={save.farm}
          garden={save.garden}
          fishJournal={save.fishJournal}
          photoAssignments={save.photoAssignments ?? []}
          guestPhotoRewards={me?.isGuest !== false}
          onClaim={(id) =>
            setSave((s) => {
              const claim = claimSet(s, id);
              return claim.ok
                ? { ...s, coins: claim.coins, sets: claim.sets }
                : s;
            })
          }
        />
        {!save.onboarded && (
          <LazyPanel>
            <Onboarding
              name={save.name}
              look={save.look}
              onName={(name) =>
                setSave((s) => ({
                  ...s,
                  name: me && !me.isGuest ? me.name : name,
                }))
              }
              onLook={setLook}
              onCustomize={() => setPanelOpen(true)}
              onNight={(ladder) =>
                setSave((s) => ({
                  ...s,
                  firstNight: pickNightPath(s.firstNight, ladder),
                }))
              }
              onDone={() => setSave((s) => ({ ...s, onboarded: true }))}
            />
          </LazyPanel>
        )}
        {save.onboarded && (
          <LazyPanel>
            <FirstNight
              night={save.firstNight}
              room={venue}
              online={nightOnline}
              onPick={(ladder) =>
                setSave((s) => ({
                  ...s,
                  firstNight: pickNightPath(s.firstNight, ladder),
                }))
              }
              // the map's own travel: land on the sidewalk outside the door
              onGo={(path) => {
                const place = VENUE_PLACES.find((v) => v.room === path.room);
                if (place) travel("city", place.spawn);
              }}
              onFriends={() => friends.set({ open: true })}
            />
          </LazyPanel>
        )}
        <BoothHost room={here.room} look={save.look} body={save.body} />
        <RoomAudio room={here.room} muted={save.settings.muted} />
        <World
          dressing={save.settings.panelOpen}
          dollFrozen={dollFrozen}
          room={here.room}
          arrival={here.arrival}
          look={save.look}
          swim={save.swim}
          body={save.body}
          rides={rides}
          onGame={setGame}
          slideAt={flags.slide}
          mood={mood}
          dance={dance}
          holds={holds}
          effects={save.settings.effects}
          highAudio={save.settings.highAudio}
          softParanoia={save.settings.softParanoia}
          // walking ends a dance, so the Dance mood drops back to idle
          onMove={() => setMood((m) => (m === "dance" ? "idle" : m))}
          view={view}
          tag={tag}
          quality={flags.quality}
          graphics={save.settings.graphics}
          still={flags.still}
          onPortal={(portal) => travel(portal.target, portal.targetSpawn)}
          home={shownHome}
          onShelf={() => setShopping(true)}
          onHome={visiting.owner ? undefined : setHome}
          car={parkedOrHome(save.car)}
          onPark={setCar}
          pet={save.pet}
        />
        <div className="tag" ref={tag} data-chat={chat?.text}>
          {chat && (
            <p className="bubble" role="status">
              {chat.text}
            </p>
          )}
          <p className="nametag">
            {save.name} · Lv {levelOf(totalXp(save.progression))}
            {titleLabel(save.progression) && (
              <small className="player-title">
                {titleLabel(save.progression)}
              </small>
            )}
          </p>
        </div>
        <LazyPanel>
          <PeerCard />
        </LazyPanel>
        {ONLINE && (
          <>
            <LazyPanel>
              <FriendsPanel
                onGo={(room, spawn) => travel(room, spawn ?? ROOMS[room].spawn)}
                strictChat={save.settings.strictChat}
                onStrictChat={setStrictChat}
                save={save}
                onSave={setSave}
              />
            </LazyPanel>
            <LazyPanel>
              <DuelPanel />
            </LazyPanel>
            <LazyPanel>
              <TogetherPanel />
            </LazyPanel>
            <LazyPanel>
              <CookOffInvite />
            </LazyPanel>
            <LazyPanel>
              <PartyPanel />
            </LazyPanel>
            <LazyPanel>
              <RidePanel />
            </LazyPanel>
            <LazyPanel>
              <RacePanel />
            </LazyPanel>
            <LazyPanel>
              <ConnectionNote />
            </LazyPanel>
          </>
        )}
        <div className="fade" data-on={fading} aria-hidden="true" />
        {notice && (
          <p className="notice" role="status">
            <span>{notice}</span>
            <button
              type="button"
              className="popup-close"
              aria-label="Close notice"
              onClick={() => setNotice(null)}
            >
              <CloseIcon />
            </button>
          </p>
        )}
        {(venue === "city" ||
          venue === "boxing-gym" ||
          venue === "la-noche") && (
          <LazyPanel>
            <FightPanel room={here.room} venue={venue} />
          </LazyPanel>
        )}
        <LazyPanel>
          <WantedHud inCity={here.room === "city"} />
        </LazyPanel>
        {(here.room === "city" || save.courier.run || save.courier.result) && (
          <LazyPanel>
            <CourierHud
              save={save}
              setSave={setSave}
              inCity={here.room === "city"}
              fading={fading}
              adoptProgress={adoptProgress}
            />
          </LazyPanel>
        )}
        {here.room === "city" && (
          <LazyPanel>
            <CityNews />
          </LazyPanel>
        )}
        {(here.room === "hospital" || save.injury.endsAt !== null) && (
          <LazyPanel>
            <InjuryHud
              injury={save.injury}
              hospital={here.room === "hospital"}
              coins={save.coins}
              onTreat={() => setSave({ treatedAt: Date.now() })}
            />
          </LazyPanel>
        )}
        <FeverOverlay cold={save.cold} />
        {sneezeArg && (
          <LazyPanel onContinue={() => setSneezeArg(null)}>
            <SneezeArgHud
              arg={sneezeArg}
              onUpdate={(next) => {
                setSneezeArg(next);
                if (next.done === "hit") {
                  coldDesk.onHitByNpc?.(
                    next.fromPos,
                    next.npcHasCold,
                    next.npcSeverity,
                  );
                }
              }}
              onClose={() => setSneezeArg(null)}
            />
          </LazyPanel>
        )}
        <LazyPanel>
          <ColdHud
            cold={save.cold}
            hospital={here.room === "hospital"}
            apartment={here.room === "apartment"}
            coins={save.coins}
            onMedicine={() => {
              setSave((s) => {
                const result = takeMedicine(s.cold, Date.now(), s.coins);
                if (!result) return s;
                setNotice("You took cold medicine.");
                return { ...s, cold: result.cold, coins: result.coins };
              });
            }}
            onDrink={() => {
              setSave((s) => {
                setNotice("You drank some water.");
                return { ...s, cold: drinkForCold(s.cold, Date.now()) };
              });
            }}
            onToggleRest={() => {
              setSave((s) => {
                const now = Date.now();
                if (
                  !s.cold.resting &&
                  !coldDesk.onBedOrCouch &&
                  here.room !== "hospital"
                ) {
                  setNotice("Sit or lie on a bed or couch to rest.");
                  return s;
                }
                const next = setResting(s.cold, !s.cold.resting, now);
                if (next.resting !== s.cold.resting) {
                  setNotice(
                    next.resting
                      ? coldStage(next, now) !== "healthy"
                        ? "You lie down to rest and cough it out."
                        : "You take a quick rest."
                      : "You get back up.",
                  );
                }
                return { ...s, cold: next };
              });
            }}
            onTissue={() => coldDesk.onTissue?.()}
            onBuyTissues={() => coldDesk.onBuyTissues?.()}
            onToggleMask={() => {
              const next = toggleMask(latest.current.cold);
              setNotice(next.masked ? "Mask on." : "Mask off.");
              setSave((s) => ({ ...s, cold: next }));
            }}
          />
        </LazyPanel>
        {here.room === "city" && (
          <LazyPanel>
            {venue === "city" && (me?.isGuest !== false || cloudReady) && (
              <CarMeetPanel
                car={save.car}
                journal={save.carMeets}
                onJoin={async (slot) => {
                  const meet = meetAt(wallSeconds() * 1000);
                  const position: [number, number] = [
                    playerSpot.x,
                    playerSpot.z,
                  ];
                  const inVehicle = !!driving.session || !!driving.passenger;
                  if (
                    meet.slot !== slot ||
                    account.get().me?.id !== me?.id ||
                    !canAttendMeet(meet, save.car, position, inVehicle)
                  )
                    return false;
                  const guest = me?.isGuest !== false;
                  if (
                    !guest &&
                    !(await reportCityEvent(
                      { kind: "car-meet", slot },
                      adoptProgress,
                    ))
                  )
                    return false;
                  setSave((current) =>
                    account.get().me?.id === me?.id &&
                    sameSaveIdentity(current, save)
                      ? guest
                        ? (recordCarMeet(
                            current,
                            meet,
                            position,
                            inVehicle,
                            true,
                          ) ?? current)
                        : confirmCarMeet(current, slot)
                      : current,
                  );
                  return true;
                }}
              />
            )}
            <CityEventPopup
              inCity={
                venue === "city" && !driving.session && !driving.passenger
              }
              claimed={save.progression.city}
              wardrobe={save.wardrobe}
              coins={save.coins}
              onBuy={(event, id) => {
                if (
                  event.kind !== "traveling-merchant" ||
                  venue !== "city" ||
                  account.get().me?.id !== me?.id ||
                  (me?.isGuest === false && !cloudReady) ||
                  driving.session ||
                  driving.passenger
                )
                  return;
                const at: [number, number] = [playerSpot.x, playerSpot.z];
                const time =
                  me?.isGuest === false
                    ? wallSeconds()
                    : popupClocks[event.kind]();
                setSave((current) => {
                  if (!sameSaveIdentity(current, save)) return current;
                  const result = buyPopupItem(
                    current,
                    event.slot,
                    id,
                    at,
                    time,
                  );
                  return result.ok
                    ? {
                        ...current,
                        coins: result.state.coins,
                        wardrobe: [...result.state.wardrobe],
                      }
                    : current;
                });
              }}
              onJoin={async (event) => {
                if (isPopupKind(event.kind)) {
                  if (
                    venue !== "city" ||
                    driving.session ||
                    driving.passenger ||
                    account.get().me?.id !== me?.id ||
                    (me?.isGuest === false && !cloudReady)
                  )
                    return;
                  if (me?.isGuest === false) {
                    if (!(await reportCityEvent(event, adoptProgress))) {
                      setNotice(
                        "Couldn't join yet. Try again while the event is on.",
                      );
                      return;
                    }
                    if (account.get().me?.id !== me.id) return;
                  } else {
                    setSave((current) =>
                      sameSaveIdentity(current, save)
                        ? rewardCityEvent(current, event)
                        : current,
                    );
                  }
                  if (event.kind === "street-performer") playCheer(0.5);
                  if (event.kind === "popup-party") setMood("dance");
                  return;
                }
                setSave((s) => rewardCityEvent(s, event));
                void reportCityEvent(event, adoptProgress);
                // the mob is a dance: join in
                if (event.kind === "flashmob") setMood("dance");
              }}
            />
          </LazyPanel>
        )}
        <Overlay
          onPhotoCapture={(shot) =>
            setSave((current) => {
              const identity = account.get();
              if (
                identity.me?.id !== me?.id ||
                (identity.me?.isGuest === false && !identity.cloudReady) ||
                !sameSaveIdentity(current, save)
              )
                return current;
              const location = captureLocation.current;
              if (
                location.venue !== shot.room ||
                (shot.room === "city" && location.district !== shot.district)
              )
                return current;
              const weather = readWeather();
              const actual = {
                ...shot,
                hour: cityHour(),
                rain: weather.kind === "snow" ? 0 : weather.rain,
              };
              const before = current.photoAssignments ?? [];
              const photoAssignments = recordPhotoAssignment(before, actual);
              return withPhotoAssignments(
                current,
                photoAssignments,
                account.get().me?.isGuest !== false,
              );
            })
          }
          dollFrozen={dollFrozen}
          setDollFrozen={setDollFrozen}
          room={here.room}
          roomName={
            here.room === "apartment" && visiting.owner
              ? `${visiting.owner.name}'s apartment`
              : ROOMS[here.room].name
          }
          look={save.look}
          setLook={setLook}
          swim={save.swim}
          setSwim={setSwim}
          body={save.body}
          setBody={setBody}
          closet={save.closet}
          setCloset={setCloset}
          progression={save.progression}
          shifts={save.shifts}
          onTitle={(title) => {
            setSave((s) => ({
              ...s,
              progression: selectTitle(s.progression, title),
            }));
            void reportTitle(title, adoptProgress);
          }}
          coins={save.coins}
          wardrobe={save.wardrobe}
          onBuy={(id, store, day) => {
            const r = buyItem(
              { coins: save.coins, wardrobe: save.wardrobe },
              id,
              store,
              day,
            );
            if (r.ok)
              setSave((s) => ({
                ...s,
                coins: r.state.coins,
                wardrobe: [...r.state.wardrobe],
              }));
            return r;
          }}
          crime={save.crime}
          onSteal={(id, storeId) => {
            crime("shoplift");
            // only an item not owned pays XP, so only that is sent
            if (!latest.current.wardrobe.includes(id))
              void reportLift(id, storeId, adoptProgress);
            setSave((s) => rewardSteal(s, id, storeId));
          }}
          onCaught={caught}
          onRide={() => setRides((n) => n + 1)}
          onPlayGame={setGame}
          onCityTravel={(spawn) => travel("city", spawn)}
          muted={save.settings.muted}
          setMuted={setMuted}
          graphics={save.settings.graphics}
          setGraphics={setGraphics}
          mood={mood}
          setMood={setMood}
          dance={dance}
          setDance={setDance}
          holds={holds}
          setHolds={setHolds}
          effects={save.settings.effects}
          setEffects={setEffects}
          highAudio={save.settings.highAudio}
          setHighAudio={setHighAudio}
          softParanoia={save.settings.softParanoia}
          setSoftParanoia={setSoftParanoia}
          view={view}
          setView={setView}
          panelOpen={save.settings.panelOpen}
          challenges={save.challenges}
          setPanelOpen={setPanelOpen}
          car={parkedOrHome(save.car)}
          setCar={setCar}
          records={save.records}
          onBuyRecord={(id) => {
            const r = buyRecord(save.coins, save.records, id);
            if (r.ok)
              setSave((s) => ({ ...s, coins: r.coins, records: r.records }));
          }}
          onRepairCar={() =>
            setSave((s) => {
              const car = s.car;
              if (!car) return s;
              const price = repairPrice(car.damage ?? 0);
              if (price === 0) return s;
              const coins = spend(s.coins, price);
              const garageDamage = { ...s.garageDamage };
              delete garageDamage[car.id];
              return coins === null
                ? s
                : { ...s, coins, garageDamage, car: { ...car, damage: 0 } };
            })
          }
          garage={save.garage}
          onBuyCar={(id) => {
            const r = buyCar(save.coins, save.garage, id);
            if (!r.ok) return;
            // the new car waits at the home curb, ready to drive
            setSave((s) => ({
              ...s,
              coins: r.coins,
              garage: r.garage,
              ...(s.car?.damage && {
                garageDamage: { ...s.garageDamage, [s.car.id]: s.car.damage },
              }),
              car: {
                ...parkedOrHome(null),
                id,
                color: s.car?.color ?? "#ff4fb3",
              },
            }));
          }}
          onSpend={(price) => {
            const left = spend(save.coins, price);
            if (left === null) return false;
            setSave((s) => ({ ...s, coins: left }));
            return true;
          }}
        />
        {here.room === "apartment" && visiting.owner && !visitHidden && (
          <p className="notice" role="status">
            <span>You&apos;re at {visiting.owner.name}&apos;s place.</span>
            <button
              type="button"
              className="popup-close"
              aria-label="Close visit notice"
              onClick={() => setVisitHidden(true)}
            >
              <CloseIcon />
            </button>
          </p>
        )}
        {/* a panel that fails to load shows the Reload card for itself only,
            and an arrest still ends with its penalty saved */}
        {(venue === "museum" || save.museumTrails?.active) && (
          <LazyPanel>
            <TrailPanel
              venue={venue}
              journal={save.museumTrails}
              onStart={(id) =>
                setSave((s) => {
                  const museumTrails = startTrail(s.museumTrails, id, venue);
                  return museumTrails ? { ...s, museumTrails } : s;
                })
              }
              onInspect={() =>
                setSave((s) =>
                  advanceTrailSave(
                    s,
                    venue,
                    account.get().me?.isGuest !== false,
                  ),
                )
              }
            />
          </LazyPanel>
        )}
        {visibleSecretChains(venue, save.secretChains).length > 0 && (
          <LazyPanel>
            <SecretJournalPanel
              room={here.room}
              venue={venue}
              journal={save.secretChains}
              onInspect={(id) => {
                const position = secretPlayerPosition(
                  here.room,
                  venue,
                  playerSpot,
                );
                const journal = latest.current.secretChains;
                if (
                  !position ||
                  traveling.current ||
                  !canInspectSecret(journal, id, venue, position)
                )
                  return;
                pendingSecret.current = { id, step: journal?.steps[id] ?? 0 };
                const { signupPending } = account.get();
                setSave((s) => {
                  const next = inspectSecretSave(s, id, venue, position);
                  return next === s
                    ? s
                    : payHobbyMilestones(next, signupPending);
                });
              }}
            />
          </LazyPanel>
        )}
        {venue === "salon" && !visiting.owner && (
          <LazyPanel>
            <PerfumeryPanel
              produce={save.garden.produce}
              journal={save.perfumery}
              onBrew={(request) => {
                const receiptId = crypto.randomUUID();
                const result = brewFragrance(save, request, receiptId);
                if (result.ok) {
                  const { signupPending } = account.get();
                  setSave((s) => {
                    if (!sameSaveIdentity(s, save)) return s;
                    const next = brewFragrance(s, request, receiptId);
                    return next.ok
                      ? payHobbyMilestones(next.save, signupPending)
                      : s;
                  });
                  void playSoundFile(
                    result.discovered ? "craft-ceramic" : "street-pour",
                    0.6,
                  );
                }
                return result;
              }}
              onRestyle={(id, color, first, second) =>
                setSave((s) =>
                  sameSaveIdentity(s, save)
                    ? (restyleBottle(s, id, color, first, second) ?? s)
                    : s,
                )
              }
              onEquip={(id) =>
                setSave((s) =>
                  sameSaveIdentity(s, save) ? (equipFragrance(s, id) ?? s) : s,
                )
              }
              onCommission={(id) => {
                const { signupPending } = account.get();
                setSave((s) => {
                  if (!sameSaveIdentity(s, save)) return s;
                  const next = fulfillCommission(s, id);
                  return next ? payHobbyMilestones(next, signupPending) : s;
                });
                void playSoundFile("shop-checkout", 0.6);
              }}
            />
          </LazyPanel>
        )}
        {here.room === "thrift-temple" && (
          <LazyPanel>
            <RestorationPanel
              projects={save}
              coins={save.coins}
              atShop
              onAction={(project, action) =>
                setSave(
                  (s) => restoreFurniture(s, action, Date.now(), project) ?? s,
                )
              }
            />
            <FurnitureShelf
              coins={save.coins}
              stash={save.stash}
              onBought={(coins, stash) =>
                setSave((s) => ({ ...s, coins, stash }))
              }
            />
          </LazyPanel>
        )}
        {here.room === "apartment" && !visiting.owner && !shopping && (
          <LazyPanel>
            <GardenBouquetPanel
              garden={save.garden}
              sharing={!!save.home.sharedBouquet}
              hasBouquet={!!save.bouquet}
              onShare={(show) =>
                setSave((s) => ({
                  ...s,
                  home: shareBouquet(s.home, show ? s.bouquet : null),
                }))
              }
              onArrange={(draft) =>
                new Promise((resolve) =>
                  setTimeout(
                    () =>
                      setSave({
                        bouquetChange: draft,
                        signupPending: account.get().signupPending,
                        resolve,
                      }),
                    0,
                  ),
                )
              }
            />
            <RestorationPanel
              projects={save}
              coins={save.coins}
              atShop={false}
              onAction={(project, action) => {
                const { signupPending } = account.get();
                setSave((s) => {
                  const next = restoreFurniture(s, action, Date.now(), project);
                  return next ? payHobbyMilestones(next, signupPending) : s;
                });
              }}
            />
            <ApartmentPanel
              home={save.home}
              stash={save.stash}
              onChange={setHome}
              onShelf={() => setShopping(true)}
              save={save}
              onCook={onCook}
            >
              {save.home.furniture.some(
                (item) => item.id === "aquarium-tank",
              ) && (
                <AquascapePanel
                  config={save.home.aquascape}
                  discovered={save.visited.includes("aquarium")}
                  onChange={(draft) =>
                    setSave((s) => {
                      const aquascape = changeAquascape(
                        draft,
                        s.visited.includes("aquarium"),
                      );
                      return aquascape
                        ? { ...s, home: { ...s.home, aquascape } }
                        : s;
                    })
                  }
                />
              )}
            </ApartmentPanel>
          </LazyPanel>
        )}
        {here.room === "jail" && (
          <LazyPanel>
            <JailHud
              jail={save.jail}
              coins={save.coins}
              onChange={setJail}
              onPayBail={(coins) => setSave((s) => ({ ...s, coins }))}
              onRelease={release}
            />
          </LazyPanel>
        )}
        {game && (
          <LazyPanel onContinue={() => endGame(null)}>
            <GameOverlay game={game} room={here.room} onClose={endGame} />
          </LazyPanel>
        )}
        {here.room === "apartment" && shopping && (
          <LazyPanel onContinue={() => setShopping(false)}>
            <ShopliftPanel
              crime={save.crime}
              now={now}
              onCaught={caught}
              onClose={() => setShopping(false)}
            />
          </LazyPanel>
        )}
        {arrest && (
          <LazyPanel onContinue={finishArrest}>
            <ArrestSequence onDone={finishArrest} />
          </LazyPanel>
        )}
        <LazyPanel>
          <HeistHud room={here.room} />
        </LazyPanel>
        {here.room === "city" && touch && (
          <LazyPanel>
            <CityJoystick />
          </LazyPanel>
        )}
        <ChatBar
          onSay={(text) => {
            const at = Date.now();
            // a few drinks in, vowels stretch ("heyyy"); online, the server
            // stretches what others see, by the buzz your moves show
            setChat({ text: chatDistort(text, getBuzz(), at), at });
            onlineSession()?.sendChat(text);
          }}
        />
        {DevPanel && (
          <LazyPanel>
            <DevPanel
              room={here.room}
              onGo={(room) => travel(room, ROOMS[room].spawn)}
              onGame={setGame}
              save={save}
              onCoins={(n) => setSave((s) => ({ ...s, coins: s.coins + n }))}
            />
          </LazyPanel>
        )}
        {flags.debug && (
          <LazyPanel>
            <DebugPanel onGo={(room) => travel(room, ROOMS[room].spawn)} />
          </LazyPanel>
        )}
      </main>
    </ReducedMotionContext.Provider>
  );
}

/**
 * Subtle fever camera blur and warm vignette. `feverLevel` runs 0 to 1; below
 * 0.2 nothing draws. Blur grows from 0.35 to 3.15 px and the vignette edge
 * alpha to 0.3 with the level. Re-evaluated on its own 1 s clock.
 */
function FeverOverlay({ cold }: { cold: ColdSave }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const fever = feverLevel(cold, now);
  if (fever < 0.2) return null;
  const blurPx = (0.35 + fever * 2.8).toFixed(2);
  const edgeAlpha = (fever * 0.3).toFixed(3);
  const innerStop = Math.round(62 - fever * 24);
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        zIndex: 5,
        backdropFilter: `blur(${blurPx}px)`,
        WebkitBackdropFilter: `blur(${blurPx}px)`,
        background: `radial-gradient(circle, rgba(255,140,90,0) ${innerStop}%, rgba(255,95,55,${edgeAlpha}) 100%)`,
      }}
    />
  );
}
