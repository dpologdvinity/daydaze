// Bridge store between the city scene, the App save loop, and the Metal
// Detector HUD action/panel. Mirrors `cityFindDesk.ts`.
import type { Vec2 } from "../../../game/core/walk.ts";
import {
  emptyMetalDetecting,
  type DigCondition,
  type DigSession,
  type MetalDetectingSave,
  type Treasure,
} from "../../../game/hobbies/metalDetecting.ts";
import { createStore } from "../../rooms/shared/store.ts";

export const metalDetectingDesk = createStore<{
  /** Current saved detecting state (mirrored from `save.metalDetecting`). */
  state: MetalDetectingSave;
  /** Whether the metal detector panel is currently open. */
  open: boolean;
  /** Latest player world position [x, z] in city coordinates, or null indoors. */
  position: Vec2 | null;
  /** Reads the live foot position without using the throttled HUD snapshot. */
  readPosition: (() => Vec2 | null) | null;
  /** Current weather/time condition modifier for daily loot variety. */
  condition: DigCondition;
  /** Whether audio cues are muted by user settings. */
  muted: boolean;
  /** Claims the free starter detector tool (set by `useMetalDetecting`). */
  claim: (() => void) | null;
  /** Commits a completed dig recovery at `siteId` (set by `useMetalDetecting`). */
  recover: ((dig: DigSession) => Treasure | null) | null;
}>({
  state: emptyMetalDetecting(),
  open: false,
  position: null,
  readPosition: null,
  condition: "clear",
  muted: false,
  claim: null,
  recover: null,
});
