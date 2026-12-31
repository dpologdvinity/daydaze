// Session state connecting Uptown Park's playable field-game markers
// (FieldGamesCourse.tsx draws and drives them; FieldGamesPanel.tsx is the HUD)
// to the pure rules in game/city/park/parkGames.ts. Times are performance.now()
// milliseconds.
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
  /** The player is at the field-games area (set by the course). */
  near: boolean;
  /** The panel is open (the course sets it while the player is in range). */
  visible: boolean;
  /** The run in progress or just finished, or null. */
  run: FieldRun | null;
  /** The stoplight game's current light. */
  light: "go" | "stop";
  /** Best score per game, this session. */
  bests: Partial<Record<FieldGame, number>>;
}>({ near: false, visible: false, run: null, light: "go", bests: {} });

/** Rounds started per game, to vary each round's seed. */
const rounds: Record<FieldGame, number> = {
  dash: 0,
  hunt: 0,
  memory: 0,
  stoplight: 0,
  chase: 0,
};

/** Starts `game` unless away from the field or another run is still going. */
export function startRound(game: FieldGame): void {
  const { near, run } = fieldGames.get();
  if (!near || (run && !run.result)) return;
  fieldGames.set({
    run: startFieldGame(game, performance.now(), rounds[game]++),
    light: "go",
  });
  playClick();
}

/** After the memory game shows its pattern, starts the walk. */
export function startMemoryWalk(): void {
  const { near, run } = fieldGames.get();
  if (!near || !run) return;
  const next = beginMemory(run, performance.now());
  if (next === run) return;
  fieldGames.set({ run: next });
  playClick();
}

/** Dismisses the finished run. */
export function closeRound(): void {
  fieldGames.set({ run: null, light: "go" });
}

/** Walked away: resets everything except the session bests. */
export function leaveField(): void {
  fieldGames.set({ near: false, visible: false, run: null, light: "go" });
}

/** Advances the live run with the player's position (x, y, z) and records bests and sounds; no-op when nothing changed. */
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
