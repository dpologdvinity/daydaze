// Gallery 44's legal stencil wall. The editor works by pointer, touch or
// roving keyboard focus; draft layers and undo/redo remain local until saved.
import {
  useEffect,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent,
} from "react";
import { PAINTS } from "../../../../game/minigames/painting.ts";
import {
  addMuralMark,
  EMPTY_MURAL_DRAFT,
  MURAL_COLS,
  MURAL_LIMIT,
  MURAL_MILESTONES,
  MURAL_ROWS,
  MURAL_SHAPES,
  MURAL_SHAPE_LABEL,
  MURAL_SIZES,
  MURAL_SLOTS,
  MURAL_SLOT_LABEL,
  MURAL_TURNS,
  redoMural,
  sameMuralVersion,
  undoMural,
  type MuralDraft,
  type MuralMark,
  type MuralPortfolio,
  type MuralShape,
  type MuralSlotId,
} from "../../../../game/hobbies/murals.ts";
import { playMuralSpray } from "../../../../audio/muralSounds.ts";
import { playClick } from "../../../../audio/worldSounds.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { drawMural, MURAL_HEIGHT, MURAL_WIDTH } from "./muralCanvas.ts";
import { muralDesk, type MuralAction } from "./muralDesk.ts";

/** The canvas draws the same polygons as the gallery's saved world texture. */
function StencilCanvas({
  marks,
  stamp,
  disabled,
}: {
  marks: readonly MuralMark[];
  stamp: (x: number, y: number) => void;
  disabled: boolean;
}): JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [cursor, setCursor] = useState(0);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) drawMural(ctx, marks);
  }, [marks]);
  const navigate = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let x = index % MURAL_COLS,
      y = Math.floor(index / MURAL_COLS);
    switch (event.key) {
      case "ArrowLeft":
        x = Math.max(0, x - 1);
        break;
      case "ArrowRight":
        x = Math.min(MURAL_COLS - 1, x + 1);
        break;
      case "ArrowUp":
        y = Math.max(0, y - 1);
        break;
      case "ArrowDown":
        y = Math.min(MURAL_ROWS - 1, y + 1);
        break;
      default:
        return;
    }
    event.preventDefault();
    const next = y * MURAL_COLS + x;
    setCursor(next);
    buttons.current[next]?.focus();
  };
  return (
    <div className="mural-grid" role="group" aria-label="Stencil canvas">
      <canvas
        ref={canvas}
        width={MURAL_WIDTH}
        height={MURAL_HEIGHT}
        aria-hidden="true"
      />
      {Array.from({ length: MURAL_COLS * MURAL_ROWS }, (_, index) => {
        const x = index % MURAL_COLS,
          y = Math.floor(index / MURAL_COLS);
        return (
          <button
            key={index}
            type="button"
            ref={(node) => {
              buttons.current[index] = node;
            }}
            aria-label={`Column ${x + 1}, row ${y + 1}`}
            aria-disabled={disabled}
            tabIndex={cursor === index ? 0 : -1}
            onFocus={() => setCursor(index)}
            onKeyDown={(event) => navigate(event, index)}
            onClick={() => {
              if (!disabled) stamp(x, y);
            }}
          />
        );
      })}
    </div>
  );
}

/** A profile-keyed draft prevents another player from seeing or saving it. */
export function MuralPanel(): JSX.Element {
  const { owner, portfolio, commit } = muralDesk.use();
  return (
    <MuralEditor
      key={owner}
      owner={owner}
      portfolio={portfolio}
      commit={commit}
    />
  );
}

