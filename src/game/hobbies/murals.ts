// A bounded private stencil portfolio. Every edit is preset geometry, palette
// and grid position, never a user-uploaded image or arbitrary text. Per-slot
// revisions merge across account saves; deletion tombstones cannot resurrect
// from a stale device. Rendering and interaction are in the client.
import { isOneOf, isRecord } from "../core/typed.ts";
import { PAINTS } from "../minigames/painting.ts";

export const MURAL_COLS = 12;
export const MURAL_ROWS = 8;
export const MURAL_LIMIT = 48;
export const MURAL_SHAPES = [
  "star",
  "leaf",
  "diamond",
  "beam",
  "petal",
  "wave",
] as const;
export type MuralShape = (typeof MURAL_SHAPES)[number];
export const MURAL_SHAPE_LABEL: Record<MuralShape, string> = {
  star: "Starburst",
  leaf: "Leaf",
  diamond: "Diamond",
  beam: "Beam",
  petal: "Petal",
  wave: "Wave",
};
export const MURAL_SIZES = [1, 2, 3] as const;
export const MURAL_TURNS = [0, 1, 2, 3] as const;
export type MuralMark = {
  shape: MuralShape;
  paint: number;
  size: (typeof MURAL_SIZES)[number];
  turn: (typeof MURAL_TURNS)[number];
  x: number;
  y: number;
};

/** Validates indices using the existing easel palette and a finite canvas grid. */
function gridIndex(value: unknown, length: number): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < length
  );
}
const isSize = (value: unknown): value is MuralMark["size"] =>
  MURAL_SIZES.some((preset) => preset === value);
const isTurn = (value: unknown): value is MuralMark["turn"] =>
  MURAL_TURNS.some((preset) => preset === value);
export function cleanMuralMark(value: unknown): MuralMark | undefined {
  if (!isRecord(value)) return undefined;
  const { shape, paint, size, turn, x, y } = value;
  if (
    !isOneOf(MURAL_SHAPES, shape) ||
    !gridIndex(paint, PAINTS.length) ||
    !isSize(size) ||
    !isTurn(turn) ||
    !gridIndex(x, MURAL_COLS) ||
    !gridIndex(y, MURAL_ROWS)
  )
    return undefined;
  return { shape, paint, size, turn, x, y };
}

/** Original normalized stencil polygons; the same transformed points paint
 * both the editing canvas and the physical gallery wall. */
const SHAPES: Record<MuralShape, readonly (readonly [number, number])[]> = {
  star: [
    [0, -0.5],
    [0.13, -0.16],
    [0.48, -0.15],
    [0.2, 0.07],
    [0.31, 0.43],
    [0, 0.22],
    [-0.31, 0.43],
    [-0.2, 0.07],
    [-0.48, -0.15],
    [-0.13, -0.16],
  ],
  leaf: [
    [-0.45, 0.4],
    [-0.37, -0.05],
    [-0.05, -0.36],
    [0.48, -0.48],
    [0.39, 0.02],
    [0.05, 0.32],
  ],
  diamond: [
    [0, -0.5],
    [0.5, 0],
    [0, 0.5],
    [-0.5, 0],
  ],
  beam: [
    [-0.5, 0.2],
    [0.2, -0.5],
    [0.5, -0.2],
    [-0.2, 0.5],
  ],
  petal: [
    [0, -0.5],
    [0.25, -0.4],
    [0.46, -0.13],
    [0.35, 0.15],
    [0, 0.5],
    [-0.35, 0.15],
    [-0.46, -0.13],
    [-0.25, -0.4],
  ],
  wave: [
    [-0.5, 0.1],
    [-0.24, -0.23],
    [0.02, -0.18],
    [0.26, 0.06],
    [0.5, -0.23],
    [0.5, 0.09],
    [0.26, 0.38],
    [0, 0.15],
    [-0.24, 0.08],
    [-0.5, 0.43],
  ],
};

/** Positions in canvas grid units. Edges of oversized stencils may clip naturally. */
export function muralVertices(mark: MuralMark): [number, number][] {
  const angle = (mark.turn * Math.PI) / 2;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return SHAPES[mark.shape].map(([x, y]) => [
    mark.x + 0.5 + (x * c - y * s) * mark.size,
    mark.y + 0.5 + (x * s + y * c) * mark.size,
  ]);
}

