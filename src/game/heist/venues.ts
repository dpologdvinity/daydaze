// Venue backroom heist layouts (#253): Velvet Room VIP safe, Player 2 cash
// cage safe, and Starlight Yacht cabin vault. Every coordinate is in room-local
// meters (verified against ROOMS[id] in venues.test.ts).
import type { Vec2 } from "../core/walk.ts";
import type {
  CameraSpec,
  DistractedTarget,
  GuardSpec,
  LaserSpec,
} from "./stealth.ts";

/** Venues that support backroom infiltration and safe-cracking heists. */
export const HEIST_ROOM_IDS = ["velvet-room", "arcade-bar", "yacht"] as const;

/** One of `HEIST_ROOM_IDS`. */
export type HeistRoomId = (typeof HEIST_ROOM_IDS)[number];

/** Type guard for rooms that have a heist vault. */
export function isHeistRoom(id: string): id is HeistRoomId {
  return HEIST_ROOM_IDS.some((r) => r === id);
}

/** Complete stealth layout and payout spec for one venue backroom. */
export type HeistVenue = {
  id: HeistRoomId;
  /** Short venue title for HUD / alerts. */
  label: string;
  /** Display name of the vault safe. */
  safeLabel: string;
  /** Safe prop center in room-local [x, z] meters. */
  safePosition: Vec2;
  /** Safe front facing angle (radians, 0 = +z). */
  safeYaw: number;
  /** How close (m) the player stands to open the safe. */
  safeInteractRadius: number;
  /** Base coins earned when cracking the vault and escaping cleanly. */
  payoutCoins: number;
  /** Street ladder XP earned on clean escape. */
  payoutXp: number;
  /** Tumbler rotation period (ms) for this vault's difficulty. */
  tumblerPeriodMs: number;
  /** Bouncers/guards with dynamic vision cones. */
  guards: readonly GuardSpec[];
  /** Wall-mounted sweeping security cameras. */
  cameras: readonly CameraSpec[];
  /** Cycling infrared laser beams across the vault approach. */
  lasers: readonly LaserSpec[];
  /** Existing distracted NPCs carrying a liftable keycard. */
  distractedTargets: readonly DistractedTarget[];
  /** Portal id in `ROOMS[id].portals` used when a bouncer ejects the player. */
  exitPortalId: string;
};

/** Backroom heist layouts keyed by `HeistRoomId`. */
export const HEIST_VENUES: Readonly<Record<HeistRoomId, HeistVenue>> = {
  "velvet-room": {
    id: "velvet-room",
    label: "The Velvet Room",
    safeLabel: "VIP Lounge Safe",
    safePosition: [4.8, -3.2],
    safeYaw: -Math.PI / 2,
    safeInteractRadius: 1.6,
    payoutCoins: 350,
    payoutXp: 35,
    tumblerPeriodMs: 1200,
    guards: [
      {
        id: "velvet-bouncer",
        label: "VIP Bouncer",
        waypoints: [[3.1, -2.5]],
        speed: 0,
        baseYaw: Math.PI / 2,
        sweepArc: Math.PI * 0.65,
        sweepPeriodS: 7,
        fovRad: Math.PI / 3,
        range: 3.1,
        carriesKeycard: true,
      },
    ],
    cameras: [
      {
        id: "velvet-cam",
        position: [4.9, -3.8],
        centerYaw: -0.65,
        sweepArc: 0.9,
        periodS: 7.5,
        fovRad: Math.PI / 3,
        range: 2.9,
      },
    ],
    lasers: [
      {
        id: "velvet-laser",
        from: [3.9, -3.8],
        to: [5.2, -2.1],
        onMs: 2400,
        offMs: 2200,
      },
    ],
    distractedTargets: [
      {
        id: "velvet-dancer",
        label: "VIP Dancer",
        // Matches the existing dancing CrowdFigure in src/game/avatar/look.ts (NPC_LOOKS[2]).
        position: [-2.7, 1.3],
        yaw: 0.6,
      },
    ],
    exitPortalId: "to-city",
  },
  "arcade-bar": {
    id: "arcade-bar",
    label: "Player 2",
    safeLabel: "Cash Cage Safe",
    safePosition: [4.9, 4.9],
    safeYaw: -Math.PI * 0.75,
    safeInteractRadius: 1.6,
    payoutCoins: 300,
    payoutXp: 30,
    tumblerPeriodMs: 1100,
    guards: [
      {
        id: "arcade-guard",
        label: "Cage Guard",
        waypoints: [[3.2, 2.7]],
        speed: 0,
        baseYaw: Math.PI / 2,
        sweepArc: Math.PI * 0.6,
        sweepPeriodS: 6.5,
        fovRad: Math.PI / 3,
        range: 2.8,
        carriesKeycard: true,
      },
    ],
    cameras: [
      {
        id: "arcade-cam",
        position: [5.4, 5.4],
        centerYaw: -2.35,
        sweepArc: 0.85,
        periodS: 6.5,
        fovRad: Math.PI / 3,
        range: 2.9,
      },
    ],
    lasers: [
      {
        id: "arcade-laser",
        from: [3.4, 5.5],
        to: [5.5, 4.0],
        onMs: 2200,
        offMs: 2200,
      },
    ],
    distractedTargets: [
      {
        id: "arcade-gamer",
        label: "Arcade Regular",
        // Matches the trivia-cabinet player in ArcadeBar's Npcs.tsx (CABINET_XS[6], -4.1).
        position: [3.5, -4.1],
        yaw: Math.PI,
      },
    ],
    exitPortalId: "arcade-bar-to-city",
  },
  yacht: {
    id: "yacht",
    label: "Starlight Yacht",
    safeLabel: "Captain's Cabin Vault",
    safePosition: [3.4, -7.2],
    safeYaw: 0,
    safeInteractRadius: 1.7,
    payoutCoins: 450,
    payoutXp: 45,
    tumblerPeriodMs: 1000,
    guards: [
      {
        id: "yacht-guard",
        label: "Deck Security",
        waypoints: [[2.4, -4.9]],
        speed: 0,
        baseYaw: 0.5,
        sweepArc: Math.PI * 0.65,
        sweepPeriodS: 6,
        fovRad: Math.PI / 3,
        range: 3.3,
        carriesKeycard: true,
      },
    ],
    cameras: [
      {
        id: "yacht-cam",
        position: [3.4, -7.8],
        centerYaw: 0,
        sweepArc: 1.1,
        periodS: 6,
        fovRad: Math.PI / 3,
        range: 3.2,
      },
    ],
    lasers: [
      {
        id: "yacht-laser",
        from: [1.9, -6.1],
        to: [4.9, -6.1],
        onMs: 2400,
        offMs: 2100,
      },
    ],
    distractedTargets: [
      {
        id: "yacht-dancer",
        label: "VIP Guest",
        // Matches dancer 0 in Yacht.tsx ([-3.0, -2.3], rot 0).
        position: [-3.0, -2.3],
        yaw: 0,
      },
    ],
    exitPortalId: "yacht-to-marina",
  },
};
