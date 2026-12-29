// Timed courier contracts: wallet escrow, cargo integrity, delivery and wanted
// level. Cargo is stolen merchandise, suitable for both age tiers. Pure save
// transforms: each function takes the save slice and returns a new one (or the
// same object when nothing applies); the client drives them from the car and
// the courier phones, and the server settles Street XP via the claim id.
import {
  COURIER_PHONES,
  GALLERY_Z,
  SHORE_Z,
  ASIA_X,
  MANILA_X,
} from "../layout.ts";
import type { Vec2 } from "../../core/walk.ts";
import type { QualityTier } from "../../graphics.ts";
import { isRecord } from "../../core/typed.ts";
import { earn, spend } from "../../economy/wallet.ts";
import { addXp, type Progression } from "../../progression/progression.ts";
import {
  addHeat,
  NOT_WANTED,
  STAR_HEAT,
  starsOf,
  type WantedState,
} from "../../wanted/wanted.ts";
import { COURIER_OUTFIT } from "../../avatar/wardrobe.ts";

/** Coins held in escrow at pickup; returned in full on a delivery. */
export const COURIER_DEPOSIT = 50;
/** Coins paid on delivery, scaled by the cargo's remaining health. */
export const COURIER_REWARD = 250;
/** Time allowed to deliver, in milliseconds (2.5 minutes). */
export const COURIER_DURATION = 150_000;
/** Meters from a pickup point within which a contract can be accepted. */
export const PICKUP_REACH = 12;
/** Meters from a drop point within which a delivery counts. */
export const DROP_REACH = 8;

/** A named street spot (world x, z in meters) for a pickup or a drop. */
type Contact = { label: string; at: Vec2 };
/** Where contracts start: one downtown contact plus the courier phones
 * (`road` is each phone's spot on the road). A server claim names a pickup by
 * index into this list. */
export const COURIER_PICKUPS: readonly Contact[] = [
  { label: "Downtown street contact", at: [-55, 4] },
  ...COURIER_PHONES.map(({ label, road }) => ({ label, at: road })),
];
/** Where cargo is delivered; the save stores an index into this list. */
export const COURIER_DROPS: readonly Contact[] = [
  { label: "Uptown", at: [ASIA_X + 50, GALLERY_Z + 3] },
  { label: "Little Manila", at: [MANILA_X - 60, 3] },
  { label: "Beachside", at: [140, SHORE_Z - 3] },
  { label: "Nightlife Row", at: [174, 3] },
];

/** An active contract. */
export type CourierRun = {
  /** Index into COURIER_DROPS. */
  drop: number;
  /** Deadline as epoch milliseconds. */
  endsAt: number;
  /** Cargo integrity, 0 to 100; payout scales with it. */
  health: number;
  /** Server-issued contract id used to settle Street XP for signed-in accounts. */
  claimId?: string;
};
/** Ways a run can end without payout: ran out of time, arrested ("seized"),
 * or given up. The deposit is forfeit in each. */
type Failure = "expired" | "seized" | "abandoned";
/** How the last run ended. */
export type CourierResult = Failure | "delivered";
/** Persisted courier state: the open run, the last outcome and street cred. */
export type CourierSave = {
  run: CourierRun | null;
  result: CourierResult | null;
  /** Street cred from courier contracts, kept with the local wallet. */
  reputation: number;
};
/** The slice of the player save the courier rules read and write. */
type CourierWallet = {
  coins: number;
  courier: CourierSave;
  wardrobe: string[];
  progression: Progression;
};
/** The save with no run, no result and no reputation. */
export const NO_COURIER: CourierSave = {
  run: null,
  result: null,
  reputation: 0,
};

/** Type guard for a persisted result string. */
export function isCourierResult(value: unknown): value is CourierResult {
  return (
    value === "delivered" ||
    value === "expired" ||
    value === "seized" ||
    value === "abandoned"
  );
}

/** Type guard for a server-issued claim id: 8 to 64 URL-safe characters. */
export function isCourierClaimId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(value);
}

/** Street XP and reputation earned for a delivery with the given cargo
 * integrity: half the health percentage, rounded down (0..50). Anything but
 * an integer 0..100 earns 0. */
