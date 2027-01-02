// The local save: its shape (version 1, extended with defaulted fields), the
// localStorage key, and a loader that salvages every valid field from any
// stored JSON so a corrupt or older save never loses the rest. Also
// display-name rules and random guest names.

import {
  challengeJournalFields,
  mergeChallengeJournal,
  type ChallengeJournal,
} from "./city/events/challengeJournal.ts";
import {
  cleanCourier,
  NO_COURIER,
  type CourierSave,
} from "./city/events/courier.ts";
import { cleanPots, type FiredPot } from "./minigames/pottery.ts";
import { cleanConsigned, type ConsignedSave } from "./economy/consign.ts";
import { cleanContests, type ContestsSave } from "./events/contests.ts";
import { cleanSets, cleanVisited } from "./economy/collections.ts";
import { cleanFishJournal, type FishJournal } from "./hobbies/fishJournal.ts";
import {
  cleanPhotoAssignments,
  mergePhotoAssignments,
  withPhotoAssignments,
  type PhotoAssignmentId,
} from "./photo/photoAssignments.ts";
import { cleanFirstNight, type FirstNight } from "./firstNight.ts";
import {
  cleanFarm,
  createDefaultFarm,
  type FarmSave,
} from "./venues/outdoors/farm.ts";
import {
  cleanTrailJournal,
  type TrailJournal,
} from "./hobbies/museumTrails.ts";
import {
  cleanSecretJournal,
  type SecretJournal,
} from "./hobbies/secretChains.ts";
import { cleanRestoration, type Restoration } from "./hobbies/restoration.ts";
import {
  cleanCarMeetJournal,
  mergeCarMeetJournal,
  type CarMeetJournal,
} from "./city/traffic/carMeets.ts";
import { validateBouquet, type Bouquet } from "./venues/dining/florist.ts";
import {
  cleanGarden,
  createDefaultGarden,
  type GardenSave,
} from "./venues/outdoors/garden.ts";
import {
  cleanGiftDay,
  cleanInventory,
  cleanStrainCollection,
  type Inventory,
  type StrainCollection,
} from "./economy/inventory.ts";
import type { RoomId } from "./rooms.ts";
import { isIntensity, type Intensity } from "./effects/buzz.ts";
import {
  DEFAULT_CRIME,
  validateCrime,
  type CrimeSave,
} from "./crime/record.ts";
import { cleanGrow, emptyGrow, type GrowSave } from "./home/grow.ts";
import { DEFAULT_HOME, validateHome, type HomeSave } from "./home/home.ts";
import { STARTER_STASH, validateStash, type Stash } from "./home/stash.ts";
import { DEFAULT_COLD, validateCold, type ColdSave } from "./health/cold.ts";
import {
  DEFAULT_INJURY,
  validateInjury,
  type Injury,
} from "./social/injury.ts";
import { DEFAULT_JAIL, validateJail, type JailSave } from "./jail/jail.ts";
import {
  DEFAULT_LOOK,
  DEFAULT_SWIM,
  validateLook,
  validateSwim,
  type Look,
  type SwimLook,
} from "./avatar/look.ts";
import { cleanBody, DEFAULT_BODY, type BodyShape } from "./avatar/body.ts";
import {
  cleanChallenges,
  NO_CHALLENGES,
  type ChallengeSave,
} from "./economy/challenges.ts";
import { cleanShifts, NO_SHIFTS, type ShiftsSave } from "./economy/shifts.ts";
import {
  cleanStreak,
  NO_STREAK,
  type StreakSave,
} from "./economy/streakSave.ts";
import { cleanMuseumDonations } from "./hobbies/museumDonations.ts";
import { cleanFinds } from "./city/events/finds.ts";
import {
  cleanCrafts,
  EMPTY_CRAFTS,
  missingCraftRuns,
  type CraftSave,
} from "./hobbies/crafting.ts";
import {
  cleanCooking,
  EMPTY_COOKING,
  missingCookingRuns,
  type CookingSave,
} from "./hobbies/cooking.ts";
import {
  payHobbyMilestones,
  payMergedHobbyScores,
} from "./progression/hobbyRewards.ts";
import {
  mergeHobbyRecords,
  mergeHobbyUpload,
} from "./progression/hobbyMilestones.ts";
import { cleanBests, type Bests } from "./economy/prizes.ts";
import { cleanNpcMemories, type NpcMemories } from "./social/npcMemory.ts";
import { validatePet, type PetSave } from "./venues/outdoors/pet.ts";
import {
  cleanGarageDamage,
  cleanParkedCar,
  type ParkedCar,
} from "./city/traffic/drive.ts";
import { cleanGarage, STARTER } from "./venues/dining/garage.ts";
import { cleanGraphics, defaultGraphics, type Graphics } from "./graphics.ts";
import { cleanRecords, type RecordId } from "./economy/records.ts";
import { cleanWardrobe, unlockedLook } from "./economy/shop.ts";
import {
  cleanCloset,
  NO_CLOSET,
  type ClosetSave,
} from "./avatar/closetSave.ts";
import { earn, isCoins, STARTING_COINS } from "./economy/wallet.ts";
import {
  cleanProgression,
  freshProgression,
  type Progression,
} from "./progression/progression.ts";

