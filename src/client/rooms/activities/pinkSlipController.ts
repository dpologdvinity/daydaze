// App-owned persistence for Speedway pink-slip stakes and their settlement.
// App calls `installPinkSlips` once; it fills `pinkSlipDesk` (the bridge the
// Speedway panels and scene use, `./speedway/pinkSlipDesk.ts`) with `begin`
// and `finish`. Rules are in `src/game/speedway/pinkSlips.ts` and are
// loaded lazily on the first wager.
import type { Dispatch, RefObject, SetStateAction } from "react";
import {
  cleanGarageDamage,
  type ParkedCar,
} from "../../../game/city/traffic/drive.ts";
import { cleanGarageProfiles } from "../../../game/venues/dining/garageCollection.ts";
import type { SaveV1 } from "../../../game/save.ts";
import type { PinkSlip } from "../../../game/speedway/pinkSlips.ts";
import { driving } from "../../world/driving.ts";
import { pinkSlipDesk } from "./speedway/pinkSlipDesk.ts";

/**
 * Installs the pink-slip handlers on `pinkSlipDesk`.
 *
 * - `begin(stake, prize)` stakes a garage car against a rival's car: it
 *   removes the stake from the garage and writes the save to storage first
 *   (a failed write cancels the wager), then starts the race. Returns whether
 *   the race started.
 * - `finish(won)` settles it: a win adds both cars (and keeps retrying the
 *   save until it persists); a loss drops the stake for good.
 *
 * `latest` is the newest save, `setSave` the React setter and `writeStorage`
 * returns whether the write succeeded. Returns an uninstall function that
 * resets the handlers to no-ops.
 */
export function installPinkSlips(
  latest: RefObject<SaveV1>,
  setSave: Dispatch<SetStateAction<SaveV1>>,
  writeStorage: (save: SaveV1) => boolean,
): () => void {
  // The race in progress, if any, with the parked car to restore after it.
  let active: {
    race: PinkSlip;
    // the lazily loaded settle function, kept so `finish` needs no await
    settle: typeof import("../../../game/speedway/pinkSlips.ts").settlePinkSlip;
    // the staked car that was out on the street, put back on a win
    parked: ParkedCar | null;
    // sticky once true, so a failed win save is retried and not lost
    won: boolean;
  } | null = null;
  // true while the rules module loads, so a double tap cannot start two races
  let starting = false;
  pinkSlipDesk.set({
    begin: async (stake, prize) => {
      const { sceneMount } = pinkSlipDesk.get();
      if (active || starting || sceneMount === null) return false;
      starting = true;
      let beginPinkSlip: typeof import("../../../game/speedway/pinkSlips.ts").beginPinkSlip;
      let settlePinkSlip: typeof import("../../../game/speedway/pinkSlips.ts").settlePinkSlip;
      try {
        ({ beginPinkSlip, settlePinkSlip } =
          await import("../../../game/speedway/pinkSlips.ts"));
      } finally {
        starting = false;
      }
      // Leaving or remounting Speedway while the rules load cancels the entry.
      if (pinkSlipDesk.get().sceneMount !== sceneMount) return false;
      const race = beginPinkSlip(latest.current.garage, stake, prize);
      if (!race) return false;
      const current = latest.current;
      const next = {
        ...current,
        garage: race.garage,
        car: current.car?.id === stake ? null : current.car,
      };
      // persist the stake before racing, so a crash cannot leave the car both
      // in the garage and on the line
      if (!writeStorage(next)) {
        pinkSlipDesk.set({
          message:
            "Could not save your stake. Check browser storage and try again.",
        });
        return false;
      }
      active = {
        race,
        settle: settlePinkSlip,
        parked: current.car?.id === stake ? current.car : null,
        won: false,
      };
      latest.current = next;
      setSave(next);
      // asks the driving layer to launch the race
      driving.request = "race-pink-slip";
      pinkSlipDesk.set({
        garage: next.garage,
        entry: { stake, prize },
        message: "",
        retryWin: false,
      });
      return true;
    },
    finish: (won) => {
      if (!active) return;
      active.won ||= won;
      const race = active;
      if (race.won) {
        const current = latest.current;
        const next = {
          ...current,
          garage: race.settle(race.race, true, current.garage),
          car: current.car ?? race.parked,
        };
        if (!writeStorage(next)) {
          pinkSlipDesk.set({
            retryWin: true,
            message:
              "Could not save your win. Restore browser storage and retry before leaving.",
          });
          return;
        }
        latest.current = next;
        setSave(next);
        active = null;
        pinkSlipDesk.set({
          garage: next.garage,
          retryWin: false,
          message: "You won both cars!",
        });
      } else {
        const current = latest.current;
        const garage = race.settle(race.race, false, current.garage);
        const next = {
          ...current,
          garage,
          garageProfiles: cleanGarageProfiles(current.garageProfiles, garage),
          garageDamage: cleanGarageDamage(current.garageDamage, garage),
          car: current.car?.id === race.race.stake ? null : current.car,
        };
        latest.current = next;
        // best effort: the stake was already removed from the stored garage
        // when the race began, so a failed write here loses nothing new
        writeStorage(next);
        setSave(next);
        active = null;
        pinkSlipDesk.set({
          garage: next.garage,
          retryWin: false,
          message: "You lost your staked car.",
        });
      }
    },
  });
  return () => {
    // uninstall: back to the inert defaults (a race in flight is not settled)
    pinkSlipDesk.set({ begin: async () => false, finish: () => {} });
  };
}
