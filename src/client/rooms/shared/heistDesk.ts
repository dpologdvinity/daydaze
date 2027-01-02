// Shared runtime store for venue backroom heists (#253). Bridges the 3D stealth
// layer (GuardCone.tsx), the safe-cracking modal (SafeModal.tsx), the HUD
// (HeistHud.tsx), and App.tsx callbacks without wrapping the tree in providers.
import { playHeistSound } from "../../../audio/heistSounds.ts";
import {
  ALARM_MIN_STARS,
  HEIST_COOLDOWN_MS,
  type AlertReason,
} from "../../../game/heist/stealth.ts";
import { HEIST_VENUES, type HeistRoomId } from "../../../game/heist/venues.ts";
import { ROOMS, type RoomId, type Spawn } from "../../../game/rooms.ts";
import { createStore } from "./store.ts";

/** Active loot carried inside a venue until the player escapes through the exit. */
export type PendingLoot = {
  room: HeistRoomId;
  coins: number;
  xp: number;
};

/** Active bouncer grapple sequence before ejection to the venue's exit portal. */
export type GrappleState = {
  room: HeistRoomId;
  reason: AlertReason;
  seizedCoins: number;
};

/** HUD prompt shown when standing behind a keycard carrier. */
export type PickpocketPrompt = {
  label: string;
  progress: number;
};

/** Full client heist store state. */
export type HeistDeskState = {
  keycards: Partial<Record<HeistRoomId, boolean>>;
  pendingLoot: PendingLoot | null;
  alarmRooms: Partial<Record<HeistRoomId, boolean>>;
  crackedUntil: Partial<Record<HeistRoomId, number>>;
  openSafe: HeistRoomId | null;
  nearSafe: HeistRoomId | null;
  pickpocket: PickpocketPrompt | null;
  pickpocketHeld: boolean;
  grapple: GrappleState | null;
};

const INITIAL: HeistDeskState = {
  keycards: {},
  pendingLoot: null,
  alarmRooms: {},
  crackedUntil: {},
  openSafe: null,
  nearSafe: null,
  pickpocket: null,
  pickpocketHeld: false,
  grapple: null,
};

/** Shared reactive store read by 3D components and HUD overlays. */
export const heistDesk = createStore<HeistDeskState>(INITIAL);

/** Side-effect hooks registered by App.tsx for payouts, heat, ejection, and notices. */
export const heistCallbacks: {
  onPayout: ((coins: number, xp: number, label: string) => void) | null;
  onAlarm: ((minStars: number) => void) | null;
  onEject: ((target: RoomId, spawn: Spawn) => void) | null;
  onNotice: ((text: string) => void) | null;
} = {
  onPayout: null,
  onAlarm: null,
  onEject: null,
  onNotice: null,
};

/** Clear all heist runtime state (used by tests). */
export function resetHeistDesk(): void {
  heistDesk.set({
    keycards: {},
    pendingLoot: null,
    alarmRooms: {},
    crackedUntil: {},
    openSafe: null,
    nearSafe: null,
    pickpocket: null,
    pickpocketHeld: false,
    grapple: null,
  });
}

/** True while a venue safe is still on its post-crack cooldown. */
export function isSafeOnCooldown(
  room: HeistRoomId,
  nowMs = Date.now(),
): boolean {
  const until = heistDesk.get().crackedUntil[room];
  return until !== undefined && until > nowMs;
}

/** Grant the player the keycard for `room` and clear the pickpocket prompt. */
export function grantKeycard(room: HeistRoomId): void {
  const s = heistDesk.get();
  if (s.keycards[room]) return;
  heistDesk.set({
    keycards: { ...s.keycards, [room]: true },
    pickpocket: null,
    pickpocketHeld: false,
  });
  playHeistSound("keycard-lift");
  heistCallbacks.onNotice?.("Keycard lifted — head for the backroom safe.");
}

/** Update the active pickpocket prompt (or clear with null). */
export function setPickpocketPrompt(pickpocket: PickpocketPrompt | null): void {
  heistDesk.set({ pickpocket });
}

/** Set whether the HUD pickpocket button is held down. */
export function setPickpocketHeld(pickpocketHeld: boolean): void {
  heistDesk.set({ pickpocketHeld });
}

/** Track which venue safe the player currently stands close enough to crack. */
export function setNearSafe(nearSafe: HeistRoomId | null): void {
  if (heistDesk.get().nearSafe !== nearSafe) heistDesk.set({ nearSafe });
}

/**
 * Attempt to open a venue's safe-cracking modal. Requires the venue keycard
 * and rejects safes still on cooldown.
 */
