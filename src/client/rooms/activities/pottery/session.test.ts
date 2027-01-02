// A kiln completes once, respects the shelf cap without overwriting, and
// canceled or collapsed clay never pays.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  GLAZES,
  SHELF_CAP,
  TARGETS,
  scorePot,
  type FiredPot,
} from "../../../../game/minigames/pottery.ts";
import { prizeDesk } from "../../../ui/state/prizeDesk.ts";
import {
  finishFiring,
  pottery,
  replaceShelfPot,
  skipPendingPot,
  startPot,
} from "./session.ts";

function makePot(
  target: keyof typeof TARGETS,
  glaze: string = GLAZES[0].color,
): FiredPot {
  const t = TARGETS[target];
  const clay = { left: [...t.radii], right: [...t.radii], height: t.height };
  return { clay, target, glaze, score: scorePot(clay, target).score };
}

function fullShelf(): FiredPot[] {
  return Array.from({ length: SHELF_CAP }, (_, i) =>
    makePot(
      (["bowl", "vase", "mug"] as const)[i % 3],
      GLAZES[i % GLAZES.length].color,
    ),
  );
}

beforeEach(() => {
  pottery.set({
    phase: "idle",
    pots: [],
    saved: null,
    pendingPot: null,
    commit: null,
  });
  prizeDesk.set({ pending: null });
});

test("firing saves and awards exactly once; canceled and collapsed pots do neither", () => {
  const commits: FiredPot[][] = [];
  pottery.set({
    commit: (pots) => {
      commits.push(pots);
    },
  });
  startPot("mug");
  finishFiring();
  assert.equal(commits.length, 0);
  pottery.set({ phase: "firing" });
  finishFiring();
  assert.equal(commits.length, 1);
  assert.equal(commits[0].length, 1);
  assert.equal(pottery.get().pots.length, 1);
  assert.equal(pottery.get().saved?.target, "mug");
  assert.equal(pottery.get().pendingPot, null);
  assert.equal(prizeDesk.get().pending?.game, "pottery");
  prizeDesk.set({ pending: null });
  finishFiring();
  assert.equal(commits.length, 1);
  assert.equal(prizeDesk.get().pending, null);
  startPot("vase");
  pottery.set({ phase: "idle" });
  finishFiring();
  assert.equal(commits.length, 1);
  pottery.set({
    phase: "firing",
    clay: {
      left: Array<number>(8).fill(0.95),
      right: Array<number>(8).fill(0.95),
      height: 1.5,
    },
  });
  finishFiring();
  assert.equal(commits.length, 1);
  assert.equal(prizeDesk.get().pending, null);
});

test("firing when the shelf is full waits for a choice without overwriting", () => {
  const shelf = fullShelf();
  const commits: FiredPot[][] = [];
  pottery.set({
    pots: shelf,
    saved: shelf.at(-1) ?? null,
    commit: (pots) => commits.push(pots),
  });
  startPot("vase");
  pottery.set({
    phase: "firing",
    clay: makePot("vase", GLAZES[1].color).clay,
    glaze: GLAZES[1].color,
  });
  finishFiring();

  const state = pottery.get();
  assert.equal(state.phase, "full");
  assert.equal(commits.length, 0);
  assert.deepEqual(state.pots, shelf);
  assert.equal(state.saved, shelf.at(-1) ?? null);
  assert.equal(state.pendingPot?.target, "vase");
  assert.equal(state.pendingPot?.glaze, GLAZES[1].color);
  // Firing still pays its prize once.
  assert.equal(prizeDesk.get().pending?.game, "pottery");
});

test("replaceShelfPot swaps the chosen slot, moves newest last, and does not double-pay", () => {
  const shelf = fullShelf();
  const commits: FiredPot[][] = [];
  const pending = makePot("vase", GLAZES[4].color);
  pottery.set({
    phase: "full",
    pots: shelf,
    saved: shelf.at(-1) ?? null,
    pendingPot: pending,
    commit: (pots) => commits.push(pots),
  });

  // Invalid indices leave state untouched.
  assert.equal(replaceShelfPot(-1), false);
  assert.equal(replaceShelfPot(SHELF_CAP), false);
  assert.equal(replaceShelfPot(1.5), false);
  assert.equal(commits.length, 0);
  assert.equal(pottery.get().phase, "full");

  assert.equal(replaceShelfPot(2), true);
  const state = pottery.get();
  assert.equal(state.phase, "done");
  assert.equal(state.pendingPot, null);
  assert.equal(state.pots.length, SHELF_CAP);
  assert.deepEqual(state.pots.slice(0, 2), shelf.slice(0, 2));
  assert.deepEqual(state.pots.slice(2, 7), shelf.slice(3, 8));
  assert.deepEqual(state.pots.at(-1), pending);
  assert.deepEqual(state.saved, pending);
  assert.equal(commits.length, 1);
  assert.deepEqual(commits[0], state.pots);
  assert.equal(prizeDesk.get().pending, null);
});

test("replaceShelfPot guards against missing pending pot or commit handler", () => {
  const shelf = fullShelf();
  const pending = makePot("mug", GLAZES[2].color);
  pottery.set({
    phase: "idle",
    pots: shelf,
    pendingPot: pending,
    commit: () => {},
  });
  assert.equal(replaceShelfPot(0), false);
  pottery.set({
    phase: "full",
    pots: shelf,
    pendingPot: null,
    commit: () => {},
  });
  assert.equal(replaceShelfPot(0), false);
  pottery.set({
    phase: "full",
    pots: shelf,
    pendingPot: pending,
    commit: null,
  });
  assert.equal(replaceShelfPot(0), false);
});

test("skipPendingPot drops only the unstored pot and leaves all shelf pots intact", () => {
  const shelf = fullShelf();
  const commits: FiredPot[][] = [];
  pottery.set({
    phase: "full",
    pots: shelf,
    saved: shelf.at(-1) ?? null,
    pendingPot: makePot("mug", GLAZES[3].color),
    commit: (pots) => commits.push(pots),
  });

  skipPendingPot();
  const state = pottery.get();
  assert.equal(state.phase, "idle");
  assert.equal(state.pendingPot, null);
  assert.deepEqual(state.pots, shelf);
  assert.equal(state.saved, shelf.at(-1) ?? null);
  assert.equal(commits.length, 0);
  assert.equal(prizeDesk.get().pending, null);

  // Calling again when idle with no pending pot is a safe no-op.
  skipPendingPot();
  assert.equal(pottery.get().phase, "idle");
});

test("startPot clears any leftover pendingPot", () => {
  pottery.set({ phase: "full", pendingPot: makePot("bowl") });
  startPot("mug");
  assert.equal(pottery.get().phase, "throw");
  assert.equal(pottery.get().pendingPot, null);
});