/** Everything a player keeps between sessions. */
export type SaveV1 = {
  version: 1;
  /** The display name (see `isValidDisplayName`). */
  name: string;
  /** The worn outfit and the swimsuit worn at water venues. */
  look: Look;
  swim: SwimLook;
  /** The wallet balance (wallet.ts). */
  coins: number;
  /** Cumulative account hobby coin payouts included in this wallet. */
  hobbyCoins?: number;
  /** Shop items the player owns; unowned shop looks are never worn. */
  wardrobe: string[];
  body: BodyShape;
  /** Favorite garments and saved outfits (closet.ts); older saves start empty. */
  closet: ClosetSave;
  settings: {
    /** The Graphics menu: a preset or custom switches (graphics.ts). */
    graphics: Graphics;
    muted: boolean;
    effects: Intensity;
    /** The dressing-room drawer; closed on a new save. */
    panelOpen: boolean;
    /** Mask swearing in others' chat too, not just slurs. */
    strictChat: boolean;
    /** Subtle reverb bloom and low-pass filter on music while high in music venues. */
    highAudio: boolean;
    /** Opt-in soft paranoia at strong weed doses: quieter ambient sound and NPC glances. */
    softParanoia: boolean;
  };
  // Added after v1 shipped: older saves load with these defaults.
  home: HomeSave;
  /** Furniture owned, placed or not (stash.ts); older saves get the starter set. */
  stash: Stash;
  jail: JailSave;
  injury: Injury;
  cold: ColdSave;
  crime: CrimeSave;
  courier: CourierSave;
  /** Each game's personal best. */
  bests: Bests;
  /** Today's challenges already reached. */
  challenges: ChallengeSave;
  progression: Progression;
  /** Your car where you last parked it; null waits at the home spot. */
  car: ParkedCar | null;
  carMeets?: CarMeetJournal;
  /** Local guest active event completions, separate from attendance. */
  cityChallenges?: ChallengeJournal;
  /** The road cars you own; the starter always. */
  garage: string[];
  /** Damage retained when changing which garage car is parked outside. */
  garageDamage?: Record<string, number>;
  /** Records bought at Vinyl Vault, for the record player at home. */
  records: RecordId[];
  /** Whether the first-visit walkthrough has been finished or skipped. */
  onboarded: boolean;
  /** The first-session night out: the chosen path and whether it is done
   * (firstNight.ts). Absent on saves that predate it, which are never prompted. */
  firstNight?: FirstNight;
  /** The album: every place you've been, in the order you first went. */
  visited: RoomId[];
  /** Public city collectibles discovered permanently. */
  finds: readonly string[];
  /** City objects and rare discovery certificates accepted by the museum. */
  donations: readonly string[];
  /** Photography assignments completed, independent of local print retention. */
  photoAssignments?: PhotoAssignmentId[];
  /** Closet sets whose reward you've claimed (collections.ts). */
  sets: string[];
  /** The pet adopted at the Zoo, or null (pet.ts). */
  pet: PetSave | null;
  /** Sunny Acres Farm plot state, harvested produce and animal interactions. */
  farm: FarmSave;
  /** Permanent home cooking recipe records. */
  cooking: CookingSave;
  /** Latest fired Clay Day piece (mirrors newest entry in `pots`). */
  pottery: FiredPot | null;
  /** Fired Clay Day pieces displayed at home, newest last. */
  pots: FiredPot[];
  /** Handcrafted keepsakes and their permanent mastery records. */
  crafts: CraftSave;
  /** Pots consigned at Gallery 44 and the daily collection ledger. */
  consigned: ConsignedSave;
  /** Fishing contest history (last 8 windows) and trophy latch. */
  contests: ContestsSave;
  /** Heaviest landed fish by species and fishing spot. */
  fishJournal: FishJournal;
  /** The florist bouquet in hand, or null. */
  bouquet: Bouquet | null;
  /** Optional journals; absent until first used, so a fresh save omits them. */
  museumTrails?: TrailJournal;
  secretChains?: SecretJournal;
  restoration?: Restoration;
  cabinetRestoration?: Restoration;
  /** Suburbia Community Garden plot state and produce inventory. */
  garden: GardenSave;
  /** The weed pouch (inventory.ts); kept at 13+ too, but only used at 18+. */
  inventory: Inventory;
  /** Named varieties collected through the 18+ shops. */
  strainCollection: StrainCollection;
  /** The private adult-tier home grow pots. */
  grow: GrowSave;
  /** The day (challenges.ts `dayOf`) the friend's free item was last taken. */
  giftDay: number;
  /** The daily streak (streak.ts); saves from before it start with none. */
  streak: StreakSave;
  /** Paid shifts worked (shifts.ts); saves from before jobs start with none. */
  shifts: ShiftsSave;
  /** What recurring NPCs remember of you (npcMemory.ts); none before it. */
  npcs: NpcMemories;
  /** Stable local profile identity across renames and upgrades; never sent over room protocol. */
  profileId?: string;
};

