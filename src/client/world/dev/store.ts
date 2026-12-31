// The dev panel's shared state: a tiny module store that carries readouts and
// switches between the Canvas (its own React root) and the DOM panel, plus the
// switches and panel layout remembered in localStorage across reloads.
// Development only; see DevTools.tsx.
import { useSyncExternalStore } from "react";
import type * as THREE from "three";
import type { DevWeather } from "../../city/weather/daylight.ts";
import type { CameraPreset } from "./cameraPresets.ts";
import type { RoomId } from "../../../game/rooms.ts";

/** The panel's tabs. */
export type DevTab =
  "go" | "view" | "player" | "render" | "scene" | "audio" | "net";

/** Every tab in display order (also validates saved prefs). */
export const DEV_TABS: readonly DevTab[] = [
  "go",
  "view",
  "player",
  "render",
  "scene",
  "audio",
  "net",
];

/** Type guard for a saved tab name. */
function isDevTab(value: unknown): value is DevTab {
  return typeof value === "string" && DEV_TABS.some((t) => t === value);
}

/** Readouts the probe samples twice a second. */
export type DevStats = {
  fps: number;
  /** The camera's position as display text. */
  camera: string;
  /** Draw calls and triangles of the last frame (gl.info.render). */
  calls: number;
  triangles: number;
  /** GPU-resident geometries, textures and compiled programs (gl.info). */
  geometries: number;
  textures: number;
  programs: number;
  /** Lights and objects counted in the scene graph. */
  lights: number;
  objects: number;
  /** The player's position as display text, and her facing in radians. */
  player: string;
  playerYaw: number;
};

/** Smallest panel size in px (resizing and saved sizes below these are rejected). */
export const MIN_PANEL_WIDTH = 280;
export const MIN_PANEL_HEIGHT = 200;
/** Opacity range of the panel; fully see-through would hide it. */
export const MIN_PANEL_OPACITY = 0.4;
export const MAX_PANEL_OPACITY = 1;

/** Clamps panel opacity into the supported dev range [0.4, 1]. */
export function clampOpacity(value: number): number {
  if (!Number.isFinite(value)) return MAX_PANEL_OPACITY;
  return Math.min(MAX_PANEL_OPACITY, Math.max(MIN_PANEL_OPACITY, value));
}

/** Switches and layout, all remembered across reloads. */
export type DevPrefs = {
  /** The panel is shown (toggled with the backquote key). */
  open: boolean;
  /** Collapsed to a small pill. */
  minimized: boolean;
  tab: DevTab;
  /** Draw every material as wireframe. */
  wireframe: boolean;
  /** Fly the free camera instead of the game camera. */
  freeCam: boolean;
  /** Show grid and axes helpers. */
  helpers: boolean;
  /** Render at half resolution to relieve a slow GPU. */
  halfRes: boolean;
  /** Panel opacity in [0.4, 1]. */
  opacity: number;
  /** Section titles the user has folded shut. */
  closed: readonly string[];
  /** Panel position from the top left, px; null is the default top center. */
  at: readonly [number, number] | null;
  /** Panel size [width, height] in px; null uses the default CSS size. */
  size: readonly [number, number] | null;
};

/** Active transform gizmo mode for the selected scene object. */
export type GizmoMode = "off" | "translate" | "rotate" | "scale";

/** What the inspector shows: an object, or one instance of an instanced mesh. */
export type Selection = {
  object: THREE.Object3D;
  instanceId: number | null;
};

/** Range and one-tap presets for the walking speed multiplier (1 = normal). */
export const MIN_WALK_SPEED = 0.25;
export const MAX_WALK_SPEED = 5;
export const WALK_SPEED_PRESETS: readonly number[] = [0.5, 1, 2, 3, 5];

/** Clamps a walking speed multiplier into the supported dev range. */
export function clampWalkSpeed(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_WALK_SPEED, Math.max(MIN_WALK_SPEED, value));
}

/**
 * A spot `offset` meters from the nearest NPC (non-finite positions skipped), on
 * the side `from` is on and facing her, as `{ x, z, yaw }`; null when there is
 * no NPC. When `from` is on top of her, the spot goes to her +z side.
 */
