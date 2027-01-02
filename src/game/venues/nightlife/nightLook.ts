// The signature look of a weekly night or annual gala: how far its room's
// own lights dim, what it paints over the room, and the pure motion math for
// the mall rave's lasers and confetti cannons. Pure, no React or three.js: the
// client (src/client/rooms/nightlife/NightDecor.tsx) draws it.

import type { ClubNight } from "../../events/events.ts";
import type { RoomId } from "../../rooms.ts";

type NightId = ClubNight["id"] | "halloween-night";

/** What a night does to the room beyond its decor cloud. */
export type NightLook = {
  /** Scale on the room's own lights (1 leaves them alone, 0 is dark). */
  lights: number;
  /** Scale on the shared key light the dolls are lit by. */
  key: number;
  /** Intensity of the fill light that washes the room. */
  tint: number;
  /** The fill light's color, when not the night's own glow color. */
  tintColor?: string;
  /**
   * Without one the look is only the dimming and the backdrop.
   * `lasers`: a canopy of colored beams and confetti cannons.
   * `blacklight`: saturated and white surfaces fluoresce on their own.
   */
  signature?: "lasers" | "blacklight";
  /**
   * Scale on unlit, fog-free sky art and flat unlit scenery, for rooms whose
   * sky is a picture (a sunset skyline) that no light dims; it also goes cool.
   */
  shade?: number;
  /**
   * Height scale for a room's skyline (a mesh tagged `userData.skyline` with
   * the street's y), so towers that fill the view drop below the deck.
   */
  skyline?: number;
  /** The sky and fog the room goes to, when it has them. */
  backdrop?: string;
};

/** The looks by night id; a night with no entry only gets its decor cloud. */
export const NIGHT_LOOKS: Partial<Record<NightId, NightLook>> = {
  // The costume gala has a warm amber wash against a purple backdrop.
  "halloween-night": {
    lights: 0.35,
    key: 0.6,
    tint: 0.75,
    tintColor: "#ff7b24",
    backdrop: "#180b25",
  },
  // the mall's lights drop to a glimmer so the beams are the light
  "mall-rave": {
    lights: 0.1,
    key: 0.22,
    tint: 0.5,
    tintColor: "#8a3dff",
    signature: "lasers",
  },
  // the rooftop goes to a deep indigo night so the stars are the show
  stargazing: {
    lights: 0.07,
    key: 0.1,
    tint: 0.4,
    tintColor: "#4f6bff",
    shade: 0.12,
    skyline: 0.3,
    backdrop: "#04081f",
  },
  // a real blacklight room: dark, deep violet, everything else glows by itself
  "uv-night": {
    lights: 0.1,
    key: 0.15,
    tint: 1.6,
    tintColor: "#6a1bff",
    signature: "blacklight",
    backdrop: "#08001c",
  },
};

/**
 * Aim of laser `i` of `n` in a fan at time `t` seconds: a yaw round the
 * vertical and a tilt away from straight down. The fan turns slowly and each
 * beam nods on its own phase, always pointing well below the horizontal
 * ceiling plane and never straight down the wall.
 */
export function laserAim(i: number, n: number, t: number): [number, number] {
  const yaw = (i / n) * Math.PI * 2 + t * 0.35;
  const tilt = 0.95 + Math.sin(t * 0.9 + i * 1.9) * 0.55;
  return [yaw, tilt];
}

/** Seconds between a cannon's shots, and how long its confetti stays up. */
export const CANNON_PERIOD = 6;
/** Seconds a confetti scrap is in the air; it lands as this ends. */
const FLIGHT = 5;

/** Seconds since cannon `k` last fired at clock `t` (the cannons take turns). */
export function cannonAge(k: number, t: number): number {
  const phase = (k * CANNON_PERIOD) / 4;
  return (((t + phase) % CANNON_PERIOD) + CANNON_PERIOD) % CANNON_PERIOD;
}

/**
 * Where a scrap of confetti is `age` seconds after the shot, relative to the
 * cannon, into `out`. `a` and `b` (0..1) are the scrap's own random draws: its
 * speed and its heading; `ceiling` is how high the shot should reach. A scrap
 * climbs on a burst of speed, then air drag takes over and it flutters down at
 * a steady slow fall, drifting sideways as it goes. Past its flight it is
 * parked far below the floor so it simply isn't drawn.
 */
export function confettiAt(
  age: number,
  a: number,
  b: number,
  ceiling: number,
  out: [number, number, number],
): void {
  if (age > FLIGHT) {
    out[0] = out[2] = 0;
    out[1] = -100;
    return;
  }
  // the burst: speed bleeds off quickly (drag) toward a top height H, then a
  // steady fall brings the scrap back to the floor just as its flight ends
  const drag = 1.1; // per second: how fast the burst speed bleeds off
  const H = ceiling * (0.6 + a * 0.4);
  const eased = (1 - Math.exp(-drag * age)) / drag;
  const up = H * drag * eased;
  const fall = (H / FLIGHT) * 1.25 * (age - eased);
  const reach = 2.2 + a * 3;
  const spread = eased;
  const heading = b * Math.PI * 2;
  out[0] =
    Math.cos(heading) * reach * spread + Math.sin(age * 2.3 + b * 9) * 0.3;
  out[1] = Math.max(0.05, up - fall);
  out[2] =
    Math.sin(heading) * reach * spread + Math.cos(age * 1.9 + a * 9) * 0.3;
}