/** Profile ids are URL-safe tokens, at most 64 characters. */
const PROFILE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Validates a local profile identity string, returning undefined if absent or invalid. */
export function cleanProfileId(value: unknown): string | undefined {
  return typeof value === "string" && PROFILE_ID_RE.test(value)
    ? value
    : undefined;
}

/**
 * Whether two saves represent the same local player/account for merging
 * monotonic hobby discoveries. Compares `profileId` whenever either save
 * carries one so renames stay linked, distinct accounts sharing a display name
 * stay isolated, and an unidentified save never merges into an identified one;
 * falls back to `name` only when both are legacy saves without `profileId`.
 */
export function sameSaveIdentity(a: SaveV1, b: SaveV1): boolean {
  if (a.profileId !== undefined || b.profileId !== undefined) {
    return a.profileId !== undefined && a.profileId === b.profileId;
  }
  return a.name === b.name;
}

/** A fresh random profile id, with a non-UUID fallback for old runtimes. */
function defaultProfileId(): string {
  if (typeof crypto.randomUUID === "function") {
    return `p_${crypto.randomUUID()}`;
  }
  const bytes = new Uint32Array(2);
  crypto.getRandomValues(bytes);
  return `p_${bytes[0].toString(36)}_${bytes[1].toString(36)}`;
}

/**
 * Ensures `save` carries a valid stable `profileId`, generating one when
 * absent so fresh and migrated legacy saves remain linked across renames.
 */
export function ensureProfileId(
  save: SaveV1,
  createId: () => string = defaultProfileId,
): SaveV1 {
  if (cleanProfileId(save.profileId) !== undefined) return save;
  return {
    ...save,
    profileId: cleanProfileId(createId()) ?? defaultProfileId(),
  };
}

/** The localStorage key the save lives under. */
export const SAVE_KEY = "daydaze-save-v1";

/**
 * A fresh save for a new player named `name`, with fresh copies of every
 * default (nothing shared).
 */
