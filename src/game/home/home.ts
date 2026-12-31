// The apartment save: the lock, the guest policy, the placed furniture and the
// optional aquascape and shared bouquet, with the toggles and the loader that
// validates a save. Doors start locked. Pure; the apartment room and the
// server's home-use checks both read a HomeSave.
import { cleanAquascape, type Aquascape } from "./aquascape.ts";
import { validateFurniture, type Furniture } from "./decor.ts";
import {
  copySharedBouquet,
  validateBouquet,
  type Bouquet,
} from "../venues/dining/florist.ts";
import { isRecord } from "../core/typed.ts";

/**
 * The apartment save. Doors start locked; the owner opens them to invite
 * friends once multiplayer lands.
 */
export type HomeSave = {
  /** True while the door is locked and visitors cannot enter. */
  locked: boolean;
  /** What friends who visit may do: `look` only, or also `use` the lights,
   * screens and seats. They never move furniture either way. */
  guests: "look" | "use";
  /** Placed pieces (cells on the 8 x 6 grid; see decor.ts). */
  furniture: Furniture[];
  /** The fish tank's contents, present only once the owner set one. */
  aquascape?: Aquascape;
  /** The arrangement the owner has chosen to show to visitors. */
  sharedBouquet?: Bouquet;
};

/** A new player's home: locked, guests may use things, nothing placed. */
export const DEFAULT_HOME: HomeSave = {
  locked: true,
  guests: "use",
  furniture: [],
};

/** Locks an unlocked door and unlocks a locked one. Returns a new save. */
export function toggleLock(home: HomeSave): HomeSave {
  return { ...home, locked: !home.locked };
}

/** Flips what guests may do between looking only and using things. */
export function toggleGuests(home: HomeSave): HomeSave {
  return { ...home, guests: home.guests === "use" ? "look" : "use" };
}

/**
 * A HomeSave from untrusted data. Saves from before the apartment have no home
 * field, and anything malformed falls back to the defaults field by field;
 * furniture, aquascape and bouquet are validated, and invalid ones dropped.
 */
export function validateHome(value: unknown): HomeSave {
  if (!isRecord(value)) {
    return { ...DEFAULT_HOME, furniture: [] };
  }
  const { locked, guests, furniture } = value;
  const aquascape = cleanAquascape(value.aquascape);
  return {
    locked: typeof locked === "boolean" ? locked : DEFAULT_HOME.locked,
    guests:
      guests === "look" || guests === "use" ? guests : DEFAULT_HOME.guests,
    furniture: validateFurniture(furniture),
    ...(aquascape ? { aquascape } : {}),
    ...(validateBouquet(value.sharedBouquet)
      ? { sharedBouquet: copySharedBouquet(value.sharedBouquet) }
      : {}),
  };
}

/** Keep a local bouquet private until its owner explicitly puts it on display. */
export function shareBouquet(
  home: HomeSave,
  bouquet: Bouquet | null,
): HomeSave {
  if (bouquet) return { ...home, sharedBouquet: copySharedBouquet(bouquet) };
  const privateHome = { ...home };
  delete privateHome.sharedBouquet;
  return privateHome;
}
