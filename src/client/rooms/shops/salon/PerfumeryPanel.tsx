// The Blowout Bar's fragrance bar: blend garden botanicals into eight hidden
// signature recipes, pick an original bottle color and name, wear a collected
// fragrance and hand a themed commission in. Lazy-loaded by App.tsx while the
// player is in the salon; every rule lives in src/game/hobbies/perfumery.ts
// and the panel only holds the draft (notes, balance, bottle) in local state.
// State changes go out through the props, which App.tsx applies to the save.
import { useState, type JSX } from "react";
import { Panel } from "../../../ui/kit/index.ts";
import {
  BALANCES,
  BOTTLE_COLORS,
  COMMISSIONS,
  MAX_BREWS,
  NAME_FIRST,
  NAME_SECOND,
  NOTE_FAMILY,
  NOTE_SLOTS,
  RECIPES,
  RECIPE_IDS,
  bottleName,
  commissionReady,
  hintFor,
  masteryLevel,
  type Balance,
  type BrewResult,
  type PerfumeryJournal,
  type RecipeId,
} from "../../../../game/hobbies/perfumery.ts";
import {
  type GardenCropId,
  type GardenSave,
} from "../../../../game/venues/outdoors/garden.ts";
import { typedKeys } from "../../../../game/core/typed.ts";
import { PerfumeBottle } from "./PerfumeBottle.tsx";

/** The botanical crops as slot choices (every garden crop has a scent family). */
const BOTANICALS = typedKeys(NOTE_FAMILY);
/** Display names for the balance presets. */
const BALANCE_LABELS: Record<Balance, string> = {
  light: "Bright top",
  even: "Even",
  deep: "Deep base",
};
/** The slot labels shown above each botanical row. */
const SLOT_LABELS = { top: "Top note", heart: "Heart note", base: "Base note" };
/** The sentence for a brew outcome, in the bar's own voice. */
export function brewMessage(r: BrewResult<unknown>): string {
  if (r.ok) {
    const name = RECIPES[r.recipe].name;
    const stars = "★".repeat(r.stars);
    if (r.discovered) return `New recipe discovered: ${name} ${stars}`;
    return r.improved
      ? `${name} improved to ${stars}`
      : `${name} blended again ${stars}`;
  }
  switch (r.reason) {
    case "unknown":
      return r.near >= 2
        ? "Close: two notes sing, one is off. Nothing was spent."
        : "A muddle. Nothing was spent; try other notes.";
    case "short":
      return `You are out of ${NOTE_FAMILY[r.missing]}. Harvest more from the garden.`;
    case "mastered":
      return "You have mastered that recipe. Restyle its bottle instead.";
    case "invalid":
      return "That blend could not be read.";
  }
}

/**
 * Props: `produce` (the garden's stock), `journal` (saved bottles, worn
 * fragrance, commissions), and the four actions App applies to the save:
 * `onBrew` returns how the blend ended, the others are fire-and-forget.
 */
