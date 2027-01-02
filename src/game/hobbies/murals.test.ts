// Legal mural stencil validation, draft history and concurrent private portfolio writes.
import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_MURAL_DRAFT,
  MURAL_COLS,
  MURAL_ROWS,
  MURAL_LIMIT,
  MURAL_SLOTS,
  MURAL_SHAPES,
  addMuralMark,
  cleanMuralMark,
  cleanMuralPortfolio,
  displayedMural,
  earnedMuralMilestones,
  mergeMuralPortfolios,
  muralVertices,
  redoMural,
  selectMural,
  undoMural,
  writeMuralSlot,
  type MuralMark,
} from "./murals.ts";

const mark: MuralMark = {
  shape: "star",
  paint: 2,
  size: 2,
  turn: 0,
  x: 4,
  y: 3,
};
const colors = [
  mark,
  { ...mark, shape: "leaf" as const, paint: 3, x: 6 },
  { ...mark, y: 5 },
];

test("stencils allow only preset shapes, palette, sizes, turns and grid coordinates", () => {
  assert.deepEqual(cleanMuralMark(mark), mark);
  for (const input of [
    null,
    [],
    { ...mark, shape: "upload" },
    { ...mark, paint: -1 },
    { ...mark, paint: 99 },
    { ...mark, paint: 1.2 },
    { ...mark, size: 4 },
    { ...mark, turn: 4 },
    { ...mark, x: -1 },
    { ...mark, x: MURAL_COLS },
    { ...mark, y: MURAL_ROWS },
    { ...mark, y: "1" },
  ])
    assert.equal(cleanMuralMark(input), undefined);
  for (const shape of MURAL_SHAPES) {
    const points = muralVertices({ ...mark, shape });
    assert.ok(points.length >= 3);
    assert.ok(
      points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)),
    );
    assert.notDeepEqual(muralVertices({ ...mark, shape, turn: 1 }), points);
  }
});

test("draft history supports undo, redo, replacing the redo branch and a hard capacity", () => {
  assert.equal(undoMural(EMPTY_MURAL_DRAFT), EMPTY_MURAL_DRAFT);
  assert.equal(redoMural(EMPTY_MURAL_DRAFT), EMPTY_MURAL_DRAFT);
  assert.equal(addMuralMark(EMPTY_MURAL_DRAFT, {}), EMPTY_MURAL_DRAFT);
  const a = addMuralMark(EMPTY_MURAL_DRAFT, mark);
  const b = addMuralMark(a, colors[1]);
  const undone = undoMural(b);
  assert.deepEqual(undone.marks, a.marks);
  assert.deepEqual(redoMural(undone), b);
  assert.equal(addMuralMark(undone, mark).future.length, 0);
  let full = a;
  for (let i = 1; i < MURAL_LIMIT; i++) full = addMuralMark(full, mark);
  assert.equal(full.marks.length, MURAL_LIMIT);
  assert.equal(addMuralMark(full, mark), full);
});

test("private slots save, display, edit, reject stale edits and retain deletion tombstones", () => {
  const a = writeMuralSlot(undefined, MURAL_SLOTS[0], colors, undefined, "a");
  assert.ok(a);
  assert.deepEqual(displayedMural(a), colors);
  assert.equal(writeMuralSlot(a, MURAL_SLOTS[0], colors, undefined, "a"), a);
  assert.equal(writeMuralSlot(a, MURAL_SLOTS[0], [mark], undefined, "a"), null);
  assert.equal(writeMuralSlot(a, MURAL_SLOTS[0], [mark], undefined, "b"), null);
  const b = writeMuralSlot(
    a,
    MURAL_SLOTS[0],
    [mark],
    a.slots[MURAL_SLOTS[0]],
    "b",
  );
  assert.ok(b);
  const c = writeMuralSlot(
    b,
    MURAL_SLOTS[0],
    null,
    b.slots[MURAL_SLOTS[0]],
    "c",
  );
  assert.ok(c);
  assert.equal(displayedMural(c), undefined);
  assert.deepEqual(mergeMuralPortfolios(c, a), c);
  assert.deepEqual(mergeMuralPortfolios(a, c), c);
  assert.equal(writeMuralSlot(c, "fake", colors, undefined, "d"), null);
  assert.equal(writeMuralSlot(c, MURAL_SLOTS[1], [], undefined, "d"), null);
  assert.equal(writeMuralSlot(c, MURAL_SLOTS[1], colors, undefined, ""), null);
  assert.equal(selectMural(c, MURAL_SLOTS[0], "d"), null);
  const d = writeMuralSlot(c, MURAL_SLOTS[1], colors, undefined, "d");
  assert.ok(d);
  assert.equal(selectMural(d, MURAL_SLOTS[1], "same"), d);
  const hidden = selectMural(d, null, "hide");
  assert.ok(hidden);
  assert.equal(displayedMural(hidden), undefined);
  assert.equal(selectMural(hidden, null, "hide2"), hidden);
});

