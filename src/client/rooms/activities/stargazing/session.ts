// The rooftop telescope desk joins the physical walk-to-stand handshake,
// the HUD eyepiece, and the App-owned durable discoveries.
import { createStore } from "../../shared/store.ts";
import {
  EMPTY_CELESTIAL,
  type Aim,
  type CelestialJournal,
  type CelestialTarget,
  type Lens,
} from "../../../../game/hobbies/celestial.ts";
import type { SkyTarget } from "../../../../game/events/stargazing.ts";

/** requested and open are mutually exclusive. Reach is re-read at the time of an observation. */
export const telescopeDesk = createStore<{
  requested: boolean;
  open: boolean;
  readReach: (() => boolean) | null;
  journal: CelestialJournal;
  record:
    ((target: CelestialTarget, aim: Aim, photo: boolean) => boolean) | null;
  setLens: ((lens: Lens) => void) | null;
  adoptLegacy: ((ids: readonly SkyTarget[]) => void) | null;
}>({
  requested: false,
  open: false,
  readReach: null,
  journal: EMPTY_CELESTIAL,
  record: null,
  setLens: null,
  adoptLegacy: null,
});