export function createDefaultSave(name: string): SaveV1 {
  return {
    version: 1,
    name,
    look: { ...DEFAULT_LOOK },
    swim: { ...DEFAULT_SWIM },
    coins: STARTING_COINS,
    wardrobe: [],
    body: { ...DEFAULT_BODY },
    closet: { ...NO_CLOSET, favorites: [], outfits: [] },
    settings: {
      graphics: defaultGraphics(),
      muted: false,
      effects: "full",
      strictChat: false,
      panelOpen: false,
      highAudio: true,
      softParanoia: false,
    },
    home: { ...DEFAULT_HOME, furniture: [] },
    stash: { ...STARTER_STASH },
    jail: { ...DEFAULT_JAIL },
    injury: { ...DEFAULT_INJURY },
    cold: { ...DEFAULT_COLD },
    crime: { ...DEFAULT_CRIME, bans: {}, stolen: {} },
    courier: { ...NO_COURIER },
    bests: {},
    challenges: { ...NO_CHALLENGES, done: [] },
    progression: freshProgression(),
    streak: { ...NO_STREAK, days: [], frozen: [] },
    shifts: { ...NO_SHIFTS, worked: {} },
    car: null,
    garage: [STARTER],
    records: [],
    onboarded: false,
    visited: [],
    finds: [],
    donations: [],
    sets: [],
    pet: null,
    farm: createDefaultFarm(),
    cooking: EMPTY_COOKING,
    pottery: null,
    pots: [],
    crafts: EMPTY_CRAFTS,
    consigned: { pieces: [], day: 0, collected: 0 },
    contests: { windows: {}, trophy: false },
    fishJournal: {},
    bouquet: null,
    garden: createDefaultGarden(),
    inventory: {},
    strainCollection: [],
    grow: emptyGrow(),
    giftDay: 0,
    npcs: {},
  };
}

/** The entries of a parsed JSON object; anything else yields no fields. */
function fieldsOf(value: unknown): Map<string, unknown> {
  return new Map(
    typeof value === "object" && value !== null ? Object.entries(value) : [],
  );
}

/**
 * Parses stored save JSON, keeping each field that validates and defaulting the
 * rest. Null or unparseable input gives a default save named `fallbackName`;
 * worn shop items the wardrobe does not own are taken off.
 */