test("distinct slots merge independently and same revision conflict converges by operation ID", () => {
  const a = writeMuralSlot(undefined, MURAL_SLOTS[0], colors, undefined, "a");
  const b = writeMuralSlot(undefined, MURAL_SLOTS[1], [mark], undefined, "b");
  const c = writeMuralSlot(undefined, MURAL_SLOTS[0], [mark], undefined, "c");
  assert.ok(a && b && c);
  assert.deepEqual(mergeMuralPortfolios(a, b), mergeMuralPortfolios(b, a));
  const union = mergeMuralPortfolios(a, b);
  assert.ok(union);
  assert.equal(Object.keys(union.slots).length, 2);
  const conflicted = mergeMuralPortfolios(a, c);
  assert.deepEqual(conflicted?.slots.sunrise?.marks, [mark]);
  assert.equal(earnedMuralMilestones(conflicted).length, 1);
  assert.deepEqual(mergeMuralPortfolios(c, a), conflicted);
  assert.equal(mergeMuralPortfolios(a, undefined), a);
  assert.equal(mergeMuralPortfolios(undefined, a), a);
  assert.equal(mergeMuralPortfolios(undefined, undefined), undefined);
});

test("cleaning rejects unbounded or malformed documents while preserving valid private art and tombstones", () => {
  assert.equal(cleanMuralPortfolio(null), undefined);
  assert.deepEqual(cleanMuralPortfolio({}), { slots: {} });
  const a = writeMuralSlot(undefined, MURAL_SLOTS[0], colors, undefined, "a");
  assert.ok(a);
  assert.deepEqual(cleanMuralPortfolio(a), a);
  const bad = cleanMuralPortfolio({
    slots: {
      [MURAL_SLOTS[0]]: {
        rev: 1,
        id: "bad",
        marks: Array(MURAL_LIMIT + 1).fill(mark),
      },
      [MURAL_SLOTS[1]]: { rev: 0, id: "bad", marks: [mark] },
      [MURAL_SLOTS[2]]: { rev: 2, id: "ok", marks: null },
      [MURAL_SLOTS[3]]: { rev: 3, id: "bad", marks: [{ ...mark, paint: 99 }] },
      nope: { rev: 1, id: "x", marks: [mark] },
    },
    wall: { rev: 1, id: "bad", slot: "nope" },
  });
  assert.deepEqual(bad, {
    slots: { [MURAL_SLOTS[2]]: { rev: 2, id: "ok", marks: null } },
  });
});

test("fixed portfolio milestones need distinct styles and colors and never count empty art", () => {
  assert.deepEqual(earnedMuralMilestones(undefined), []);
  let portfolio = writeMuralSlot(
    undefined,
    MURAL_SLOTS[0],
    [mark, mark, mark],
    undefined,
    "a",
  );
  assert.ok(portfolio);
  assert.deepEqual(earnedMuralMilestones(portfolio), []);
  portfolio = writeMuralSlot(
    portfolio,
    MURAL_SLOTS[0],
    colors,
    portfolio.slots[MURAL_SLOTS[0]],
    "b",
  );
  assert.ok(portfolio);
  assert.equal(earnedMuralMilestones(portfolio).length, 1);
  for (const slot of MURAL_SLOTS.slice(1, 3)) {
    portfolio = writeMuralSlot(portfolio, slot, colors, undefined, slot);
    assert.ok(portfolio);
  }
  assert.deepEqual(
    earnedMuralMilestones(portfolio).map((m) => m.xp),
    [20, 40],
  );
});

test("mural records survive save and same-profile tab merges with fixed one-time XP", async () => {
  const { createDefaultSave, loadSave, serializeSave, adoptStoredSave } =
    await import("../save.ts");
  const { payHobbyMilestones } = await import("../progression/hobbyRewards.ts");
  const { mergeHobbyUpload } =
    await import("../progression/hobbyMilestones.ts");
  const base = createDefaultSave("Artist");
  const a = writeMuralSlot(undefined, MURAL_SLOTS[0], colors, undefined, "a");
  const b = writeMuralSlot(undefined, MURAL_SLOTS[1], colors, undefined, "b");
  assert.ok(a && b);
  const one = { ...base, murals: a };
  const two = { ...base, murals: b };
  const uploaded = mergeHobbyUpload(one, two, false);
  assert.equal(Object.keys(uploaded.murals?.slots ?? {}).length, 2);
  const adopted = adoptStoredSave(one, serializeSave(two), "Artist");
  assert.ok(adopted);
  assert.equal(Object.keys(adopted.murals?.slots ?? {}).length, 2);
  const paid = payHobbyMilestones(uploaded);
  assert.equal(paid.progression.xp.fame, 20);
  assert.equal(payHobbyMilestones(paid), paid);
  assert.deepEqual(loadSave(serializeSave(paid), "Artist").murals, paid.murals);
  assert.equal(loadSave(serializeSave(base), "Artist").murals, undefined);
  const other = createDefaultSave("Other");
  assert.equal(
    adoptStoredSave(paid, serializeSave(other), "Other")?.murals,
    undefined,
  );
});

