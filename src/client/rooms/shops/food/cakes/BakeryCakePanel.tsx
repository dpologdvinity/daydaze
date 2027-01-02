// Purple Pandesal's commission workshop. Mixing and baking are short timed
// stages; decorating uses five accessible preset fields with a live preview.
// The ordinary cooking receipt commits harvested ingredients and prizes.
import { useEffect, useRef, useState } from "react";
import {
  CAKE_ORDERS,
  advanceCake,
  cakeMatch,
  finishCake,
  startCake,
  timingWindow,
  type CakeRun,
} from "../../../../../game/hobbies/cakeBaking.ts";
import {
  CAKE_OPTIONS,
  CAKE_RECIPE_IDS,
  DEFAULT_CAKE_DESIGN,
  cleanCakeDesign,
  describeCake,
  type CakeDesign,
  type CakeRecipeId,
} from "../../../../../game/hobbies/cakeDesign.ts";
import {
  canCook,
  pantryCount,
  recipeIngredients,
  recipeMealReady,
  RECIPES,
  type CookingRun,
} from "../../../../../game/hobbies/cooking.ts";
import { historyFull } from "../../../../../game/progression/hobbyHistory.ts";
import { sameSaveIdentity, type SaveV1 } from "../../../../../game/save.ts";
import { typedKeys } from "../../../../../game/core/typed.ts";
import { account, accountHobby } from "../../../../net/account.ts";
import { playSoundFile } from "../../../../../audio/soundFiles.ts";
import { Panel } from "../../../../ui/kit/index.ts";
import { CakePreview } from "./CakePreview.tsx";

