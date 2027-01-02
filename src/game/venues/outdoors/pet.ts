// Your pet: adopted at the Zoo's adoption corner, it follows you through the
// city and the rooms and sleeps at your apartment. This file is the pure
// side: the saved record and its validation, how happy it is, and the
// follower's rules (how far to stay, when to walk, run, sit or wait). The
// client's PetFollower draws it with the Creature component.

import {
  bondWithPet,
  cleanPetTraining,
  EMPTY_TRAINING,
  type PetTraining,
} from "../../hobbies/petTraining.ts";
import {
  cleanPetAccessory,
  type PetAccessory,
} from "../../hobbies/petAccessories.ts";
import type { Vec2 } from "../../core/walk.ts";
import { isOneOf, isRecord } from "../../core/typed.ts";

/** The animals offered at the adoption corner (creature models, creatures.ts). */
export const PET_KINDS = [
  "husky",
  "shibainu",
  "labrador",
  "cat",
  "rabbit",
] as const;
/** One of `PET_KINDS`. */
export type PetKind = (typeof PET_KINDS)[number];

/** Display names for the adoption menu. */
export const PET_LABEL: Record<PetKind, string> = {
  husky: "Husky",
  shibainu: "Shiba Inu",
  labrador: "Labrador",
  cat: "Cat",
  rabbit: "Rabbit",
};

/** What a pet saves: which animal, what you call it and when it last ate. */
export type PetSave = {
  kind: PetKind;
  name: string;
  /** Date.now() when adopted and when last fed. */
  adoptedAt: number;
  fedAt: number;
  training: PetTraining;
  /** Earned portrait accessory, or null when explicitly unequipped. */
  accessory?: PetAccessory | null;
};

/** Type guard for a known pet kind. */
const isKind = (v: unknown): v is PetKind => isOneOf(PET_KINDS, v);

/** The same ASCII-only rule as display names (save.ts), 2-16 characters. */
export const isValidPetName = (name: unknown): name is string =>
  typeof name === "string" &&
  /^[A-Za-z0-9 _-]{2,16}$/.test(name) &&
  name.trim() === name;

/** A usable timestamp: a finite, non-negative number (epoch ms). */
const isTime = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

/** A pet from stored or network JSON, or null (no pet) when it isn't one.
 * A missing or bad `fedAt` falls back to `adoptedAt`; training is cleaned. */
export function validatePet(value: unknown): PetSave | null {
  if (!isRecord(value)) return null;
  const { kind, name, adoptedAt, fedAt, training } = value;
  if (!isKind(kind) || !isValidPetName(name) || !isTime(adoptedAt)) return null;
  const cleanTraining = cleanPetTraining(training);
  const accessory = cleanPetAccessory(value.accessory, cleanTraining);
  return {
    kind,
    name,
    adoptedAt,
    fedAt: isTime(fedAt) ? fedAt : adoptedAt,
    training: cleanTraining,
    ...(accessory !== undefined ? { accessory } : {}),
  };
}

/** A new pet (fed, untrained) named `name` (trimmed) at `now`, or null when the
 * name isn't allowed. */
export function adopt(
  kind: PetKind,
  name: string,
  now: number,
): PetSave | null {
  const trimmed = name.trim();
  return isValidPetName(trimmed)
    ? {
        kind,
        name: trimmed,
        adoptedAt: now,
        fedAt: now,
        training: EMPTY_TRAINING,
      }
    : null;
}

/** Milliseconds of hunger that cost one happiness point. */
const MS_PER_POINT = 6 * 60_000;
/** Hunger: a full pet is 100 and loses a point every 6 minutes, to a floor of
 * 10. A feeding time ahead of now (another device's clock) counts as just fed. */
export const happiness = (pet: PetSave, now: number): number =>
  Math.min(
    100,
    Math.max(10, Math.round(100 - (now - pet.fedAt) / MS_PER_POINT)),
  );

/** Happiness bands: above 66 happy, above 33 fine, else hungry. */
export type PetMood = "happy" | "fine" | "hungry";
export const moodOf = (pet: PetSave, now: number): PetMood => {
  const h = happiness(pet, now);
  return h > 66 ? "happy" : h > 33 ? "fine" : "hungry";
};

/** A treat only helps when it is hungry enough to want one; one fed "in the
 * future" can always be fed, which brings its clock back to now. */
/** Milliseconds since the last meal before a treat is accepted. */
export const FEED_AFTER = 60_000;
export const canFeed = (pet: PetSave, now: number): boolean =>
  now < pet.fedAt || now - pet.fedAt >= FEED_AFTER;
/** Feeds the pet if it wants a treat (bonding with it), else returns it as is. */
export const feed = (pet: PetSave, now: number): PetSave =>
  canFeed(pet, now)
    ? { ...pet, fedAt: now, training: bondWithPet(pet.training) }
    : pet;

// --- following ---------------------------------------------------------

/** The animation clips the follower uses (creatures.ts Clip). */
export type PetClip = "idle" | "walk" | "run" | "sit" | "sleep";

/** Where the pet is, and what it is doing. */
export type Follower = { x: number; z: number; yaw: number; clip: PetClip };