export function nearestNpcTarget(
  fromX: number,
  fromZ: number,
  npcs: Iterable<{ x: number; z: number }>,
  offset = 1.2,
): { x: number; z: number; yaw: number } | null {
  let best: { x: number; z: number } | null = null;
  let bestDist = Infinity;
  for (const npc of npcs) {
    if (!Number.isFinite(npc.x) || !Number.isFinite(npc.z)) continue;
    const d = Math.hypot(npc.x - fromX, npc.z - fromZ);
    if (d < bestDist) {
      bestDist = d;
      best = npc;
    }
  }
  if (!best) return null;
  const dx = fromX - best.x;
  const dz = fromZ - best.z;
  const d = Math.hypot(dx, dz);
  const ux = d > 0.01 ? dx / d : 0;
  const uz = d > 0.01 ? dz / d : 1;
  const x = best.x + ux * offset;
  const z = best.z + uz * offset;
  const yaw = Math.atan2(best.x - x, best.z - z);
  return { x, z, yaw };
}

/** Range of the free camera turntable speed, radians per second. */
export const MIN_TURNTABLE_SPEED = 0.1;
export const MAX_TURNTABLE_SPEED = 3;

/** Clamps turntable auto-orbit angular speed (rad/s) into the supported range. */
export function clampTurntableSpeed(value: number): number {
  if (!Number.isFinite(value)) return 0.6;
  return Math.min(MAX_TURNTABLE_SPEED, Math.max(MIN_TURNTABLE_SPEED, value));
}

/** State that only lasts for the page (pausing survives no reload). */
export type DevState = DevStats &
  DevPrefs & {
    paused: boolean;
    selection: Selection | null;
    gizmoMode: GizmoMode;
    /** Active city clock override in hours, or null for the real clock. */
    devHour: number | null;
    /** Active city weather override, or null for auto/URL flag. */
    devWeather: DevWeather;
    /** Player walking speed multiplier (1 = normal, up to 5×). */
    walkSpeed: number;
    /** Hide game HUD while keeping the WebGL canvas and dev panel visible. */
    hideHud: boolean;
    /** Auto-orbit free camera around its target each frame. */
    turntable: boolean;
    /** Turntable auto-orbit speed in radians per second. */
    turntableSpeed: number;
    /** Render walkable area surfaces/blockers wireframe at y = 0.05. */
    showWalkArea: boolean;
    /** Render directional light shadow camera frustum helpers. */
    showShadowFrustums: boolean;
    /** Render vertex normals helper on the selected mesh. */
    showNormals: boolean;
    /** Geometry count captured on first sample or baseline reset. */
    geoBaseline: number | null;
    /** Texture count captured on first sample or baseline reset. */
    texBaseline: number | null;
    /** Rolling FPS history (capped at 60 samples). */
    fpsHistory: readonly number[];
    /** Rolling frame-time (ms) history (capped at 60 samples). */
    msHistory: readonly number[];
    /** Explicit DPR override from the dev panel, or null for automatic. */
    dprOverride: number | null;
  };

/** localStorage key for the remembered prefs. */
export const PREFS_KEY = "daydaze:dev-panel";

/** What a first visit (or a reset) starts with. */
export const DEFAULT_PREFS: DevPrefs = {
  open: false,
  minimized: false,
  tab: "go",
  wireframe: false,
  freeCam: false,
  helpers: false,
  halfRes: false,
  opacity: MAX_PANEL_OPACITY,
  closed: [],
  at: null,
  size: null,
};

