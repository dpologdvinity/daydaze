// The apartment save: the lock and the placed furniture. Doors start locked.
import { cleanAquascape, type Aquascape } from "./aquascape.ts";
import { validateFurniture, type Furniture } from "./decor.ts";
import {
  copySharedBouquet,
  validateBouquet,
  type Bouquet,
} from "../venues/dining/florist.ts";
import { isRecord } from "../core/typed.ts";

// The apartment save. Doors start locked; the owner opens them to invite
// friends once multiplayer lands.
export type HomeSave = {
  locked: boolean;
  /** What friends who visit may do: `look` only, or also `use` the lights,
   * screens and seats. They never move furniture either way. */
  guests: "look" | "use";
  furniture: Furniture[];
  aquascape?: Aquascape;
  /** The arrangement the owner has chosen to show to visitors. */
  sharedBouquet?: Bouquet;
};

export const DEFAULT_HOME: HomeSave = {
  locked: true,
  guests: "use",
  furniture: [],
};

export function toggleLock(home: HomeSave): HomeSave {
  return { ...home, locked: !home.locked };
}

/** Flips what guests may do between looking only and using things. */
export function toggleGuests(home: HomeSave): HomeSave {
  return { ...home, guests: home.guests === "use" ? "look" : "use" };
}

// Saves from before the apartment have no home field; anything malformed
// falls back to the defaults.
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