export function courierXpForHealth(health: number): number {
  return Number.isInteger(health) && health >= 0 && health <= 100
    ? Math.floor(health / 2)
    : 0;
}

/** Chooses a drop index at least 150m from the given pickup point, using
 * `random` (0 up to but not including 1) to pick among the far ones; null if
 * none is far enough. */
export function pickCourierDrop(pickupAt: Vec2, random: number): number | null {
  const choices = COURIER_DROPS.map((drop, index) => ({ drop, index })).filter(
    ({ drop }) =>
      Math.hypot(drop.at[0] - pickupAt[0], drop.at[1] - pickupAt[1]) >= 150,
  );
  return choices[Math.floor(random * choices.length)]?.index ?? null;
}

/** Whether a pickup and drop index pair forms a valid >= 150m contract route. */
export function validCourierRoute(pickup: number, drop: number): boolean {
  if (
    !Number.isInteger(pickup) ||
    pickup < 0 ||
    pickup >= COURIER_PICKUPS.length ||
    !Number.isInteger(drop) ||
    drop < 0 ||
    drop >= COURIER_DROPS.length
  )
    return false;
  const from = COURIER_PICKUPS[pickup].at;
  const to = COURIER_DROPS[drop].at;
  return Math.hypot(to[0] - from[0], to[1] - from[1]) >= 150;
}

/** The pickup within PICKUP_REACH of `at`, if any. */
export function nearCourierPickup(at: Vec2): Contact | undefined {
  return COURIER_PICKUPS.find(
    (p) => Math.hypot(at[0] - p.at[0], at[1] - p.at[1]) <= PICKUP_REACH,
  );
}

/** Starts a run at `at` ([x, z] meters) at epoch-millisecond time `now`: takes
 * the deposit and picks a far drop. Returns `s` unchanged if a run is open,
 * no pickup is near or the player can't pay. */
export function acceptCourier<T extends CourierWallet>(
  s: T,
  at: Vec2,
  now: number,
  random: number,
): T {
  const pickup = nearCourierPickup(at);
  if (s.courier.run || !pickup) return s;
  const coins = spend(s.coins, COURIER_DEPOSIT);
  if (coins === null) return s;
  const drop = pickCourierDrop(pickup.at, random);
  if (drop === null) return s;
  return {
    ...s,
    coins,
    courier: {
      ...s.courier,
      run: { drop, endsAt: now + COURIER_DURATION, health: 100 },
      result: null,
    },
  };
}

/** Attaches a server-issued contract claim id to the active run whose
 * deadline is `endsAt` (how the run is matched); ignores a malformed id, no
 * run or a different run. */
export function attachCourierClaim<T extends CourierWallet>(
  s: T,
  endsAt: number,
  claimId: string,
): T {
  const run = s.courier.run;
  if (!run || run.endsAt !== endsAt || !isCourierClaimId(claimId)) return s;
  if (run.claimId === claimId) return s;
  return { ...s, courier: { ...s.courier, run: { ...run, claimId } } };
}

/** Cargo health lost (percentage points) from the change in velocity (m/s) in
 * one vehicle impact: nothing up to 15, then 15, 20 and a cap of 25 in 5 m/s steps. */
export function cargoDamage(deltaV: number): number {
  return deltaV > 15 ? Math.min(25, 15 + Math.floor((deltaV - 15) / 5) * 5) : 0;
}

/** Subtracts impact damage from the cargo, never below zero. */
export function damageCourier<T extends CourierWallet>(
  s: T,
  damage: number,
): T {
  const run = s.courier.run;
  if (!run || damage <= 0 || run.health === 0) return s;
  return {
    ...s,
    courier: {
      ...s.courier,
      run: { ...run, health: Math.max(0, run.health - damage) },
    },
  };
}

/** Ends the open run with a failure; the deposit is forfeit. */
export function failCourier<T extends CourierWallet>(s: T, result: Failure): T {
  return s.courier.run
    ? { ...s, courier: { ...s.courier, run: null, result } }
    : s;
}