export function loadSave(raw: string | null, fallbackName: string): SaveV1 {
  let parsed: unknown = null;
  try {
    parsed = raw === null ? null : JSON.parse(raw);
  } catch {
    // Corrupt storage falls through to the defaults below.
  }
  // Any version is salvaged field by field: a valid name or look survives.
  const save = fieldsOf(parsed);
  const settings = fieldsOf(save.get("settings"));
  const name = save.get("name");
  const look = save.get("look");
  const swim = save.get("swim");
  const coins = save.get("coins");
  const hobbyCoins = save.get("hobbyCoins");
  // `hobbyCoins` and the other optional fields are spread in only when valid,
  // so absent stays absent and a save round-trips byte for byte.
  const bouquet = save.get("bouquet");
  const museumTrails = cleanTrailJournal(save.get("museumTrails"));
  const secretChains = cleanSecretJournal(save.get("secretChains"));
  const restoration = cleanRestoration(save.get("restoration"));
  const cabinetRestoration = cleanRestoration(save.get("cabinetRestoration"));
  const carMeets = cleanCarMeetJournal(save.get("carMeets"));
  const wardrobe = cleanWardrobe(save.get("wardrobe"));
  const garage = cleanGarage(save.get("garage"));
  const home = validateHome(save.get("home"));
  // saves from before the Graphics menu hold a plain auto/high/low `quality`
  const graphics = cleanGraphics(
    settings.get("graphics"),
    settings.get("quality"),
  );
  const muted = settings.get("muted");
  const effects = settings.get("effects");
  const panelOpen = settings.get("panelOpen");
  const strictChat = settings.get("strictChat");
  const highAudio = settings.get("highAudio");
  const softParanoia = settings.get("softParanoia");
  const defaults = createDefaultSave(
    isValidDisplayName(name) ? name : fallbackName,
  );
  const garageDamage = cleanGarageDamage(save.get("garageDamage"), garage);
  const photoAssignments = cleanPhotoAssignments(save.get("photoAssignments"));
  const firstNight = cleanFirstNight(save.get("firstNight"));
  return {
    ...defaults,
    look: validateLook(look) ? unlockedLook(look, wardrobe) : defaults.look,
    // saves from before the Water Park have no swimsuit slot yet
    swim: validateSwim(swim) ? { ...swim } : defaults.swim,
    // saves from before the economy start with the starting coins
    coins: isCoins(coins) ? coins : defaults.coins,
    ...(typeof hobbyCoins === "number" &&
    Number.isSafeInteger(hobbyCoins) &&
    hobbyCoins >= 0
      ? { hobbyCoins }
      : {}),
    wardrobe,
    body: cleanBody(save.get("body")),
    closet: cleanCloset(save.get("closet")),
    settings: {
      graphics,
      muted: typeof muted === "boolean" ? muted : defaults.settings.muted,
      // saves from before the drunk effects have no effects field yet
      effects: isIntensity(effects) ? effects : defaults.settings.effects,
      // saves from before the dressing-room drawer have no panelOpen field yet
      panelOpen:
        typeof panelOpen === "boolean"
          ? panelOpen
          : defaults.settings.panelOpen,
      strictChat:
        typeof strictChat === "boolean"
          ? strictChat
          : defaults.settings.strictChat,
      highAudio:
        typeof highAudio === "boolean"
          ? highAudio
          : defaults.settings.highAudio,
      softParanoia:
        typeof softParanoia === "boolean"
          ? softParanoia
          : defaults.settings.softParanoia,
    },
    home,
    stash: validateStash(save.get("stash"), home.furniture),
    jail: validateJail(save.get("jail")),
    injury: validateInjury(save.get("injury")),
    cold: validateCold(save.get("cold")),
    crime: validateCrime(save.get("crime")),
    courier: cleanCourier(save.get("courier")),
    bests: cleanBests(save.get("bests")),
    challenges: cleanChallenges(save.get("challenges")),
    progression: cleanProgression(save.get("progression")),
    car: cleanParkedCar(save.get("car"), (id) => garage.includes(id)),
    ...(carMeets ? { carMeets } : {}),
    ...challengeJournalFields(save.get("cityChallenges")),
    garage,
    ...(Object.keys(garageDamage).length > 0 ? { garageDamage } : {}),
    records: cleanRecords(save.get("records")),
    // a save from before onboarding belongs to someone who already knows
    // their way around; only a brand-new player gets the walkthrough
    onboarded:
      typeof save.get("onboarded") === "boolean"
        ? save.get("onboarded") === true
        : save.size > 0,
    visited: cleanVisited(save.get("visited")),
    finds: cleanFinds(save.get("finds")),
    donations: cleanMuseumDonations(save.get("donations")),
    ...(firstNight ? { firstNight } : {}),
    ...(photoAssignments.length ? { photoAssignments } : {}),
    sets: cleanSets(save.get("sets")),
    pet: validatePet(save.get("pet")),
    farm: cleanFarm(save.get("farm")),
    cooking: cleanCooking(save.get("cooking")),
    ...(() => {
      const pots = cleanPots(save.get("pots"), save.get("pottery"));
      return { pottery: pots.at(-1) ?? null, pots };
    })(),
    crafts: cleanCrafts(save.get("crafts")),
    consigned: cleanConsigned(save.get("consigned")),
    contests: cleanContests(save.get("contests")),
    fishJournal: cleanFishJournal(save.get("fishJournal")),
    bouquet: validateBouquet(bouquet) ? bouquet : null,
    ...(museumTrails ? { museumTrails } : {}),
    ...(secretChains ? { secretChains } : {}),
    ...(restoration ? { restoration } : {}),
    ...(cabinetRestoration ? { cabinetRestoration } : {}),
    garden: cleanGarden(save.get("garden")),
    inventory: cleanInventory(save.get("inventory")),
    strainCollection: cleanStrainCollection(save.get("strainCollection")),
    grow: cleanGrow(save.get("grow")),
    giftDay: cleanGiftDay(save.get("giftDay")),
    streak: cleanStreak(save.get("streak")),
    shifts: cleanShifts(save.get("shifts")),
    npcs: cleanNpcMemories(save.get("npcs")),
    ...(() => {
      const profileId = cleanProfileId(save.get("profileId"));
      return profileId !== undefined ? { profileId } : {};
    })(),
  };
}

/**
 * The save another tab just wrote (a `storage` event's new value), or null when
 * there is nothing to adopt: the key was cleared or it matches `current`. A tab
 * that adopts before its next write never overwrites the other tab's progress.
 */