type Vec3 = readonly [number, number, number];

/** A pinned overview camera: where it stands and what it looks at. */
export type NightShot = { eye: Vec3; look: Vec3 };

/**
 * The overview camera a night swaps in for a room's usual one, where the usual
 * one can't show what the night is about: stargazing from the rooftops looks
 * out across the deck to the horizon, not down at the loungers.
 */
const NIGHT_VIEWS: Partial<
  Record<NightId, Partial<Record<RoomId, NightShot>>>
> = {
  stargazing: {
    "hotel-rooftop": { eye: [1.5, 6.5, 11], look: [0, 3.4, -4] },
    "rooftop-bar": { eye: [4, 8, 13.5], look: [-2, 4.6, -3] },
  },
};

/** The camera `night` gives `room`, or undefined to keep the room's own. */
export function nightView(night: NightId, room: RoomId): NightShot | undefined {
  return NIGHT_VIEWS[night]?.[room];
}

/** Default height of the floating decor band in a standalone room, meters. */
export const DEFAULT_DECOR_AIR = 4.2;

/** Minimum air height kept readable in unusually low walk-in shells, meters. */
const MIN_DECOR_AIR = 1.8;

/** Clearance kept beneath a walk-in storefront ceiling, meters. */
const CEILING_PAD = 0.15;

/** Floor extents (room-local meters, x0 < x1 and z0 < z1) and the air height
 * (meters above the floor) for a room's night decor. */
export type DecorBox = {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  air: number;
};

/**
 * The room-local box night decor fills. Inside a walk-in storefront shell
 * (`shellHeight` given), keep the air height beneath the ceiling so sprites,
 * bunting and beams stay inside the building.
 */
export function decorBox(
  walkable: readonly (readonly [number, number])[],
  shellHeight?: number,
): DecorBox {
  const xs = walkable.map(([x]) => x);
  const zs = walkable.map(([, z]) => z);
  const air =
    shellHeight === undefined
      ? DEFAULT_DECOR_AIR
      : Math.min(
          DEFAULT_DECOR_AIR,
          Math.max(MIN_DECOR_AIR, shellHeight - CEILING_PAD),
        );
  return {
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    z0: Math.min(...zs),
    z1: Math.max(...zs),
    air,
  };
}

/**
 * Whether a weekly night's decor may mount inside an embedded walk-in room.
 * Outdoor star domes span hundreds of meters, so they stay standalone-only.
 */
export function embeddedDecorAllowed(decor: ClubNight["decor"]): boolean {
  return decor !== undefined && decor !== "stars";
}

/**
 * The walk-in venue whose night decor should mount right now, or null.
 * Requires standing inside `mountedVenue` with an active night whose decor
 * is allowed inside a city storefront.
 */
export function activeWalkInDecorVenue(
  mountedVenue: RoomId,
  insideVenue: RoomId | null,
  decor: ClubNight["decor"],
): RoomId | null {
  if (insideVenue !== mountedVenue) return null;
  if (!embeddedDecorAllowed(decor)) return null;
  return mountedVenue;
}

/** Clamped sprite size and center bounds for cloud particles inside a walk-in
 * (meters; room-local x and z, height y above the floor). */
export type CloudBounds = {
  size: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
};

/**
 * Keeps an embedded walk-in's cloud sprites (including twinkle scale and
 * sprite radius) inside `box` so particles cannot appear through storefront
 * walls, the floor, or the ceiling. `yRange` is the wanted height band as
 * fractions (0..1) of the box's air height; `twinkle` is the extra scale a
 * sprite pulses up by (0.3 means up to 1.3x).
 */
export function embeddedCloudBounds(
  box: DecorBox,
  baseSize: number,
  twinkle: number,
  yRange: readonly [number, number],
): CloudBounds {
  const width = Math.max(0, box.x1 - box.x0);
  const depth = Math.max(0, box.z1 - box.z0);
  const scale = 1 + Math.max(0, twinkle);
  const maxSpan = Math.min(width, depth, Math.max(0, box.air));
  const size = Math.min(Math.max(0, baseSize), maxSpan / scale);
  const half = (size * scale) / 2;
  const xMid = (box.x0 + box.x1) / 2;
  const zMid = (box.z0 + box.z1) / 2;
  const x0 = Math.min(xMid, box.x0 + half);
  const x1 = Math.max(xMid, box.x1 - half);
  const z0 = Math.min(zMid, box.z0 + half);
  const z1 = Math.max(zMid, box.z1 - half);
  const yFloor = Math.min(box.air / 2, half);
  const yCeil = Math.max(yFloor, box.air - half);
  const y0 = Math.min(yCeil, Math.max(yFloor, yRange[0] * box.air));
  const y1 = Math.max(y0, Math.min(yCeil, yRange[1] * box.air));
  return { size, x0, x1, y0, y1, z0, z1 };
}

/** Clamps `v` into `[min, max]`. */
export function clampAxis(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
