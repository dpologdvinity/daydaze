// The water-gun battle's session: the pure battle (waterGuns.ts) on a clock,
// plus where the player is aiming on the pool and the tank's squirts, so the
// scene (WaterGuns.tsx) can draw the stream and the soaked floatie.

import { lobIn, type Flight, type Vec3 } from "../../../../game/motion/ball.ts";
import { POOL } from "../../../../game/venues/water/waterPark.ts";
import {
  BATTLE_SECONDS,
  battleOver,
  newBattle,
  squirt,
  type Battle,
  type Target,
} from "../../../../game/minigames/waterGuns.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

export type Phase = "off" | "playing" | "over";

/** The aim keeps a little inside the coping. */
const EDGE = 0.4;

const CENTER: [number, number] = [
  (POOL.x0 + POOL.x1) / 2,
  (POOL.z0 + POOL.z1) / 2,
];
/** Feet on the deck and muzzle offset in front of the avatar, in meters. */
export const STAND: Vec3 = [CENTER[0], 0, POOL.z1 + 0.9];
export const MUZZLE_UP = 1.32;
export const MUZZLE_OUT = 0.62;
export const JET = 0.45;

type Shot = {
  at: [number, number];
  when: number;
  soaked: Target | null;
  flight: Flight;
};

const OFF: {
  phase: Phase;
  battle: Battle;
  /** performance.now() the battle began. */
  since: number;
  /** Where the squirt will land: [x, z] on the pool. */
  aim: [number, number];
  /** In firing order, bounded by the tank size. */
  shots: readonly Shot[];
} = {
  phase: "off",
  battle: newBattle(1),
  since: 0,
  aim: CENTER,
  shots: [],
};

export const waterGuns = createStore(OFF);

/** Seconds into the battle at `now`. */
export const battleTime = (now: number) => (now - waterGuns.get().since) / 1000;

export function start(now: number) {
  waterGuns.set({
    ...OFF,
    phase: "playing",
    battle: newBattle(Math.floor(Math.random() * 1e9)),
    since: now,
  });
}

export const leave = () => waterGuns.set(OFF);

/** Aims at a point on the pool, kept inside it. */
export function aimAt(x: number, z: number) {
  const s = waterGuns.get();
  if (s.phase !== "playing") return;
  waterGuns.set({
    aim: [
      Math.min(POOL.x1 - EDGE, Math.max(POOL.x0 + EDGE, x)),
      Math.min(POOL.z1 - EDGE, Math.max(POOL.z0 + EDGE, z)),
    ],
  });
}

/** Moves the aim by (dx, dz) meters: the arrow keys and buttons. */
export function nudge(dx: number, dz: number) {
  const [x, z] = waterGuns.get().aim;
  aimAt(x + dx, z + dz);
}

/** Squirts at the aim. */
export function fire(now: number) {
  const s = waterGuns.get();
  if (s.phase !== "playing") return;
  const at: [number, number] = [s.aim[0], s.aim[1]];
  const { battle, soaked } = squirt(s.battle, at[0], at[1], battleTime(now));
  const yaw = Math.atan2(at[0] - STAND[0], at[1] - STAND[2]);
  const flight = lobIn(
    [
      STAND[0] + Math.sin(yaw) * MUZZLE_OUT,
      MUZZLE_UP,
      STAND[2] + Math.cos(yaw) * MUZZLE_OUT,
    ],
    [at[0], POOL.water + 0.1, at[1]],
    JET,
  );
  waterGuns.set({
    battle,
    shots: [...s.shots, { at, when: now, soaked, flight }],
  });
  tick(now);
}

/** Ends the battle when the tank's dry or the time's up. */
export function tick(now: number) {
  const s = waterGuns.get();
  if (s.phase !== "playing" || !battleOver(s.battle, battleTime(now))) return;
  waterGuns.set({ phase: "over", since: now });
  award("water-guns", s.battle.score);
}

/** Seconds left in the battle. */
export const secondsLeft = (now: number) =>
  Math.max(0, Math.ceil(BATTLE_SECONDS - battleTime(now)));