/** Undo/redo are private draft history, never saved or uploaded. */
export type MuralDraft = {
  marks: readonly MuralMark[];
  future: readonly MuralMark[];
};
export const EMPTY_MURAL_DRAFT: MuralDraft = { marks: [], future: [] };
export function addMuralMark(draft: MuralDraft, input: unknown): MuralDraft {
  const mark = cleanMuralMark(input);
  return !mark || draft.marks.length >= MURAL_LIMIT
    ? draft
    : { marks: [...draft.marks, mark], future: [] };
}
export function undoMural(draft: MuralDraft): MuralDraft {
  const latest = draft.marks.at(-1);
  return latest
    ? { marks: draft.marks.slice(0, -1), future: [...draft.future, latest] }
    : draft;
}
export function redoMural(draft: MuralDraft): MuralDraft {
  const next = draft.future.at(-1);
  return next
    ? { marks: [...draft.marks, next], future: draft.future.slice(0, -1) }
    : draft;
}

/** Named private canvases with independent logical revisions; no user text. */
export const MURAL_SLOTS = [
  "sunrise",
  "daylight",
  "twilight",
  "midnight",
] as const;
export type MuralSlotId = (typeof MURAL_SLOTS)[number];
export const MURAL_SLOT_LABEL: Record<MuralSlotId, string> = {
  sunrise: "Sunrise",
  daylight: "Daylight",
  twilight: "Twilight",
  midnight: "Midnight",
};
export type MuralVersion = { rev: number; id: string };
type CompletionMark = Pick<MuralMark, "shape" | "paint">;
/** Non-spatial evidence of a finished work survives deletion so guest signup
 * cannot pay a milestone twice. No coordinates, size, rotation or art retained. */
export type MuralSlot = MuralVersion & {
  marks: readonly MuralMark[] | null;
  completion?: readonly CompletionMark[];
};
export type MuralPortfolio = {
  slots: Partial<Record<MuralSlotId, MuralSlot>>;
  wall?: MuralVersion & { slot: MuralSlotId | null };
};
const MAX_REV = 1_000_000_000;
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(value);
function cleanVersion(
  value: Record<string, unknown>,
): MuralVersion | undefined {
  return typeof value.rev === "number" &&
    Number.isSafeInteger(value.rev) &&
    value.rev >= 1 &&
    value.rev <= MAX_REV &&
    validId(value.id)
    ? { rev: value.rev, id: value.id }
    : undefined;
}

/** Reject an entire malformed artwork, rather than silently changing its design. */
function cleanMarks(value: unknown): MuralMark[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > MURAL_LIMIT)
    return undefined;
  const marks: MuralMark[] = [];
  for (const raw of value) {
    const mark = cleanMuralMark(raw);
    if (!mark) return undefined;
    marks.push(mark);
  }
  return marks;
}

/** Three preset pairs prove variety without retaining the removed artwork. */
function completionFor(
  marks: readonly MuralMark[] | null | undefined,
): CompletionMark[] | undefined {
  if (!marks || marks.length < 3) return undefined;
  const first = marks[0];
  const otherShape = marks.find((mark) => mark.shape !== first.shape);
  const otherColor = marks.find((mark) => mark.paint !== first.paint);
  return otherShape && otherColor
    ? [first, otherShape, otherColor].map(({ shape, paint }) => ({
        shape,
        paint,
      }))
    : undefined;
}

/** Completion evidence is bounded and contains only allowed preset pairs. */
function cleanCompletion(value: unknown): CompletionMark[] | undefined {
  if (!Array.isArray(value) || value.length !== 3) return undefined;
  const evidence: CompletionMark[] = [];
  for (const raw of value) {
    if (
      !isRecord(raw) ||
      !isOneOf(MURAL_SHAPES, raw.shape) ||
      !gridIndex(raw.paint, PAINTS.length)
    )
      return undefined;
    evidence.push({ shape: raw.shape, paint: raw.paint });
  }
  return new Set(evidence.map((entry) => entry.shape)).size >= 2 &&
    new Set(evidence.map((entry) => entry.paint)).size >= 2
    ? evidence
    : undefined;
}

/** Validated account/local save data. Tombstones and hidden displays survive reload. */
export function cleanMuralPortfolio(
  value: unknown,
): MuralPortfolio | undefined {
  if (!isRecord(value)) return undefined;
  const slots: MuralPortfolio["slots"] = {};
  if (isRecord(value.slots))
    for (const slot of MURAL_SLOTS) {
      const raw = value.slots[slot];
      if (!isRecord(raw)) continue;
      const version = cleanVersion(raw);
      const marks = raw.marks === null ? null : cleanMarks(raw.marks);
      if (version && marks !== undefined) {
        const completion =
          cleanCompletion(raw.completion) ?? completionFor(marks);
        slots[slot] = {
          ...version,
          marks,
          ...(completion ? { completion } : {}),
        };
      }
    }
  const wall = value.wall;
  if (
    isRecord(wall) &&
    (wall.slot === null || isOneOf(MURAL_SLOTS, wall.slot))
  ) {
    const version = cleanVersion(wall);
    if (version) return { slots, wall: { ...version, slot: wall.slot } };
  }
  return { slots };
}