/** Tries to deliver at `at` while moving at `speed` m/s (either sign): needs
 * the deadline unmet, the car nearly stopped (under 3 m/s) and a spot within
 * DROP_REACH, else returns `s` unchanged. Past the deadline the run fails as
 * "expired". On success: the deposit comes back plus a payout of
 * COURIER_REWARD scaled by health, Street XP, and the courier outfit if any
 * cargo survived. */
export function finishCourier<T extends CourierWallet>(
  s: T,
  at: Vec2,
  speed: number,
  now: number,
): T {
  const run = s.courier.run;
  if (!run) return s;
  if (now >= run.endsAt) return failCourier(s, "expired");
  const drop = COURIER_DROPS[run.drop].at;
  if (
    Math.abs(speed) >= 3 ||
    Math.hypot(at[0] - drop[0], at[1] - drop[1]) > DROP_REACH
  )
    return s;
  const payout = Math.floor((COURIER_REWARD * run.health) / 100);
  const reputation = courierXpForHealth(run.health);
  const xp = addXp(s.progression, "street", reputation);
  return {
    ...s,
    courier: {
      run: null,
      result: "delivered",
      reputation: Math.min(999_999, s.courier.reputation + reputation),
    },
    coins: earn(s.coins, COURIER_DEPOSIT + payout + xp.coins),
    progression: xp.progression,
    wardrobe:
      run.health > 0 && !s.wardrobe.includes(COURIER_OUTFIT)
        ? [...s.wardrobe, COURIER_OUTFIT]
        : s.wardrobe,
  };
}

/** Validates a save loaded from storage; anything malformed is dropped. */
export function cleanCourier(value: unknown): CourierSave {
  if (!isRecord(value)) return NO_COURIER;
  const { run, result } = value;
  const reputation =
    typeof value.reputation === "number" &&
    Number.isSafeInteger(value.reputation) &&
    value.reputation >= 0
      ? Math.min(999_999, value.reputation)
      : 0;
  if (isRecord(run)) {
    const { drop, endsAt, health } = run;
    if (
      typeof drop === "number" &&
      Number.isInteger(drop) &&
      drop >= 0 &&
      drop < COURIER_DROPS.length &&
      typeof endsAt === "number" &&
      Number.isSafeInteger(endsAt) &&
      endsAt > 0 &&
      typeof health === "number" &&
      Number.isInteger(health) &&
      health >= 0 &&
      health <= 100
    ) {
      const claimId = isCourierClaimId(run.claimId) ? run.claimId : undefined;
      return {
        run: { drop, endsAt, health, ...(claimId ? { claimId } : {}) },
        result: null,
        reputation,
      };
    }
  }
  if (isCourierResult(result)) return { run: null, result, reputation };
  return { ...NO_COURIER, reputation };
}

/** Raises heat to at least the 2-star threshold while a run is open
 * (stolen cargo keeps the police interested). */
export function courierHeatFloor(wanted: WantedState): WantedState {
  return wanted.heat < STAR_HEAT[2]
    ? addHeat(wanted, STAR_HEAT[2] - wanted.heat)
    : wanted;
}

/** Heat after a delivery: cleared at 0-1 stars, else dropped one star. */
export function courierDeliveryHeat(wanted: WantedState): WantedState {
  const stars = starsOf(wanted);
  return stars <= 1
    ? NOT_WANTED
    : addHeat(wanted, STAR_HEAT[stars - 1] - wanted.heat);
}

/** Every tier uses detailed textures up close. Ultra adds the original
 * texture resolution around the camera and extends the draw distance.
 * `distance` is meters from the camera to the phone; returns "ultra" (within
 * 35 m on ultra), "near" (20 m low, 40 m high, 75 m ultra), "far" (out to
 * 70, 120 and 180 m), or null beyond that (not drawn). */
export function courierPhoneDetail(
  distance: number,
  tier: QualityTier,
): "near" | "far" | "ultra" | null {
  if (tier === "ultra" && distance <= 35) return "ultra";
  const near = tier === "low" ? 20 : tier === "high" ? 40 : 75;
  const reach = tier === "low" ? 70 : tier === "high" ? 120 : 180;
  return distance <= near ? "near" : distance <= reach ? "far" : null;
}
