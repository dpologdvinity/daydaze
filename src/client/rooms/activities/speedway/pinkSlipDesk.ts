// Bridge between the Speedway panels, scene, and the App-owned garage.
import { createStore } from "../../shared/store.ts";

export type PinkSlipEntry = { stake: string; prize: string };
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