export function openSafeModal(room: HeistRoomId, nowMs = Date.now()): boolean {
  const s = heistDesk.get();
  if (s.grapple) return false;
  if (isSafeOnCooldown(room, nowMs)) {
    heistCallbacks.onNotice?.("Vault is already empty — come back later.");
    return false;
  }
  if (!s.keycards[room]) {
    heistCallbacks.onNotice?.(
      "Keycard required — sneak behind the guard or VIP guest to lift one.",
    );
    return false;
  }
  heistDesk.set({ openSafe: room });
  return true;
}

/** Close the safe-cracking modal without finishing or tripping an alarm. */
export function closeSafeModal(): void {
  if (heistDesk.get().openSafe !== null) heistDesk.set({ openSafe: null });
}

/** Record a cracked safe: queue loot for escape and start the reset cooldown. */
export function completeSafeCrack(
  room: HeistRoomId,
  coins: number,
  xp: number,
  nowMs = Date.now(),
): void {
  const s = heistDesk.get();
  heistDesk.set({
    openSafe: null,
    pendingLoot: { room, coins, xp },
    crackedUntil: { ...s.crackedUntil, [room]: nowMs + HEIST_COOLDOWN_MS },
  });
  playHeistSound("safe-open");
  heistCallbacks.onNotice?.(
    `Vault cracked! Reach the exit with ${coins} coins.`,
  );
}

/**
 * Bank carried heist loot when cleanly leaving `leavingRoom`. Clears the
 * room's keycard and alarm state so the next run starts fresh.
 */
export function bankPendingLoot(leavingRoom: RoomId): boolean {
  const s = heistDesk.get();
  if (
    leavingRoom !== "velvet-room" &&
    leavingRoom !== "arcade-bar" &&
    leavingRoom !== "yacht"
  ) {
    return false;
  }
  const hadKeycard = Boolean(s.keycards[leavingRoom]);
  const hadAlarm = Boolean(s.alarmRooms[leavingRoom]);
  const loot = s.pendingLoot?.room === leavingRoom ? s.pendingLoot : null;
  if (!hadKeycard && !hadAlarm && !loot && s.openSafe !== leavingRoom)
    return false;

  const keycards = { ...s.keycards };
  const alarmRooms = { ...s.alarmRooms };
  delete keycards[leavingRoom];
  delete alarmRooms[leavingRoom];

  heistDesk.set({
    keycards,
    alarmRooms,
    pendingLoot: loot ? null : s.pendingLoot,
    openSafe: s.openSafe === leavingRoom ? null : s.openSafe,
    nearSafe: s.nearSafe === leavingRoom ? null : s.nearSafe,
    pickpocket: null,
    pickpocketHeld: false,
  });

  if (loot) {
    heistCallbacks.onPayout?.(
      loot.coins,
      loot.xp,
      HEIST_VENUES[leavingRoom].label,
    );
    heistCallbacks.onNotice?.(
      `Escaped with ${loot.coins} coins and +${loot.xp} Street XP.`,
    );
    return true;
  }
  return false;
}

/**
 * Trigger spotting/alarm consequences: play cues, seize carried loot, strip the
 * keycard, escalate wanted heat to at least 3 stars, and enter bouncer grapple.
 */
export function triggerHeistGrapple(
  room: HeistRoomId,
  reason: AlertReason,
): boolean {
  const s = heistDesk.get();
  if (s.grapple) return false;
  const seizedCoins = s.pendingLoot?.room === room ? s.pendingLoot.coins : 0;
  const keycards = { ...s.keycards };
  delete keycards[room];
  heistDesk.set({
    keycards,
    alarmRooms: { ...s.alarmRooms, [room]: true },
    pendingLoot: s.pendingLoot?.room === room ? null : s.pendingLoot,
    openSafe: null,
    nearSafe: null,
    pickpocket: null,
    pickpocketHeld: false,
    grapple: { room, reason, seizedCoins },
  });
  playHeistSound(
    reason === "alarm" || reason === "laser" ? "alarm" : "grapple",
  );
  heistCallbacks.onAlarm?.(ALARM_MIN_STARS);
  return true;
}

/** Finish the bouncer grapple and eject the player to the venue's exit portal. */
export function finishHeistGrapple(): void {
  const s = heistDesk.get();
  const grapple = s.grapple;
  if (!grapple) return;
  const venue = HEIST_VENUES[grapple.room];
  const portal =
    ROOMS[grapple.room].portals.find((p) => p.id === venue.exitPortalId) ??
    ROOMS[grapple.room].portals[0];
  const alarmRooms = { ...s.alarmRooms };
  delete alarmRooms[grapple.room];
  heistDesk.set({
    grapple: null,
    alarmRooms,
  });
  heistCallbacks.onEject?.(portal.target, portal.targetSpawn);
  heistCallbacks.onNotice?.(
    grapple.seizedCoins > 0
      ? `Bounced out of ${venue.label}. ${grapple.seizedCoins} coins seized.`
      : `Bounced out of ${venue.label}. Heat rising!`,
  );
}