/** How far (meters) the pet likes to stay, when it walks, runs, gives up. */
export const STAY = 1.6;
export const WALK_FROM = 2.6;
export const RUN_FROM = 6;
export const TELEPORT_FROM = 16;
/** Never closer than this to you: it steps aside rather than through you. */
export const PERSONAL_SPACE = 0.9;
/** Walking and running speeds in meters per second, and how fast it turns
 * (radians per second). */
const WALK_SPEED = 1.5;
const RUN_SPEED = 4.2;
const TURN = 7;

/** `cur` turned toward `goal` by at most `step` radians, the short way. */
const angleTo = (cur: number, goal: number, step: number) => {
  const d = Math.atan2(Math.sin(goal - cur), Math.cos(goal - cur));
  return Math.abs(d) <= step ? goal : cur + Math.sign(d) * step;
};

/**
 * Moves `pet` toward its place beside `you` for `dt` seconds. The place is
 * STAY meters to your left-behind (the pet trails on one side so it never
 * stands in your way). `seated` makes it sit once it has come close.
 * `blocked` says whether a spot is a wall, and the pet then stays put.
 * Returns the pet's next state, written into `out` (which may be `pet`
 * itself; a new record when left out), so a frame loop allocates nothing.
 */
export function followStep(
  pet: Follower,
  you: { x: number; z: number; yaw: number },
  dt: number,
  seated: boolean,
  blocked: (at: Vec2) => boolean,
  out: Follower = { x: 0, z: 0, yaw: 0, clip: "idle" },
): Follower {
  const dx = you.x - pet.x;
  const dz = you.z - pet.z;
  const dist = Math.hypot(dx, dz);
  if (dist > TELEPORT_FROM) {
    return placeBeside(you, out);
  }
  // the spot beside you: STAY behind and to the left of where you face (at
  // yaw 0 you face +z, and your left is +x)
  const gx = you.x + Math.sin(you.yaw + 2.5) * STAY - pet.x;
  const gz = you.z + Math.cos(you.yaw + 2.5) * STAY - pet.z;
  const toGoal = Math.hypot(gx, gz);
  const lookAtYou = Math.atan2(dx, dz);
  // close to you and it is not walking: sit when you do, otherwise stand
  if (dist < WALK_FROM && toGoal < 0.5) {
    return set(
      out,
      pet.x,
      pet.z,
      angleTo(pet.yaw, lookAtYou, TURN * dt),
      seated ? "sit" : "idle",
    );
  }
  const run = dist > RUN_FROM;
  const step = Math.min(toGoal, (run ? RUN_SPEED : WALK_SPEED) * dt);
  let nx = pet.x + (gx / Math.max(toGoal, 1e-6)) * step;
  let nz = pet.z + (gz / Math.max(toGoal, 1e-6)) * step;
  // never through you: if the step lands inside your personal space, stop
  if (Math.hypot(you.x - nx, you.z - nz) < PERSONAL_SPACE) {
    nx = pet.x;
    nz = pet.z;
  }
  probe[0] = nx;
  probe[1] = nz;
  if (blocked(probe)) {
    nx = pet.x;
    nz = pet.z;
  }
  const moved = Math.hypot(nx - pet.x, nz - pet.z) > 1e-6;
  return set(
    out,
    nx,
    nz,
    angleTo(pet.yaw, moved ? Math.atan2(gx, gz) : lookAtYou, TURN * dt),
    moved ? (run ? "run" : "walk") : seated ? "sit" : "idle",
  );
}

/** The spot followStep asks `blocked` about (reused, never kept). */
const probe: [number, number] = [0, 0];

/** Writes a pose into `out` and returns it (keeps the frame loop allocation-free). */
const set = (
  out: Follower,
  x: number,
  z: number,
  yaw: number,
  clip: PetClip,
): Follower => {
  out.x = x;
  out.z = z;
  out.yaw = yaw;
  out.clip = clip;
  return out;
};

/** The pet beside you, just arrived (a new room, or left far behind),
 * written into `out` when given. */
export function placeBeside(
  you: { x: number; z: number; yaw: number },
  out: Follower = { x: 0, z: 0, yaw: 0, clip: "idle" },
): Follower {
  return set(
    out,
    you.x + Math.sin(you.yaw + 2.5) * STAY,
    you.z + Math.cos(you.yaw + 2.5) * STAY,
    you.yaw,
    "idle",
  );
}

/** How near (meters) you can come to the sleeping pet before it wakes and
 * sits up. */
export const WAKE_RANGE = 2.5;
/** The pet at its apartment bed `rest`: asleep, or sitting up facing you once
 * you are within WAKE_RANGE. Writes into `out` when given. */
export const sleeping = (
  pet: Follower,
  you: { x: number; z: number },
  rest: Vec2,
  out: Follower = { x: 0, z: 0, yaw: 0, clip: "idle" },
): Follower =>
  Math.hypot(you.x - rest[0], you.z - rest[1]) > WAKE_RANGE
    ? set(out, rest[0], rest[1], pet.yaw, "sleep")
    : set(
        out,
        rest[0],
        rest[1],
        Math.atan2(you.x - rest[0], you.z - rest[1]),
        "sit",
      );