function MuralEditor({
  owner,
  portfolio,
  commit,
}: {
  owner: string;
  portfolio: MuralPortfolio | undefined;
  commit:
    ((owner: string, action: MuralAction) => MuralPortfolio | null) | null;
}): JSX.Element {
  const initial = portfolio?.wall?.slot ?? MURAL_SLOTS[0];
  const [slot, setSlot] = useState<MuralSlotId>(initial);
  const [loaded, setLoaded] = useState(portfolio?.slots[initial]);
  const [draft, setDraft] = useState<MuralDraft>({
    marks: loaded?.marks ?? [],
    future: [],
  });
  const [shape, setShape] = useState<MuralShape>("star");
  const [paint, setPaint] = useState(2);
  const [size, setSize] = useState<MuralMark["size"]>(2);
  const [turn, setTurn] = useState<MuralMark["turn"]>(0);
  const [note, setNote] = useState("");
  const current = portfolio?.slots[slot];
  const completed = MURAL_SLOTS.filter(
    (id) => portfolio?.slots[id]?.completion,
  ).length;
  const stale = !sameMuralVersion(current, loaded);
  const dirty =
    JSON.stringify(draft.marks) !== JSON.stringify(loaded?.marks ?? []);
  const loadSlot = (next: MuralSlotId) => {
    const saved = portfolio?.slots[next];
    setSlot(next);
    setLoaded(saved);
    setDraft({ marks: saved?.marks ?? [], future: [] });
    setNote("");
  };
  const chooseSlot = (next: MuralSlotId) => {
    if (next === slot) return;
    if (dirty) {
      setNote("Save or reload this draft before switching canvases.");
      return;
    }
    loadSlot(next);
  };
  const stamp = (x: number, y: number) => {
    if (draft.marks.length >= MURAL_LIMIT) return;
    setDraft((previous) =>
      addMuralMark(previous, { shape, paint, size, turn, x, y }),
    );
    setNote("");
    playMuralSpray();
  };
  const write = (marks: readonly MuralMark[] | null) => {
    const result = commit?.(owner, {
      kind: "write",
      slot,
      marks,
      expected: loaded,
      id: crypto.randomUUID(),
    });
    if (!result) {
      setNote(
        "The mural changed before it could be saved. Reload the saved canvas.",
      );
      return;
    }
    const saved = result.slots[slot];
    setLoaded(saved);
    setDraft({ marks: saved?.marks ?? [], future: [] });
    setNote(
      marks
        ? "Saved and displayed on your private mural wall."
        : "Removed from your private portfolio.",
    );
    playClick();
  };
  const display = (choice: MuralSlotId | null) => {
    const result = commit?.(owner, {
      kind: "display",
      slot: choice,
      id: crypto.randomUUID(),
    });
    setNote(
      result
        ? choice
          ? "Displayed on your private mural wall."
          : "Private wall cleared."
        : "The saved mural is unavailable.",
    );
  };
  return (
    <Panel
      title="Legal mural wall"
      className="game-panel mural-panel"
      aria-label="Legal mural wall"
    >
      <p className="game-call">
        Make a private Gallery 44 mural with original stencils. Save a piece to
        display it on the wall.
      </p>
      <div
        className="mural-slot-picker"
        role="group"
        aria-label="Private portfolio"
      >
        {MURAL_SLOTS.map((id) => (
          <button
            type="button"
            key={id}
            aria-pressed={slot === id}
            onClick={() => chooseSlot(id)}
          >
            {MURAL_SLOT_LABEL[id]}
            {portfolio?.slots[id]?.marks ? " ✓" : ""}
          </button>
        ))}
      </div>
      <p className="game-score">
        <span>{MURAL_SLOT_LABEL[slot]}</span>
        <span>
          {draft.marks.length} / {MURAL_LIMIT} layers
        </span>
      </p>
      <StencilCanvas
        marks={draft.marks}
        stamp={stamp}
        disabled={draft.marks.length >= MURAL_LIMIT}
      />
      <div className="mural-shapes" role="group" aria-label="Stencils">
        {MURAL_SHAPES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={shape === id}
            onClick={() => setShape(id)}
          >
            {MURAL_SHAPE_LABEL[id]}
          </button>
        ))}
      </div>
      <div className="mural-palette" role="group" aria-label="Paints">
        {PAINTS.map((color, index) => (
          <button
            key={color}
            type="button"
            className="swatch"
            style={{ background: color }}
            aria-label={`Paint ${color}`}
            aria-pressed={paint === index}
            onClick={() => setPaint(index)}
          />
        ))}
      </div>
      <div
        className="game-row"
        role="group"
        aria-label="Stencil size and rotation"
      >
        {MURAL_SIZES.map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={size === value}
            onClick={() => setSize(value)}
          >
            {["Small", "Medium", "Large"][value - 1]}
          </button>
        ))}
        <button
          type="button"
          aria-label="Rotate stencil"
          onClick={() => setTurn(MURAL_TURNS[(turn + 1) % MURAL_TURNS.length])}
        >
          {turn * 90}°
        </button>
      </div>
      <div className="game-row">
        <button
          type="button"
          disabled={!draft.marks.length}
          onClick={() => {
            setDraft(undoMural);
            playClick();
          }}
        >
          Undo
        </button>
        <button
          type="button"
          disabled={!draft.future.length}
          onClick={() => {
            setDraft(redoMural);
            playClick();
          }}
        >
          Redo
        </button>
        <button
          type="button"
          disabled={!draft.marks.length}
          onClick={() => setDraft(EMPTY_MURAL_DRAFT)}
        >
          Blank draft
        </button>
      </div>
      <button
        type="button"
        className="game-main"
        disabled={!commit || stale || !draft.marks.length || !dirty}
        onClick={() => write(draft.marks)}
      >
        Save private mural
      </button>
      <div className="game-row">
        <button
          type="button"
          disabled={!dirty && !stale}
          onClick={() => loadSlot(slot)}
        >
          Reload saved canvas
        </button>
        <button
          type="button"
          disabled={!commit || stale || dirty || !current?.marks}
          onClick={() => write(null)}
        >
          Remove saved mural
        </button>
      </div>
      {current?.marks && (
        <button
          type="button"
          disabled={!commit || portfolio?.wall?.slot === slot}
          onClick={() => display(slot)}
        >
          Display saved mural
        </button>
      )}
      {portfolio?.wall?.slot && (
        <button type="button" disabled={!commit} onClick={() => display(null)}>
          Hide private wall
        </button>
      )}
      <p role="status" className="game-call">
        {stale
          ? "Another saved version arrived. Reload the canvas before writing."
          : note}
      </p>
      <p className="game-call">
        Use two colors and two stencils in at least three layers to finish a
        piece. {completed} completed canvases · First piece{" "}
        {MURAL_MILESTONES[0].xp} Fame, three canvases {MURAL_MILESTONES[1].xp}{" "}
        Fame.
      </p>
    </Panel>
  );
}
