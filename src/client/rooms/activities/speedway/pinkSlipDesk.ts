// Bridge between the Speedway panels, scene and the App-owned garage, part of
// `activities/speedway`. A pink-slip race stakes one of your garage cars
// against a rival's. The garage and its save belong to `App.tsx`, so the
// Speedway never touches storage: App installs `begin` and `finish` here
// (`../pinkSlipController.ts`), and the menu and scene call them.
import { createStore } from "../../shared/store.ts";

/** A wager: the car ids staked (yours) and won (the rival's). */
export type PinkSlipEntry = { stake: string; prize: string };

/**
 * The shared store. `garage`: the ids of the cars you own (App mirrors its
 * save in). `sceneMount`: a token the Speedway scene sets while mounted
 * (null when it is not), so a wager started while the scene is away or
 * remounting is refused. `entry`: the race in progress, if any. `message`:
 * the last outcome or error to show. `retryWin`: true when a win could not be
 * saved and the player must retry before leaving. `begin(stake, prize)`:
 * start a wager; resolves true if the race was launched. `finish(won)`:
 * settle the race in progress. Until App installs them, `begin` refuses and
 * `finish` does nothing.
 */
export const pinkSlipDesk = createStore<{
  garage: readonly string[];
  sceneMount: symbol | null;
  entry: PinkSlipEntry | null;
  message: string;
  retryWin: boolean;
  begin: (stake: string, prize: string) => Promise<boolean>;
  finish: (won: boolean) => void;
}>({
  garage: [],
  sceneMount: null,
  entry: null,
  message: "",
  retryWin: false,
  begin: async () => false,
  finish: () => {},
});
