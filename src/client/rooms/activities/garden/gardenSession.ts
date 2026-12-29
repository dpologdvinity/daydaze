// Reactive state and action handlers for the Suburbia Community Garden loop.
// The garden and coins live in the app's save: App mirrors them into gardenDesk
// and installs `commit`, which writes a new pair back into the save.

import { useEffect, useState } from "react";
import {
  claimPlot,
  createDefaultGarden,
  fastForwardGarden,
  harvestPlot,
  plantSeed,
  waterPlot,
  type GardenCropId,
  type GardenSave,
} from "../../../../game/venues/outdoors/garden.ts";
import { earn, spend } from "../../../../game/economy/wallet.ts";
import { createStore } from "../../shared/store.ts";
import { doWork } from "../../shared/game3d/workClip.ts";
import { playSoundFile } from "../../../../audio/soundFiles.ts";

/** A garden and the coin balance saved with it. */
type GardenCoins = { garden: GardenSave; coins: number };

/**
 * The garden desk: the saved garden and coins (mirrored in by App), the plot
 * being watered (drives the watering animation; null when none) and `commit`,
 * which App installs to write a new garden and coin change back into the save
 * (null until it does, so actions before then update only this store).
 */
export const gardenDesk = createStore<{
  garden: GardenSave;
  coins: number;
  wateringPlot: number | null;
  commit: ((next: GardenCoins, coinDelta: number) => void) | null;
}>({
  garden: createDefaultGarden(),
  coins: 0,
  wateringPlot: null,
  commit: null,
});

/**
 * Hook providing the latest GardenSave, coin balance, and the garden actions.
 * Each action returns whether it changed anything (`harvest` returns the
 * haul, or null). The hook re-renders once a second so growth timers and
 * progress bars stay current. Note `claim`, `plant`, `water` and `skipTime`
 * build on the garden and coins of the render they were created in, while
 * `harvest` reads the desk fresh.
 */
export function useGardenState() {
  const desk = gardenDesk.use();
  // a tick every second keeps growth timers and progress bars lively
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const { garden, coins, wateringPlot } = desk;
  const commit = (next: GardenCoins, previousCoins: number) => {
    const current = gardenDesk.get();
    gardenDesk.set(next);
    current.commit?.(next, next.coins - previousCoins);
  };

  const claim = (plotIndex: number): boolean => {
    const current = gardenDesk.get();
    const nextGarden = claimPlot(current.garden, plotIndex);
    if (!nextGarden) return false;
    commit({ coins: current.coins, garden: nextGarden }, current.coins);
    return true;
  };

  const plant = (plotIndex: number, crop: GardenCropId): boolean => {
    const current = gardenDesk.get();
    const res = plantSeed(current.garden, plotIndex, crop, Date.now());
    if (!res) return false;
    const nextCoins = spend(current.coins, res.cost);
    if (nextCoins === null) return false; // not enough coins
    commit({ coins: nextCoins, garden: res.garden }, current.coins);
    doWork("farm-plant");
    return true;
  };

  const water = (plotIndex: number): boolean => {
    const current = gardenDesk.get();
    const nextGarden = waterPlot(current.garden, plotIndex, Date.now());
    if (!nextGarden) return false;
    // show the watering animation for 2.2 s (unless another plot is watered meanwhile)
    gardenDesk.set({ wateringPlot: plotIndex });
    doWork("farm-water");
    setTimeout(() => {
      if (gardenDesk.get().wateringPlot === plotIndex) {
        gardenDesk.set({ wateringPlot: null });
      }
    }, 2200);
    commit({ coins: current.coins, garden: nextGarden }, current.coins);
    return true;
  };

  /** Harvests a ripe plot: banks the coins and produce, and returns what came in. */
  const harvest = (
    plotIndex: number,
  ): {
    crop: GardenCropId;
    yieldCount: number;
    coins: number;
    rare: boolean;
  } | null => {
    const current = gardenDesk.get();
    const res = harvestPlot(current.garden, plotIndex, Date.now());
    if (!res) return null;
    commit(
      { coins: earn(current.coins, res.coins), garden: res.garden },
      current.coins,
    );
    doWork("farm-harvest");
    if (res.rare) void playSoundFile("crop-rare", 0.5);
    return {
      crop: res.crop,
      yieldCount: res.yieldCount,
      coins: res.coins,
      rare: res.rare,
    };
  };

  /** Debug/Fast-forward: advances all plot timers. */
  const skipTime = (seconds: number) => {
    const current = gardenDesk.get();
    commit(
      {
        coins: current.coins,
        garden: fastForwardGarden(current.garden, seconds * 1000),
      },
      current.coins,
    );
  };

  return {
    garden,
    coins,
    wateringPlot,
    claim,
    plant,
    water,
    harvest,
    skipTime,
  };
}