/** Reads saved prefs, keeping only well-formed fields. */
export function parsePrefs(raw: string | null): DevPrefs {
  const prefs: DevPrefs = { ...DEFAULT_PREFS };
  if (raw === null) return prefs;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return prefs;
  }
  if (typeof parsed !== "object" || parsed === null) return prefs;
  const flags = [
    "open",
    "minimized",
    "wireframe",
    "freeCam",
    "helpers",
    "halfRes",
  ] as const;
  for (const key of flags) {
    const v: unknown = Reflect.get(parsed, key);
    if (typeof v === "boolean") prefs[key] = v;
  }
  const tab: unknown = Reflect.get(parsed, "tab");
  if (isDevTab(tab)) prefs.tab = tab;
  const opacity: unknown = Reflect.get(parsed, "opacity");
  if (typeof opacity === "number" && Number.isFinite(opacity)) {
    prefs.opacity = clampOpacity(opacity);
  }
  const closed: unknown = Reflect.get(parsed, "closed");
  if (Array.isArray(closed)) {
    prefs.closed = closed.filter((c): c is string => typeof c === "string");
  }
  const at: unknown = Reflect.get(parsed, "at");
  if (
    Array.isArray(at) &&
    at.length === 2 &&
    at.every((n) => typeof n === "number" && Number.isFinite(n))
  ) {
    prefs.at = [Number(at[0]), Number(at[1])];
  }
  const size: unknown = Reflect.get(parsed, "size");
  if (
    Array.isArray(size) &&
    size.length === 2 &&
    size.every((n) => typeof n === "number" && Number.isFinite(n)) &&
    Number(size[0]) >= MIN_PANEL_WIDTH &&
    Number(size[1]) >= MIN_PANEL_HEIGHT
  ) {
    prefs.size = [Number(size[0]), Number(size[1])];
  }
  return prefs;
}

/** Saved prefs, or the defaults when storage is unreadable. */
function loadPrefs(): DevPrefs {
  try {
    return parsePrefs(localStorage.getItem(PREFS_KEY));
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

// made on first read, not at import, so a production build (which keeps only
// useFreeCam) does no work and touches no storage when the module loads
let state: DevState | null = null;

/** Saved prefs plus fresh session-only state and zeroed readouts. */
const initialState = (): DevState => ({
  ...loadPrefs(),
  paused: false,
  selection: null,
  gizmoMode: "off",
  devHour: null,
  devWeather: null,
  walkSpeed: 1,
  hideHud: false,
  turntable: false,
  turntableSpeed: 0.6,
  showWalkArea: false,
  showShadowFrustums: false,
  showNormals: false,
  geoBaseline: null,
  texBaseline: null,
  fpsHistory: [],
  msHistory: [],
  dprOverride: null,
  fps: 0,
  camera: "",
  calls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  programs: 0,
  lights: 0,
  objects: 0,
  player: "",
  playerYaw: 0,
});
/** Subscribers woken by `patch`. */
const listeners = new Set<() => void>();

/** The current state, read outside React (in useFrame, handlers). */
export const devState = (): DevState => (state ??= initialState());

/** The keys of DevPrefs: only changes to these are written to storage. */
const PREF_KEYS: ReadonlySet<string> = new Set(Object.keys(DEFAULT_PREFS));

/** Merges `next` in, saves prefs if any changed and wakes subscribers. */
export function patch(next: Partial<DevState>): void {
  const merged = { ...devState(), ...next };
  if (next.walkSpeed !== undefined) {
    merged.walkSpeed = clampWalkSpeed(next.walkSpeed);
  }
  if (next.turntableSpeed !== undefined) {
    merged.turntableSpeed = clampTurntableSpeed(next.turntableSpeed);
  }
  if (next.opacity !== undefined) {
    merged.opacity = clampOpacity(next.opacity);
  }
  state = merged;
  // the stats tick (twice a second) touches no prefs, so it never writes
  if (Object.keys(next).some((k) => PREF_KEYS.has(k))) {
    const {
      open,
      minimized,
      tab,
      wireframe,
      freeCam,
      helpers,
      halfRes,
      opacity,
      closed,
      at,
      size,
    } = state;
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          open,
          minimized,
          tab,
          wireframe,
          freeCam,
          helpers,
          halfRes,
          opacity,
          closed,
          at,
          size,
        }),
      );
    } catch {
      // storage full or blocked: the panel still works, it just forgets
    }
  }
  for (const fn of listeners) fn();
}

/** Resets layout, tab and view switches back to defaults (keeping panel open). */
export function resetPrefs(): void {
  patch({
    ...DEFAULT_PREFS,
    open: true,
    paused: false,
    walkSpeed: 1,
    hideHud: false,
    turntable: false,
    turntableSpeed: 0.6,
    showWalkArea: false,
    showShadowFrustums: false,
    showNormals: false,
    dprOverride: null,
    gizmoMode: "off",
  });
}