export function PerfumeryPanel({
  produce,
  journal,
  onBrew,
  onRestyle,
  onEquip,
  onCommission,
}: {
  produce: GardenSave["produce"];
  journal: PerfumeryJournal | undefined;
  onBrew: (request: {
    notes: GardenCropId[];
    balance: Balance;
    color: string;
    first: number;
    second: number;
  }) => BrewResult<unknown>;
  onRestyle: (
    id: RecipeId,
    color: string,
    first: number,
    second: number,
  ) => void;
  onEquip: (id: RecipeId | null) => void;
  onCommission: (id: string) => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<(GardenCropId | null)[]>([
    null,
    null,
    null,
  ]);
  const [balance, setBalance] = useState<Balance>("even");
  const [color, setColor] = useState<string>(BOTTLE_COLORS[0].id);
  const [first, setFirst] = useState(0);
  const [second, setSecond] = useState(0);
  const [message, setMessage] = useState("");
  if (!open)
    return (
      <Panel title="Fragrance bar" className="room-game-panel">
        <button type="button" onClick={() => setOpen(true)}>
          Blend a fragrance
        </button>
      </Panel>
    );
  const chosen = notes.filter((n): n is GardenCropId => n !== null);
  const counts = (crop: GardenCropId) =>
    chosen.filter((n) => n === crop).length;
  const complete = chosen.length === NOTE_SLOTS.length;
  const worn = journal?.equipped ?? null;
  return (
    <Panel
      title="Fragrance bar"
      className="game-panel perfumery-panel"
      aria-label="Fragrance bar"
    >
      <button type="button" onClick={() => setOpen(false)}>
        Close fragrance bar
      </button>
      <p className="game-call">
        Pick a note for each slot from your garden harvest, set the balance and
        blend. A new combination is free to test; only a real recipe uses up
        petals and leaves.
      </p>
      {NOTE_SLOTS.map((slot, i) => (
        <div
          key={slot}
          className="game-row"
          role="group"
          aria-label={SLOT_LABELS[slot]}
        >
          <span>{SLOT_LABELS[slot]}</span>
          {BOTANICALS.map((crop) => {
            const left =
              produce[crop] - counts(crop) + (notes[i] === crop ? 1 : 0);
            return (
              <button
                key={crop}
                type="button"
                aria-pressed={notes[i] === crop}
                disabled={left <= 0 && notes[i] !== crop}
                onClick={() =>
                  setNotes((cur) =>
                    cur.map((n, at) =>
                      at === i ? (n === crop ? null : crop) : n,
                    ),
                  )
                }
              >
                {NOTE_FAMILY[crop]} ({produce[crop]})
              </button>
            );
          })}
        </div>
      ))}
      <div className="game-row" role="group" aria-label="Balance">
        {BALANCES.map((b) => (
          <button
            key={b}
            type="button"
            aria-pressed={balance === b}
            onClick={() => setBalance(b)}
          >
            {BALANCE_LABELS[b]}
          </button>
        ))}
      </div>
      <div className="game-row" role="group" aria-label="Bottle color">
        {BOTTLE_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            className="swatch"
            style={{ background: c.hex }}
            aria-label={c.label}
            aria-pressed={color === c.id}
            onClick={() => setColor(c.id)}
          />
        ))}
      </div>
      <div className="game-row" role="group" aria-label="Bottle name">
        <label>
          First word
          <select
            value={first}
            onChange={(e) => setFirst(Number(e.target.value))}
          >
            {NAME_FIRST.map((w, i) => (
              <option key={w} value={i}>
                {w}
              </option>
            ))}
          </select>
        </label>
        <label>
          Second word
          <select
            value={second}
            onChange={(e) => setSecond(Number(e.target.value))}
          >
            {NAME_SECOND.map((w, i) => (
              <option key={w} value={i}>
                {w}
              </option>
            ))}
          </select>
        </label>
        <span>{bottleName(first, second)}</span>
      </div>
      <button
        type="button"
        className="game-main"
        disabled={!complete}
        onClick={() =>
          setMessage(
            brewMessage(
              onBrew({ notes: chosen, balance, color, first, second }),
            ),
          )
        }
      >
        Blend
      </button>
      <p role="status">{message}</p>
      <h3>Your collection</h3>
      <ul className="perfume-shelf" aria-label="Collection">
        {RECIPE_IDS.map((id) => {
          const entry = journal?.recipes[id];
          return (
            <li key={id}>
              {entry ? (
                <>
                  <PerfumeBottle
                    shape={RECIPES[id].shape}
                    color={
                      BOTTLE_COLORS.find((c) => c.id === entry.color)?.hex ??
                      BOTTLE_COLORS[0].hex
                    }
                  />
                  <strong>{RECIPES[id].name}</strong>{" "}
                  <span>
                    “{bottleName(entry.first, entry.second)}”{" "}
                    {"★".repeat(entry.stars)} · mastery{" "}
                    {masteryLevel(entry.brews)}/3 ({entry.brews}/{MAX_BREWS})
                  </span>
                  <p>{hintFor(id, journal)}</p>
                  <button
                    type="button"
                    aria-pressed={worn === id}
                    onClick={() => onEquip(worn === id ? null : id)}
                  >
                    {worn === id
                      ? `Stop wearing ${RECIPES[id].name}`
                      : `Wear ${RECIPES[id].name}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestyle(id, color, first, second)}
                  >
                    Restyle {RECIPES[id].name} with this bottle
                  </button>
                </>
              ) : (
                <>
                  <strong>Undiscovered recipe</strong>
                  <p>{hintFor(id, journal)}</p>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <h3>Commissions</h3>
      <ul aria-label="Commissions">
        {COMMISSIONS.map((c) => {
          const done = !!journal?.commissions.includes(c.id);
          return (
            <li key={c.id}>
              <strong>{c.title}</strong> from {c.client} ({c.theme},{" "}
              {"★".repeat(c.minStars)}+)
              <p>{c.ask}</p>
              <button
                type="button"
                disabled={done || !commissionReady(journal, c.id)}
                onClick={() => onCommission(c.id)}
              >
                {done ? "Delivered" : `Deliver to ${c.client}`}
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
