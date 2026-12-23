// Bridge cold progression, sneezing, mask protection, and the saved cold
// state owned by App. Mirrors world/injury.ts.

import {
  DEFAULT_COLD,
  type ColdSave,
  type ColdSeverity,
} from "../../game/cold.ts";
import type { Vec2 } from "../../game/walk.ts";

export type ColdSneezeEvent = {
  fromPos: Vec2;
  fromYaw: number;
  sneezerMasked: boolean;
};

export const coldDesk: {
  cold: ColdSave;
  moving: boolean;
  yaw: number;
  lastPlayerSneezeAt: number;
  onExpose: ((event: ColdSneezeEvent) => void) | null;
  onDrink: (() => void) | null;
  onSneeze: (() => void) | null;
  onDebugStart: ((severity: ColdSeverity) => void) | null;
  onDebugClear: (() => void) | null;
} = {
  cold: DEFAULT_COLD,
  moving: false,
  yaw: 0,
  lastPlayerSneezeAt: 0,
  onExpose: null,
  onDrink: null,
  onSneeze: null,
  onDebugStart: null,
  onDebugClear: null,
};

/** NPCs the player has sneezed on this session (npcId -> infected timestamp). */
export const infectedNpcs = new Map<string, number>();

// ?debug=1 exposes helpers for testing and screenshots.
if (
  typeof window !== "undefined" &&
  new URLSearchParams(location.search).get("debug") === "1"
) {
  Object.assign(window, {
    daydazeCold: {
      start: (severity: ColdSeverity = "mild") =>
        coldDesk.onDebugStart?.(severity),
      clear: () => coldDesk.onDebugClear?.(),
      sneeze: () => coldDesk.onSneeze?.(),
      expose: (fromPos: Vec2, fromYaw: number, sneezerMasked = false) =>
        coldDesk.onExpose?.({ fromPos, fromYaw, sneezerMasked }),
    },
  });
}