test("version limits, missing art and hidden display remain safe", () => {
  const capped = cleanMuralPortfolio({
    slots: { sunrise: { rev: 1_000_000_000, id: "cap", marks: [mark] } },
    wall: { rev: 1_000_000_000, id: "cap", slot: "sunrise" },
  });
  assert.ok(capped);
  assert.equal(
    writeMuralSlot(capped, "sunrise", colors, capped.slots.sunrise, "next"),
    null,
  );
  assert.equal(selectMural(capped, null, "next"), null);
  assert.equal(selectMural(undefined, null, "next"), null);
  assert.equal(
    writeMuralSlot(undefined, "sunrise", null, undefined, "next"),
    null,
  );
  const dangling = cleanMuralPortfolio({
    slots: {},
    wall: { rev: 1, id: "dangling", slot: "sunrise" },
  });
  assert.equal(displayedMural(dangling), undefined);
  const deletion = cleanMuralPortfolio({
    slots: { sunrise: { rev: 2, id: "delete", marks: null } },
    wall: { rev: 0, id: "bad", slot: null },
  });
  assert.ok(deletion);
  assert.deepEqual(mergeMuralPortfolios({ slots: {} }, deletion), deletion);
  assert.equal(mergeMuralPortfolios(deletion, deletion), deletion);
});

test("removing another canvas keeps the selected mural displayed", () => {
  const a = writeMuralSlot(undefined, "sunrise", colors, undefined, "a");
  assert.ok(a);
  const b = writeMuralSlot(a, "daylight", [mark], undefined, "b");
  assert.ok(b);
  const removed = writeMuralSlot(b, "sunrise", null, b.slots.sunrise, "delete");
  assert.ok(removed);
  assert.equal(removed.wall?.slot, "daylight");
  assert.deepEqual(displayedMural(removed), [mark]);
  assert.equal(selectMural(removed, null, "b"), null);
});

test("the gallery's freestanding mural wall is blocked without covering its entrance", async () => {
  const { isBlocked, roomArea } = await import("../area.ts");
  const { ROOMS } = await import("../rooms.ts");
  const { MURAL_WALL, SPAWN, EXIT } =
    await import("../venues/outdoors/gallery.ts");
  const area = roomArea(ROOMS.gallery);
  assert.equal(isBlocked(area, [MURAL_WALL.x, MURAL_WALL.z]), true);
  assert.equal(isBlocked(area, SPAWN), false);
  assert.equal(isBlocked(area, EXIT), false);
  assert.equal(isBlocked(area, [MURAL_WALL.x, MURAL_WALL.z - 1]), false);
});

test("a deleted mural keeps only validated non-spatial completion evidence", () => {
  const saved = writeMuralSlot(undefined, "sunrise", colors, undefined, "save");
  assert.ok(saved);
  const deleted = writeMuralSlot(
    saved,
    "sunrise",
    null,
    saved.slots.sunrise,
    "delete",
  );
  assert.ok(deleted);
  const reloaded = cleanMuralPortfolio(deleted);
  assert.deepEqual(reloaded, deleted);
  assert.equal(reloaded?.slots.sunrise?.marks, null);
  assert.equal(earnedMuralMilestones(reloaded).length, 1);
  assert.ok(
    reloaded?.slots.sunrise?.completion?.every(
      (pair) => Object.keys(pair).length === 2,
    ),
  );
  const forged = cleanMuralPortfolio({
    slots: {
      sunrise: {
        rev: 2,
        id: "forged",
        marks: null,
        completion: [
          { shape: "star", paint: 999 },
          { shape: "leaf", paint: 2 },
          { shape: "star", paint: 3 },
        ],
      },
    },
  });
  assert.deepEqual(earnedMuralMilestones(forged), []);
  const same = cleanMuralPortfolio({
    slots: {
      sunrise: {
        rev: 2,
        id: "same",
        marks: null,
        completion: [
          { shape: "star", paint: 2 },
          { shape: "star", paint: 2 },
          { shape: "star", paint: 2 },
        ],
      },
    },
  });
  assert.deepEqual(earnedMuralMilestones(same), []);
});
