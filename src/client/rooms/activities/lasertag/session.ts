// The laser tag and paintball session, part of `activities/lasertag`: one
// timed round on either field, with the round stepped and shots resolved by
// the pure rules in `src/game/minigames/laserTag.ts` and the score paid at the
// prize desk when it ends. Paintball (`../Paintball.tsx`) reuses it with its
// own field, so there are two module-level games below (`laserTag`,
// `paintball`), each with its own store. The scenes drive `tick` each frame
// and keep `you.at` current; `LaserTagPanel.tsx` reads the store and calls
// `start`, `fire` and `leave`.
import {
  LASER_FIELD,
  newRound,
  roundOver,
  roundScore,
  shoot,
  stepRound,
  type Field,
  type Round,
  type Shot,
} from "../../../../game/minigames/laserTag.ts";
import { PAINT_FIELD } from "../../../../game/minigames/paintball.ts";
import type { PrizeGame } from "../../../../game/economy/prizes.ts";
import type { Vec2 } from "../../../../game/core/walk.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/**
 * Build one tag game's live round, shared by its scene and its panel. `field`
 * is the cover and rival spots, `prize` the prize-desk game the score is
 * awarded under, and `names` / `colors` list each rival (parallel arrays, one
 * entry per `field.rivals`) for the panel buttons and the beams or splats.
 * The returned object holds the `store` (phase `off` | `playing` | `over`, the
 * pure `round`, and your last `shot`) plus the actions.
 */
export function createTagGame(
  field: Field,
  prize: PrizeGame,
  /** Each rival by her color, for the panel and the beams or splats. */
  names: readonly string[],
  colors: readonly string[],
) {
  // the idle state, also the reset value for `leave`
  const off: {
    phase: "off" | "playing" | "over";
    round: Round;
    /** Your last shot: at whom, how it went and when (round seconds). */
    shot: { rival: number; result: Shot; t: number } | null;
  } = {
    phase: "off",
    round: newRound(1, field),
    shot: null,
  };
  const store = createStore(off);
  /**
   * Where you stand, in room meters [x, z]; the scene updates it every frame
   * (it is not part of the store, so moving never re-renders the panel). The
   * default is the arena's spawn point.
   */
  const you: { at: Vec2 } = { at: [0, 6.6] };
  return {
    field,
    names,
    colors,
    store,
    you,
    /** Begin a fresh round with a random seed (rival timings differ per game). */
    start() {
      store.set({
        phase: "playing",
        round: newRound(Math.floor(Math.random() * 1e6), field),
        shot: null,
      });
    },
    /** Drop the round and return to idle (no score is paid). */
    leave() {
      store.set(off);
    },
    /**
     * Runs the round on by `dt` seconds; called once a frame. At the final
     * tick the round is over, the phase becomes `over` and the score is
     * handed to the prize desk once. Does nothing outside `playing`.
     */
    tick(dt: number) {
      const s = store.get();
      if (s.phase !== "playing") return;
      const round = stepRound(s.round, dt, you.at);
      if (roundOver(round)) {
        store.set({ phase: "over", round });
        award(prize, roundScore(round));
      } else if (round !== s.round) store.set({ round });
    },
    /**
     * Fire at rival `i` from where you stand. The outcome (tag, miss,
     * blocked or recharging) is recorded as `shot` with the round time, for the
     * panel's message and the beam. Does nothing outside `playing`.
     */
    fire(i: number) {
      const s = store.get();
      if (s.phase !== "playing") return;
      const { round, shot } = shoot(s.round, i, you.at);
      store.set({ round, shot: { rival: i, result: shot, t: round.t } });
    },
  };
}

/** The object `createTagGame` returns. */
export type TagGame = ReturnType<typeof createTagGame>;

/** Photon Zone's game: four rivals in cyan, pink, lime and gold. */
export const laserTag = createTagGame(
  LASER_FIELD,
  "laser-tag",
  ["Cyan", "Pink", "Lime", "Gold"],
  ["#4fe3ff", "#ff4fb3", "#7dff6b", "#ffd84f"],
);

/** Splat City's game: five rivals on the paintball field. */
export const paintball = createTagGame(
  PAINT_FIELD,
  "paintball",
  ["Red", "Blue", "Orange", "Purple", "Green"],
  ["#e63946", "#2e7dff", "#ff8a3d", "#9b5cff", "#2fbf71"],
);