/** Compare revision identities without copying the artwork payload. */
export function sameMuralVersion(a?: MuralVersion, b?: MuralVersion): boolean {
  return a?.rev === b?.rev && a?.id === b?.id;
}
function newer(candidate?: MuralVersion, base?: MuralVersion): boolean {
  return (
    !!candidate &&
    (!base ||
      candidate.rev > base.rev ||
      (candidate.rev === base.rev && candidate.id > base.id))
  );
}
function nextVersion(
  prior: MuralVersion | undefined,
  id: string,
): MuralVersion | undefined {
  const rev = (prior?.rev ?? 0) + 1;
  return rev <= MAX_REV ? { rev, id } : undefined;
}

/** Save (or delete) a slot only against the revision the artist edited. A
 * retried identical action is a no-op; a reused ID with different art fails. */
export function writeMuralSlot(
  portfolio: MuralPortfolio | undefined,
  slot: unknown,
  input: unknown,
  expected: MuralVersion | undefined,
  id: unknown,
): MuralPortfolio | null {
  if (!isOneOf(MURAL_SLOTS, slot) || !validId(id)) return null;
  const marks = input === null ? null : cleanMarks(input);
  if (marks === undefined) return null;
  const base = portfolio ?? { slots: {} };
  const current = base.slots[slot];
  if (current?.id === id)
    return JSON.stringify(current.marks) === JSON.stringify(marks)
      ? base
      : null;
  if (
    !sameMuralVersion(current, expected) ||
    (marks === null && !current?.marks)
  )
    return null;
  const version = nextVersion(current, id);
  if (!version) return null;
  const completion = current?.completion ?? completionFor(marks);
  const updated = {
    ...base,
    slots: {
      ...base.slots,
      [slot]: { ...version, marks, ...(completion ? { completion } : {}) },
    },
  };
  return marks !== null
    ? selectMural(updated, slot, id)
    : base.wall?.slot === slot
      ? selectMural(updated, null, id)
      : updated;
}

/** Choose which saved work is displayed privately; `null` hides the artwork. */
export function selectMural(
  portfolio: MuralPortfolio | undefined,
  slot: unknown,
  id: unknown,
): MuralPortfolio | null {
  if (
    !portfolio ||
    !validId(id) ||
    (slot !== null &&
      (!isOneOf(MURAL_SLOTS, slot) || !portfolio.slots[slot]?.marks))
  )
    return null;
  if ((portfolio.wall?.slot ?? null) === slot) return portfolio;
  if (portfolio.wall?.id === id) return null;
  const version = nextVersion(portfolio.wall, id);
  return version ? { ...portfolio, wall: { ...version, slot } } : null;
}

/** The displayed work, if a valid saved slot is selected. */
export function displayedMural(
  portfolio?: MuralPortfolio,
): readonly MuralMark[] | undefined {
  const slot = portfolio?.wall?.slot;
  return slot ? (portfolio?.slots[slot]?.marks ?? undefined) : undefined;
}

/** Independent slot and display revisions converge; ties use operation ID. */
export function mergeMuralPortfolios(
  base?: MuralPortfolio,
  incoming?: MuralPortfolio,
): MuralPortfolio | undefined {
  if (!base) return incoming;
  if (!incoming) return base;
  const slots = { ...base.slots };
  let changed = false;
  for (const slot of MURAL_SLOTS) {
    const previous = base.slots[slot];
    const candidate = incoming.slots[slot];
    if (!candidate) continue;
    const chosen =
      !previous || newer(candidate, previous) ? candidate : previous;
    const completion =
      chosen.completion ?? previous?.completion ?? candidate.completion;
    if (chosen !== previous || completion !== chosen.completion) {
      slots[slot] = { ...chosen, ...(completion ? { completion } : {}) };
      changed = true;
    }
  }
  const wall = newer(incoming.wall, base.wall) ? incoming.wall : base.wall;
  return changed || wall !== base.wall
    ? { slots, ...(wall ? { wall } : {}) }
    : base;
}

/** One-time server-owned Fame milestones for an artwork and a three-piece set. */
export const MURAL_MILESTONES = [
  { id: "mural:first", count: 1, xp: 20 },
  { id: "mural:portfolio", count: 3, xp: 40 },
] as const;
export function earnedMuralMilestones(
  portfolio?: MuralPortfolio,
): { id: string; xp: number; ladder: "fame" }[] {
  const count = MURAL_SLOTS.filter((id) => {
    const slot = portfolio?.slots[id];
    return slot?.completion ?? completionFor(slot?.marks);
  }).length;
  return MURAL_MILESTONES.filter((milestone) => count >= milestone.count).map(
    ({ id, xp }) => ({ id, xp, ladder: "fame" }),
  );
}