export function BakeryCakePanel({
  save,
  onCook,
}: {
  save: SaveV1;
  onCook: (run: CookingRun) => void;
}) {
  const [open, setOpen] = useState(false);
  const [recipe, setRecipe] = useState<CakeRecipeId>("cake-berry");
  const [design, setDesign] = useState<CakeDesign>(DEFAULT_CAKE_DESIGN);
  const [run, setRun] = useState<CakeRun | null>(null);
  const [result, setResult] = useState<CookingRun | null>(null);
  const [message, setMessage] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const active = useRef<CakeRun | null>(null);
  const owner = useRef<{ save: SaveV1; accountId: string | undefined } | null>(
    null,
  );
  const full = historyFull(save.cooking.history, accountHobby(save));
  const order = CAKE_ORDERS[recipe];
  const identity = account.get();
  const ready = identity.me?.isGuest !== false || identity.cloudReady;
  const allowed = ready && canCook(save, recipe) && !full;

  useEffect(() => {
    if (!run || run.stage === "decorate" || result) return undefined;
    const poll = () => setElapsed(Math.max(0, Date.now() - run.startedAt));
    poll();
    const timer = window.setInterval(poll, 100);
    return () => window.clearInterval(timer);
  }, [run, result]);

  const clear = () => {
    active.current = null;
    owner.current = null;
    setRun(null);
    setResult(null);
    setMessage("");
    setDesign(DEFAULT_CAKE_DESIGN);
  };
  const belongsToPlayer = () =>
    owner.current !== null &&
    sameSaveIdentity(owner.current.save, save) &&
    owner.current.accountId === account.get().me?.id;
  const start = () => {
    if (!allowed || active.current) return;
    const next = startCake(save, recipe, crypto.randomUUID(), Date.now());
    if (!next) return;
    owner.current = { save, accountId: account.get().me?.id };
    active.current = next;
    setRun(next);
    setResult(null);
    setElapsed(0);
    setMessage("");
    setDesign(DEFAULT_CAKE_DESIGN);
  };
  const advance = (stage: "mix" | "bake") => {
    const current = active.current;
    if (!current || current.stage !== stage) return;
    if (!belongsToPlayer()) {
      clear();
      return;
    }
    const next = advanceCake(current, stage, Date.now());
    active.current = next;
    setRun(next);
    void playSoundFile(stage === "mix" ? "cooking-mix" : "cooking-heat", 0.65);
  };
  const deliver = () => {
    const current = active.current;
    if (!current) return;
    if (!belongsToPlayer()) {
      clear();
      return;
    }
    const complete = finishCake(current, design);
    if (!complete) return;
    if (!allowed || save.cooking.sequence !== complete.sequence) {
      setMessage(
        "Your pantry or cooking record changed. Cancel and start a fresh cake.",
      );
      return;
    }
    active.current = null;
    setResult(complete);
    onCook(complete);
    void playSoundFile("cooking-plate", 0.65);
  };

  if (!open)
    return (
      <button
        className="hud-restore-chip restoration-chip"
        type="button"
        onClick={() => setOpen(true)}
      >
        Cake workshop
      </button>
    );
  const timing =
    run && run.stage !== "decorate" ? timingWindow(run.stage) : null;
  const receipt =
    result && save.cooking.history?.find((entry) => entry.id === result.id);
  return (
    <Panel
      title="Cake workshop"
      className="room-game-panel cake-workshop"
      aria-label="Cake workshop"
      onClose={() => {
        clear();
        setOpen(false);
      }}
      closeLabel="Close cake workshop"
    >
      {!run && (
        <>
          <p>
            Choose a themed bakery commission. Bake using your produce, then
            match the requested cake. Bakery staples are provided.
          </p>
          <div className="game-row" role="group" aria-label="Cake commissions">
            {CAKE_RECIPE_IDS.map((id) => (
              <button
                type="button"
                key={id}
                aria-pressed={recipe === id}
                onClick={() => setRecipe(id)}
              >
                {RECIPES[id].title}
              </button>
            ))}
          </div>
          <strong>{order.title}</strong>
          <ul className="recipe-records" aria-label="Cake ingredients">
            {recipeIngredients(recipe).map(([ingredient, count]) => (
              <li key={ingredient}>
                {ingredient}: {pantryCount(save, ingredient)} / {count}
              </li>
            ))}
          </ul>
          <p>
            {!ready
              ? "Wait for your account save to load."
              : full
                ? "Sync your pending cooking receipts before making another cake."
                : !allowed
                  ? "Harvest the missing produce first."
                  : "Ingredients ready."}
          </p>
          <button type="button" disabled={!allowed} onClick={start}>
            Start commission
          </button>
        </>
      )}
      <p className="cake-order">
        <strong>{order.title}</strong> · Requested design:{" "}
        {describeCake(order.design)}
      </p>
      <CakePreview design={design} />
      {run && timing && !result && (
        <>
          <p role="status" aria-label="Baking timing">
            {elapsed < timing.min
              ? "Wait for the ready window"
              : elapsed <= timing.max
                ? "Ready now!"
                : "Late — continue to the next stage"}
          </p>
          <progress
            aria-label="Stage timer"
            value={Math.min(elapsed, timing.max)}
            max={timing.max}
          />
          <button
            type="button"
            className="game-main"
            onClick={() => advance(run.stage === "mix" ? "mix" : "bake")}
          >
            {run.stage === "mix" ? "Stop mixing" : "Take out cake"}
          </button>
        </>
      )}
      {run?.stage === "decorate" && !result && (
        <>
          <p role="status">
            Decorate your cake · {cakeMatch(recipe, design)}/5 requested details
          </p>
          <div className="cake-options">
            {typedKeys(CAKE_OPTIONS).map((key) => (
              <label key={key}>
                {key}
                <select
                  aria-label={key}
                  value={design[key]}
                  onChange={(event) => {
                    const next = cleanCakeDesign({
                      ...design,
                      [key]: event.target.value,
                    });
                    if (next) setDesign(next);
                  }}
                >
                  {CAKE_OPTIONS[key].map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button type="button" className="game-main" onClick={deliver}>
            Finish cake
          </button>
        </>
      )}
      {result && (
        <>
          <p role="status" aria-label="Cake result">
            Quality {result.score}% · {cakeMatch(recipe, design)}/5 details
            matched.{" "}
            {receipt
              ? recipeMealReady(save.cooking, result.id)
                ? result.score >= 75 && cakeMatch(recipe, design) === 5
                  ? "Commission fulfilled. Recipe recorded."
                  : "Recipe recorded. Try for a closer match and better timing."
                : "Waiting for account confirmation."
              : "Waiting for recipe receipt."}
          </p>
          <button type="button" onClick={clear}>
            Choose another commission
          </button>
        </>
      )}
      {run && !result && (
        <button type="button" onClick={clear}>
          Cancel cake
        </button>
      )}
      {message && <p role="alert">{message}</p>}
      <ul className="recipe-records" aria-label="Cake recipe mastery">
        {CAKE_RECIPE_IDS.map((id) => (
          <li key={id}>
            <strong>{RECIPES[id].title}</strong>
            <span>
              {save.cooking.records[id]
                ? `${save.cooking.records[id]?.completed} baked · Best ${save.cooking.records[id]?.best}%`
                : "Undiscovered"}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
