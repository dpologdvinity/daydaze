// Timed courier contracts: wallet escrow, cargo integrity, delivery and wanted
// level. Cargo is stolen merchandise, suitable for both age tiers.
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

export const COURIER_DEPOSIT = 50;
export const COURIER_REWARD = 250;
export const COURIER_DURATION = 150_000;
export const PICKUP_REACH = 12;
export const DROP_REACH = 8;

type Contact = { label: string; at: Vec2 };
export const COURIER_PICKUPS: readonly Contact[] = [
  { label: "Downtown street contact", at: [-55, 4] },
  ...COURIER_PHONES.map(({ label, road }) => ({ label, at: road })),
];
export const COURIER_DROPS: readonly Contact[] = [
  { label: "Uptown", at: [ASIA_X + 50, GALLERY_Z + 3] },
  { label: "Little Manila", at: [MANILA_X - 60, 3] },
  { label: "Beachside", at: [140, SHORE_Z - 3] },
  { label: "Nightlife Row", at: [174, 3] },
];

export type CourierRun = {
  drop: number;
  endsAt: number;
  health: number;
  /** Server-issued contract id used to settle Street XP for signed-in accounts. */
  claimId?: string;
};
type Failure = "expired" | "seized" | "abandoned";
export type CourierResult = Failure | "delivered";
export type CourierSave = {
  run: CourierRun | null;
  result: CourierResult | null;
  /** Street cred from courier contracts, kept with the local wallet. */
  reputation: number;
};
type CourierWallet = {
  coins: number;
  courier: CourierSave;
  wardrobe: string[];
  progression: Progression;
};
export const NO_COURIER: CourierSave = {
  run: null,
  result: null,
  reputation: 0,
};

export function isCourierResult(value: unknown): value is CourierResult {
  return (
    value === "delivered" ||
    value === "expired" ||
    value === "seized" ||
    value === "abandoned"
  );
}

export function isCourierClaimId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(value);
}

/** Street XP and reputation earned for a delivery with the given cargo integrity. */
export function courierXpForHealth(health: number): number {
  return Number.isInteger(health) && health >= 0 && health <= 100
    ? Math.floor(health / 2)
    : 0;
}

/** Chooses a drop index at least 150m from the given pickup point. */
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

export function nearCourierPickup(at: Vec2): Contact | undefined {
  return COURIER_PICKUPS.find(
    (p) => Math.hypot(at[0] - p.at[0], at[1] - p.at[1]) <= PICKUP_REACH,
  );
}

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

/** Attaches a server-issued contract claim id to the matching active run. */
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

/** Damage percentage from the change in velocity in one vehicle impact. */
export function cargoDamage(deltaV: number): number {
  return deltaV > 15 ? Math.min(25, 15 + Math.floor((deltaV - 15) / 5) * 5) : 0;
}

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

export function failCourier<T extends CourierWallet>(s: T, result: Failure): T {
  return s.courier.run
    ? { ...s, courier: { ...s.courier, run: null, result } }
    : s;
}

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

export function courierHeatFloor(wanted: WantedState): WantedState {
  return wanted.heat < STAR_HEAT[2]
    ? addHeat(wanted, STAR_HEAT[2] - wanted.heat)
    : wanted;
}

export function courierDeliveryHeat(wanted: WantedState): WantedState {
  const stars = starsOf(wanted);
  return stars <= 1
    ? NOT_WANTED
    : addHeat(wanted, STAR_HEAT[stars - 1] - wanted.heat);
}

/** Every tier uses detailed textures up close. Ultra adds the original
 * texture resolution around the camera and extends the draw distance. */
export function courierPhoneDetail(
  distance: number,
  tier: QualityTier,
): "near" | "far" | "ultra" | null {
  if (tier === "ultra" && distance <= 35) return "ultra";
  const near = tier === "low" ? 20 : tier === "high" ? 40 : 75;
  const reach = tier === "low" ? 70 : tier === "high" ? 120 : 180;
  return distance <= near ? "near" : distance <= reach ? "far" : null;
}
