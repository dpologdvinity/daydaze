// A free workbench in Clay Day. Players select materials and a recipe, wait
// for assembly, then keep the result. Leaving or canceling spends nothing:
// the materials are used only when the finished craft is kept (`commit`, from
// `craftDesk`). Loaded by the room panels (`ui/panels/RoomPanels.tsx`).
import { useEffect, useRef, useState, type JSX } from "react";
import {
  beginCraft,
  canCraft,
  craftInputs,
  WORKSHOP_CRAFT_IDS,
  CRAFT_RECIPES,
  CRAFT_SECONDS,
  type CraftId,
  type CraftRun,
} from "../../../../game/hobbies/crafting.ts";
import { playSoundFile, preloadSounds } from "../../../../audio/soundFiles.ts";
import { GLAZES } from "../../../../game/minigames/pottery.ts";
import { historyFull } from "../../../../game/progression/hobbyHistory.ts";
import { account, accountHobby } from "../../../net/account.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { CraftRecords } from "../../../ui/panels/CraftRecords.tsx";
import { craftDesk } from "./craftDesk.ts";

/**
 * Pick a recipe (and a fired pot for the ceramic ones), begin the timed
 * assembly (`CRAFT_SECONDS`), then keep the craft. A change of player or
 * account while assembling cancels it. Shows the materials held against what
 * is needed, and blocks new crafts while the local history is full (offline).
 */
export function CraftPanel(): JSX.Element {
  useEffect(
    () => preloadSounds(["craft-paper", "craft-straw", "craft-ceramic"]),
    [],
  );
  const { save, commit } = craftDesk.use();
  const [recipe, setRecipe] = useState<CraftId>("paper-star");
  const [potIndex, setPotIndex] = useState<number | null>(null);
  const [run, setRun] = useState<CraftRun | null>(null);
  const [finished, setFinished] = useState(false);
  const [now, setNow] = useState(Date.now);
  const active = useRef<CraftRun | null>(null);
  const owner = useRef<{ name: string; accountId: string | undefined } | null>(
    null,
  );
  useEffect(() => {
    if (!run || finished) return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [run, finished]);
  if (!save)
    return (
      <Panel
        title="Craft workshop"
        className="game-panel"
        aria-label="Craft workshop"
      >
        <p>Loading your materials…</p>
      </Panel>
    );
  const inputs = craftInputs(recipe);
  const full = historyFull(save.crafts.history, accountHobby(save));
  const start = () => {
    if (full) return;
    const at = Date.now();
    const next = beginCraft(save, recipe, potIndex, at, crypto.randomUUID());
    if (!next) return;
    if (recipe === "paper-star") void playSoundFile("craft-paper", 0.7);
    else if (CRAFT_RECIPES[recipe].pot === null)
      void playSoundFile("craft-straw", 0.6);
    owner.current = { name: save.name, accountId: account.get().me?.id };
    active.current = next;
    setRun(next);
    setNow(at);
    setFinished(false);
  };
  const clear = () => {
    active.current = null;
    setRun(null);
    setFinished(false);
  };
  const elapsed = run
    ? Math.min(CRAFT_SECONDS, Math.max(0, (now - run.startedAt) / 1000))
    : 0;
  const finish = () => {
    const pending = active.current;
    if (
      !commit ||
      !pending ||
      Date.now() - pending.startedAt < CRAFT_SECONDS * 1000
    )
      return;
    if (
      owner.current?.name !== save.name ||
      owner.current.accountId !== account.get().me?.id
    ) {
      clear();
      return;
    }
    active.current = null;
    setFinished(true);
    commit(pending);
  };
  return (
    <Panel
      title="Craft workshop"
      className="game-panel"
      aria-label="Craft workshop"
    >
      {run && !finished ? (
        <>
          <h3>{CRAFT_RECIPES[run.recipe].title}</h3>
          <label>
            Assembly <progress max={CRAFT_SECONDS} value={elapsed} />
          </label>
          <button
            type="button"
            className="game-main"
            disabled={elapsed < CRAFT_SECONDS}
            onClick={finish}
          >
            Keep craft
          </button>
          <button type="button" onClick={clear}>
            Cancel assembly
          </button>
        </>
      ) : (
        <>
          {run && finished && (
            <p role="status">
              {save.crafts.last?.id === run.id
                ? `${CRAFT_RECIPES[run.recipe].title} kept · Quality ${save.crafts.last.score}%`
                : "Your materials changed. Choose the recipe again."}
            </p>
          )}
          <div className="game-row" role="group" aria-label="Craft recipes">
            {WORKSHOP_CRAFT_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={recipe === id}
                onClick={() => {
                  setRecipe(id);
                  setPotIndex(null);
                  clear();
                }}
              >
                {CRAFT_RECIPES[id].title}
              </button>
            ))}
          </div>
          <h3>Materials</h3>
          <ul aria-label="Craft materials">
            {inputs.farm.map(([id, amount]) => (
              <li key={id}>
                {id}: {save.farm.groceries[id]} / {amount}
              </li>
            ))}
            {inputs.garden.map(([id, amount]) => (
              <li key={id}>
                {id}: {save.garden.produce[id]} / {amount}
              </li>
            ))}
            {inputs.pot !== null && (
              <li>Fired pottery · score {inputs.pot}+ required</li>
            )}
            {!inputs.farm.length &&
              !inputs.garden.length &&
              inputs.pot === null && <li>Free workshop paper</li>}
          </ul>
          {inputs.pot !== null && (
            <div
              role="group"
              aria-label="Choose a fired pot"
              className="game-row"
            >
              {save.pots.map((pot, index) => (
                <button
                  key={index}
                  type="button"
                  aria-pressed={potIndex === index}
                  disabled={pot.score < (inputs.pot ?? 0)}
                  onClick={() => setPotIndex(index)}
                >
                  {index + 1}.{" "}
                  {GLAZES.find((glaze) => glaze.color === pot.glaze)?.name}{" "}
                  {pot.target} · {pot.score}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="game-main"
            disabled={!commit || !canCraft(save, recipe, potIndex) || full}
            onClick={start}
          >
            Begin assembly
          </button>
          {full && (
            <p role="status">
              Reconnect to save your completed crafts before starting another.
            </p>
          )}
          <CraftRecords crafts={save.crafts} />
        </>
      )}
    </Panel>
  );
}
