// Session state connecting Uptown Park's playable markers to the HUD.
import { playChime, playClick, playThump } from "../../../audio/worldSounds.ts";
import {
  beginMemory,
  fieldBest,
  fieldLight,
  startFieldGame,
  stepFieldGame,
  type FieldGame,
  type FieldRun,
} from "../../../game/city/park/parkGames.ts";
import { createStore } from "../../rooms/shared/store.ts";

export const fieldGames = createStore<{
  near: boolean;
  visible: boolean;
  run: FieldRun | null;
  light: "go" | "stop";
  bests: Partial<Record<FieldGame, number>>;
}>({ near: false, visible: false, run: null, light: "go", bests: {} });

const rounds: Record<FieldGame, number> = {
  dash: 0,
  hunt: 0,
  memory: 0,
  stoplight: 0,
  chase: 0,
};

export function startRound(game: FieldGame): void {
  const { near, run } = fieldGames.get();
  if (!near || (run && !run.result)) return;
  fieldGames.set({
    run: startFieldGame(game, performance.now(), rounds[game]++),
    light: "go",
  });
  playClick();
}

export function startMemoryWalk(): void {
  const { near, run } = fieldGames.get();
  if (!near || !run) return;
  const next = beginMemory(run, performance.now());
  if (next === run) return;
  fieldGames.set({ run: next });
  playClick();
}

export function closeRound(): void {
  fieldGames.set({ run: null, light: "go" });
}

export function leaveField(): void {
  fieldGames.set({ near: false, visible: false, run: null, light: "go" });
}

export function tickRound(
  now: number,
  x: number,
  y: number,
  z: number,
  onFoot: boolean,
): void {
  const { run, light, bests } = fieldGames.get();
  if (!run || run.result) return;
  const next = stepFieldGame(run, now, x, y, z, onFoot);
  const nextLight = run.game === "stoplight" ? fieldLight(run, now) : light;
  if (run === next && light === nextLight) return;

  const best = fieldBest(next, bests[run.game]);
  fieldGames.set({
    run: next,
    light: nextLight,
    bests:
      best === undefined || best === bests[run.game]
        ? bests
        : { ...bests, [run.game]: best },
  });

  if (next.result === "finished") playChime(0.6);
  else if (next.strikes > run.strikes) playThump(0.4);
  else if (next.count > run.count || light !== nextLight) playClick();
}