export function adoptStoredSave(
  current: SaveV1,
  raw: string | null,
  fallbackName: string,
  guestPhotoRewards = false,
): SaveV1 | null {
  if (raw === null || raw === serializeSave(current)) return null;
  const stored = loadSave(raw, fallbackName);
  // A different player's save (another profile) replaces ours outright;
  // the same player's save is merged so neither tab loses hobby progress.
  if (!sameSaveIdentity(stored, current)) return stored;
  let merged = mergeHobbyRecords(stored, current);
  // If the other tab lacks cooking or craft runs we have, carry over the
  // material stocks too, so merged records never outrun their ingredients.
  if (
    missingCookingRuns(current.cooking, merged.cooking) ||
    missingCraftRuns(current.crafts, merged.crafts)
  ) {
    const materials = mergeHobbyUpload(stored, current, false);
    merged = {
      ...merged,
      cooking: materials.cooking,
      crafts: materials.crafts,
      pots: materials.pots,
      pottery: materials.pottery,
      farm: { ...merged.farm, groceries: materials.farm.groceries },
      garden: { ...merged.garden, produce: materials.garden.produce },
    };
  }
  const carMeets = mergeCarMeetJournal(stored.carMeets, current.carMeets);
  if (carMeets !== merged.carMeets)
    merged = { ...merged, ...(carMeets ? { carMeets } : {}) };
  const cityChallenges = mergeChallengeJournal(
    stored.cityChallenges,
    current.cityChallenges,
  );
  if (
    cityChallenges.journal !== stored.cityChallenges &&
    cityChallenges.journal
  ) {
    merged = {
      ...merged,
      cityChallenges: cityChallenges.journal,
      coins: guestPhotoRewards
        ? earn(merged.coins, cityChallenges.coins)
        : merged.coins,
    };
  }
  // a night finished in either tab stays finished
  if (current.firstNight?.done && !merged.firstNight?.done)
    merged = { ...merged, firstNight: current.firstNight };
  const storedPhotos = stored.photoAssignments ?? [];
  const photoAssignments = mergePhotoAssignments(
    storedPhotos,
    current.photoAssignments ?? [],
  );
  if (photoAssignments !== storedPhotos)
    merged = withPhotoAssignments(merged, photoAssignments, guestPhotoRewards);
  return payHobbyMilestones(payMergedHobbyScores(stored, merged, Date.now()));
}

/**
 * What a tab does before saving `current`: adopt the save another tab stored
 * since this one last read or wrote (`lastKnown`), or write its own. Reading the
 * stored value at write time means a late or reordered `storage` event can
 * never bring back an older snapshot.
 */
export function planPersist(
  current: SaveV1,
  stored: string | null,
  lastKnown: string | null,
  fallbackName: string,
  guestPhotoRewards = false,
): { adopt: SaveV1 } | { write: string } {
  if (stored !== null && stored !== lastKnown) {
    const adopt = adoptStoredSave(
      current,
      stored,
      fallbackName,
      guestPhotoRewards,
    );
    if (adopt) return { adopt };
  }
  return { write: serializeSave(current) };
}

/** The save as JSON for localStorage. */
export function serializeSave(save: SaveV1): string {
  return JSON.stringify(save);
}

/**
 * Whether a name is 2-16 ASCII letters, digits, spaces, underscores or hyphens,
 * with no leading or trailing space.
 */
export function isValidDisplayName(name: unknown): name is string {
  // ASCII only, so look-alike letters cannot impersonate other players.
  return (
    typeof name === "string" &&
    /^[A-Za-z0-9 _-]{2,16}$/.test(name) &&
    name.trim() === name
  );
}

/**
 * Word lists for random guest names, e.g. "JuicyBloom4821". The longest pair
 * (6 + 6 letters) plus four digits is exactly 16, the display-name maximum.
 */
const GUEST_ADJECTIVES = [
  "Mango",
  "Juicy",
  "Golden",
  "Sunny",
  "Tangy",
  "Peachy",
  "Velvet",
  "Glossy",
] as const;

const GUEST_NOUNS = [
  "Guest",
  "Bloom",
  "Slice",
  "Nectar",
  "Grove",
  "Breeze",
] as const;

// Clamps out-of-range or NaN randoms so the name is always valid.
function pick(random: () => number, count: number): number {
  const index = Math.floor(random() * count);
  return index > 0 ? Math.min(index, count - 1) : 0;
}

/** A random guest name like "PeachyBloom4821", always a valid display name. */
export function generateGuestName(random: () => number): string {
  const adjective = GUEST_ADJECTIVES[pick(random, GUEST_ADJECTIVES.length)];
  const noun = GUEST_NOUNS[pick(random, GUEST_NOUNS.length)];
  return `${adjective}${noun}${1000 + pick(random, 9000)}`;
}