/** Subscribes to state changes; returns the unsubscribe. */
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The whole state, re-rendering on every change. */
export function useDev(): DevState {
  return useSyncExternalStore(subscribe, devState);
}

// production builds subscribe to nothing (and read false)
const subscribeNoop = () => () => {};
const alwaysFalse = () => false;

/** Whether the free camera is on, so World can pause its own camera rig. */
export function useFreeCam(): boolean {
  return useSyncExternalStore(
    import.meta.env?.DEV ? subscribe : subscribeNoop,
    import.meta.env?.DEV ? () => devState().freeCam : alwaysFalse,
  );
}

/** Dev walking speed multiplier (1 in production builds). */
export function getDevWalkSpeed(): number {
  return import.meta.env?.DEV ? devState().walkSpeed : 1;
}

/** The live scene and renderer, registered by the probe for the panel. */
export const canvas: {
  scene: THREE.Scene | null;
  gl: THREE.WebGLRenderer | null;
  camera: () => THREE.Camera | null;
  /** Where the orbit controls look, when the rig has them. */
  lookTarget: () => THREE.Vector3 | null;
  /** Live player pose, read on demand so copy buttons are never stale. */
  playerPose: () => { pos: string; yaw: number } | null;
} = {
  scene: null,
  gl: null,
  camera: () => null,
  lookTarget: () => null,
  playerPose: () => null,
};

/** Panel buttons that act inside the Canvas; the probe fills them in. */
export const actions: {
  /** Moves the player to the camera's ground point. */
  teleport: (() => void) | null;
  /** Places the player at room/world coordinates (clamped to the walkable area). */
  teleportTo: ((x: number, z: number, yaw?: number) => void) | null;
  /** Places the player beside the nearest mounted NPC, facing them. */
  teleportToNearestNpc: (() => boolean) | null;
  /** Turns the free camera on and points it at the selection. */
  focus: (() => void) | null;
  /** Turns the free camera on and eases it to a named preset around target. */
  applyPreset: ((preset: CameraPreset) => void) | null;
  /** Renders one frame manually while the frameloop is paused. */
  stepFrame: (() => void) | null;
  /** Resets geometry and texture memory baselines to current counts. */
  resetMemoryBaseline: (() => void) | null;
} = {
  teleport: null,
  teleportTo: null,
  teleportToNearestNpc: null,
  focus: null,
  applyPreset: null,
  stepFrame: null,
  resetMemoryBaseline: null,
};

// The room the player is in, pushed by the panel (App's `here.room`). `?room=`
// only records the boot room, so nothing may read the URL for this (#1813).
let devRoom = "city";

/** Records the live room; called by the panel whenever the room changes. */
export function setDevRoom(room: string): void {
  devRoom = room;
}

/** The live room, read at click time so handlers never see a stale value. */
export function getDevRoom(): string {
  return devRoom;
}

/** A teleport waiting for a room swap to finish; stale after PENDING_TELEPORT_MS. */
interface PendingTeleport {
  room: string;
  x: number;
  z: number;
  yaw?: number | undefined;
  expires: number;
}
const PENDING_TELEPORT_MS = 5000;
let pendingTeleport: PendingTeleport | null = null;

/**
 * Travels to `room` (when not already there) and places the player at x,z. The
 * room swap happens after a fade and builds a new player, so a teleport called
 * right away would hit the outgoing room (#1814, #1821): it is parked and the
 * new room's probe applies it on arrival with `applyPendingTeleport`.
 */
export function goAndTeleport(
  room: RoomId,
  x: number,
  z: number,
  yaw: number | undefined,
  onGo: (room: RoomId) => void,
  now: number = Date.now(),
): void {
  if (room === devRoom) {
    pendingTeleport = null;
    actions.teleportTo?.(x, z, yaw);
    return;
  }
  pendingTeleport = { room, x, z, yaw, expires: now + PENDING_TELEPORT_MS };
  onGo(room);
}

/** Probe hook: runs the parked teleport if it is fresh; true when one ran. */
export function applyPendingTeleport(now: number = Date.now()): boolean {
  const p = pendingTeleport;
  pendingTeleport = null;
  if (!p || now > p.expires || p.room !== devRoom || !actions.teleportTo)
    return false;
  actions.teleportTo(p.x, p.z, p.yaw);
  return true;
}
