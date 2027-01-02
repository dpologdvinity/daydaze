// Velvet Room's stocked alcohol-free station: mix, hold and sip signatures,
// or fill three timed order tickets for a personal best.
import { useEffect, useState } from "react";
import { playBarSound } from "../../../../audio/barSynths.ts";
import { holdItem } from "../../../food/store.ts";
import {
  CONTEST_MS,
  DEFAULT_RECIPE,
  INGREDIENTS,
  ORDER_COUNT,
  SIGNATURE_LIMIT,
  orderFor,
  recipeKey,
  recipeName,
  serveOrder,
  startMixology,
  type MixologyContest,
  type MocktailJournal,
  type MocktailRecipe,
} from "../../../../game/hobbies/mocktails.ts";

type Props = {
  journal: MocktailJournal | undefined;
  onSignature: (recipe: MocktailRecipe) => void;
  onContest: (contest: MixologyContest) => void;
};

const FRUIT_COLORS = { citrus: "#f5d768", berry: "#d96691", mango: "#f0a14c" };

export function MocktailPanel({ journal, onSignature, onContest }: Props) {
  const [open, setOpen] = useState(false);
  const [recipe, setRecipe] = useState(DEFAULT_RECIPE);
  const [result, setResult] = useState<MocktailRecipe | null>(null);
  const [run, setRun] = useState<MixologyContest | null>(null);
  const [now, setNow] = useState(0);
  const [rotation, setRotation] = useState(0);
  useEffect(() => {
    if (!run || run.scores.length === ORDER_COUNT) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= run.started + CONTEST_MS) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [run]);
  const remaining = run
    ? Math.max(0, Math.ceil((run.started + CONTEST_MS - now) / 1000))
    : 0;
  const order = run && remaining ? orderFor(run) : undefined;
  function mix() {
    playBarSound(recipe.technique === "shake" ? "shake" : "pour");
    setResult(recipe);
  }
  function serve() {
    if (!run || !result) return;
    const next = serveOrder(run, result, Date.now());
    if (next === run) return;
    setRun(next);
    setResult(null);
    playBarSound("ding");
    if (next.scores.length === ORDER_COUNT) onContest(next);
  }
  if (!open)
    return (
      <button className="mocktail-launcher" onClick={() => setOpen(true)}>
        Mocktail station
      </button>
    );
  return (
    <section className="mocktail-panel" aria-label="Mocktail station">
      <header>
        <h2>Velvet Room mixology</h2>
        <button
          onClick={() => {
            setOpen(false);
            setRun(null);
            setResult(null);
          }}
        >
          Close
        </button>
      </header>
      <p>0.0% alcohol · Free stocked ingredients</p>
      <p>
        Signature book {journal?.recipes.length ?? 0}/{SIGNATURE_LIMIT} · Best
        contest {journal?.best ?? 0}/300
      </p>
      <button
        disabled={!!order}
        onClick={() => {
          const started = Date.now();
          setNow(started);
          setRun(startMixology(started, rotation));
          setRotation(rotation + 1);
          setResult(null);
        }}
      >
        Start timed contest
      </button>
      {run && (
        <p role="status">
          {order
            ? `Order ${run.scores.length + 1}/3 · ${remaining}s · ${ORDER_COUNT - run.scores.length} servings left`
            : remaining
              ? "Contest finished"
              : "Time's up"}{" "}
          · Score {run.scores.reduce((sum, score) => sum + score, 0)}/300
        </p>
      )}
      {run && run.scores.length > 0 && (
        <p>Last order: {run.scores.at(-1)}/100 · Taste 60, presentation 40</p>
      )}
      {order && (
        <p className="mocktail-ticket">
          Ticket: {order.fruit}, {order.soda}, {order.syrup}, {order.garnish},{" "}
          {order.glass}, {order.technique}
        </p>
      )}
      <div className="mocktail-choices">
        {Object.entries(INGREDIENTS).map(([field, choices]) => (
          <fieldset key={field}>
            <legend>{field}</legend>
            {choices.map((choice) => (
              <button
                key={choice}
                aria-pressed={Object.entries(recipe).some(
                  ([key, value]) => key === field && value === choice,
                )}
                onClick={() => {
                  setRecipe({ ...recipe, [field]: choice });
                  setResult(null);
                }}
              >
                {choice}
              </button>
            ))}
          </fieldset>
        ))}
      </div>
      <button onClick={mix}>Mix mocktail</button>
      {result && (
        <div className="mocktail-result">
          <div
            aria-hidden="true"
            className={`mocktail-glass ${result.glass}`}
            style={{ backgroundColor: FRUIT_COLORS[result.fruit] }}
          >
            <span>
              {result.garnish === "mint"
                ? "🌿"
                : result.garnish === "lime"
                  ? "🍋"
                  : "🍒"}
            </span>
          </div>
          <strong>{recipeName(result)} · 0.0%</strong>
          {order ? (
            <button onClick={serve}>Serve order</button>
          ) : (
            <>
              <button
                disabled={
                  (journal?.recipes.length ?? 0) >= SIGNATURE_LIMIT ||
                  !!journal?.recipes.some(
                    (saved) => recipeKey(saved) === recipeKey(result),
                  )
                }
                onClick={() => onSignature(result)}
              >
                Save signature
              </button>
              <button
                onClick={() => {
                  holdItem({
                    id: `mocktails/${recipeKey(result)}`,
                    name: recipeName(result),
                    price: 0,
                    kind: "drink",
                  });
                  setResult(null);
                }}
              >
                Take your mocktail
              </button>
            </>
          )}
        </div>
      )}
      {!!journal?.recipes.length && (
        <div className="mocktail-book">
          <h3>Signature book</h3>
          {journal.recipes.map((saved) => (
            <button
              key={recipeKey(saved)}
              onClick={() => {
                setRecipe(saved);
                setResult(null);
              }}
            >
              {recipeName(saved)} · {saved.syrup} · {saved.glass} ·{" "}
              {saved.technique}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
