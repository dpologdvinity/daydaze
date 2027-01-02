// Reactive state and action handlers for the Sunny Acres Farm loop. The farm
// and the coins live in the app's save: App mirrors them into farmDesk and
// installs `commit`, which writes a new pair back into the save (the panel
// never touches storage itself, so nothing here can fight the app's own saves).

import { useEffect, useState } from "react";
import {
  createDefaultFarm,
  CROP_IDS,
  CROPS,
  eatProduce,
  fastForwardFarm,
  feedAnimal,
  harvestPlot,
  plantSeed,
  sellProduce,
  waterPlot,
  type CropId,
  type FarmSave,
} from "../../../../game/venues/outdoors/farm.ts";
import { earn, spend } from "../../../../game/economy/wallet.ts";
import { consumeFood } from "../../../food/store.ts";
import { createStore } from "../../shared/store.ts";
import { doWork } from "../../shared/game3d/workClip.ts";
import { playSoundFile } from "../../../../audio/soundFiles.ts";

/** A farm and the coin balance saved with it. */
type FarmCoins = { farm: FarmSave; coins: number };

/**
 * The saved farm and coins (mirrored in by App), and `commit`, which App
 * installs to write a new farm and coin change back into the save (null until
 * it does, so actions before then update only this store).
 */
export const farmDesk = createStore<{
  farm: FarmSave;
  coins: number;
  commit: ((next: FarmCoins, coinDelta: number) => void) | null;
}>({
  farm: createDefaultFarm(),
  coins: 0,
  commit: null,
});

/**
 * Hook providing the latest FarmSave, coin balance, and the farm actions
 * (re-rendering once a second so growth timers stay current). `plant`,
 * `water`, `harvest` and `feed` return whether they worked; `sell` returns
 * the coins earned or null. `harvest` reads the desk fresh; the others use
 * the farm and coins of the render they were created in.
 */
export function useFarmState() {
  const desk = farmDesk.use();
  // a tick every second keeps growth timers lively
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const { farm, coins } = desk;
  const commit = (next: FarmCoins, previousCoins: number) => {
    // show it at once; the app's save follows
    const current = farmDesk.get();
    farmDesk.set(next);
    current.commit?.(next, next.coins - previousCoins);
  };

  const plant = (plotIndex: number, crop: CropId): boolean => {
    const current = farmDesk.get();
    const res = plantSeed(current.farm, plotIndex, crop, Date.now());
    if (!res) return false;
    const nextCoins = spend(current.coins, res.cost);
    if (nextCoins === null) return false; // not enough coins
    commit({ coins: nextCoins, farm: res.farm }, current.coins);
    doWork("farm-plant");
    return true;
  };

  const water = (plotIndex: number): boolean => {
    const current = farmDesk.get();
    const nextFarm = waterPlot(current.farm, plotIndex, Date.now());
    if (!nextFarm) return false;
    commit({ coins: current.coins, farm: nextFarm }, current.coins);
    doWork("farm-water");
    return true;
  };

  const harvest = (
    plotIndex: number,
  ): { crop: CropId; yieldCount: number; rare: boolean } | null => {
    const current = farmDesk.get();
    const res = harvestPlot(current.farm, plotIndex, Date.now());
    if (!res) return null;
    commit({ coins: current.coins, farm: res.farm }, current.coins);
    doWork("farm-harvest");
    if (res.rare) void playSoundFile("crop-rare", 0.5);
    return { crop: res.crop, yieldCount: res.yieldCount, rare: res.rare };
  };

  /** Sells `count` of a harvested crop at the farm stand; the coins earned, or null. */
  const sell = (crop: CropId, count: number): number | null => {
    const current = farmDesk.get();
    const res = sellProduce(current.farm, crop, count, "stand", Date.now());
    if (!res) return null;
    commit(
      { coins: earn(current.coins, res.coinsEarned), farm: res.farm },
      current.coins,
    );
    return res.coinsEarned;
  };

  /** Eats one bunch of a harvested crop from groceries and relieves hunger. */
  const eat = (crop: CropId): boolean => {
    const current = farmDesk.get();
    const nextFarm = eatProduce(current.farm, crop);
    if (!nextFarm) return false;
    commit({ coins: current.coins, farm: nextFarm }, current.coins);
    consumeFood("food");
    return true;
  };

  /** Feeds a pasture animal; true when it earned a heart. */
  const feed = (animalId: string): boolean => {
    const current = farmDesk.get();
    const res = feedAnimal(current.farm, animalId, Date.now());
    commit({ coins: current.coins, farm: res.farm }, current.coins);
    return res.heart;
  };

  /** Debug only: fast-forward every plot. */
  const skipTime = (seconds: number) => {
    const current = farmDesk.get();
    commit(
      {
        coins: current.coins,
        farm: fastForwardFarm(current.farm, seconds * 1000),
      },
      current.coins,
    );
  };

  /** Debug only: fast-forward every plot past the longest growth timer. */
  const ripen = () => {
    const maxMs = Math.max(...CROP_IDS.map((id) => CROPS[id].growthDurationMs));
    const current = farmDesk.get();
    commit(
      {
        coins: current.coins,
        farm: fastForwardFarm(current.farm, maxMs),
      },
      current.coins,
    );
  };

  return {
    farm,
    coins,
    plant,
    water,
    harvest,
    sell,
    eat,
    feed,
    skipTime,
    ripen,
  };
}
