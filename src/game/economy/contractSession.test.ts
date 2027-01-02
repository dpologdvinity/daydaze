// Tests for the persisted, opt-in contract board's gameplay lifecycle.
import assert from "node:assert/strict";
import { test } from "node:test";
import { VENUE_PLACES } from "../city/places.ts";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import {
  CONTRACT_DESTINATIONS,
  cleanContractSession,
  newContractSession,
  chooseContract,
  declineContract,
  finishContractGame,
} from "./contractSession.ts";

test("a fresh board offers reachable games across all three ladders", () => {
  const state = newContractSession(42);
  assert.equal(state.board.contracts.length, 4);
  assert.equal(new Set(state.board.contracts.map((c) => c.ladder)).size, 3);
  assert.ok(state.board.contracts.every((c) => CONTRACT_DESTINATIONS[c.game]));
});

test("only an accepted, matching game completes; completion refills and cannot repeat", () => {
  const state = newContractSession(42);
  const contract = state.board.contracts[0];
  assert.equal(finishContractGame(state, contract.game, "C").completed, null);
  const accepted = chooseContract(state, contract.id);
  assert.deepEqual(
    cleanContractSession(JSON.parse(JSON.stringify(accepted))),
    accepted,
  );
  const done = finishContractGame(accepted, contract.game, "C");
  assert.deepEqual(done.completed, contract);
  assert.equal(done.state.accepted, null);
  assert.equal(done.state.board.contracts.length, 4);
  assert.ok(!done.state.board.contracts.some((c) => c.game === contract.game));
  assert.equal(
    finishContractGame(done.state, contract.game, "C").completed,
    null,
  );
});

test("declining replaces an offer and invalid save metadata is rejected", () => {
  const state = newContractSession(3);
  const first = state.board.contracts[0];
  const declined = declineContract(chooseContract(state, first.id), first.id);
  assert.equal(declined.accepted, null);
  assert.equal(declined.board.contracts.length, 4);
  assert.ok(!declined.board.contracts.some((c) => c.game === first.game));
  assert.equal(
    cleanContractSession({ board: { seed: 1, serial: 1, contracts: [] } }),
    undefined,
  );
});

test("all destinations have real city map landings and accepted offers survive a save reload", () => {
  for (const room of Object.values(CONTRACT_DESTINATIONS))
    assert.ok(VENUE_PLACES.some((place) => place.room === room));
  const session = newContractSession(2);
  const contracts = chooseContract(session, session.board.contracts[0].id);
  const saved = { ...createDefaultSave("Daze"), contracts };
  assert.deepEqual(loadSave(serializeSave(saved), "Daze").contracts, contracts);
});

test("rejects invalid board shapes, duplicate games, indices and grade goals", () => {
  const session = newContractSession(42);
  const board = session.board;
  for (const patch of [
    { seed: "bad" },
    { seed: Infinity },
    { serial: "bad" },
    { serial: 4.1 },
    { serial: 1 },
    { serial: 1e10 },
    { contracts: null },
    { contracts: [] },
  ])
    assert.equal(
      cleanContractSession({ ...session, board: { ...board, ...patch } }),
      undefined,
    );
  for (const row of [
    null,
    { ...board.contracts[0], goal: null },
    { ...board.contracts[0], game: "bad" },
    { ...board.contracts[0], id: 2 },
    { ...board.contracts[0], id: "wrong#1" },
    { ...board.contracts[0], id: board.contracts[0].game + "#-1" },
    { ...board.contracts[0], id: board.contracts[0].game + "#0.5" },
    { ...board.contracts[0], id: board.contracts[0].game + "#999" },
    { ...board.contracts[0], id: board.contracts[0].game + "#00" },
    { ...board.contracts[0], goal: { kind: "grade", grade: "C" } },
  ])
    assert.equal(
      cleanContractSession({
        ...session,
        board: { ...board, contracts: [row, ...board.contracts.slice(1)] },
      }),
      undefined,
    );
  assert.equal(
    cleanContractSession({
      ...session,
      board: {
        ...board,
        contracts: [board.contracts[1], ...board.contracts.slice(1)],
      },
    }),
    undefined,
  );
  assert.equal(cleanContractSession(null), undefined);
});

test("cleans derived terms, histories, and acceptance; stale claims do not complete", () => {
  const session = newContractSession(42);
  const first = session.board.contracts[0];
  const offered = {
    ...session,
    board: {
      ...session.board,
      contracts: [
        {
          ...first,
          goal: { kind: "grade", grade: "A" },
          xp: { amount: 999999 },
          text: "bad",
        },
        ...session.board.contracts.slice(1),
      ],
    },
    history: {
      [first.game]: { plays: 100000, best: "S" },
      bowling: { plays: -1 },
      runway: { plays: 0, best: "bad" },
    },
    accepted: "bad",
  };
  const cleaned = cleanContractSession(offered);
  assert.ok(cleaned);
  assert.equal(cleaned.accepted, null);
  assert.notEqual(cleaned.board.contracts[0].xp.amount, 999999);
  const active = chooseContract(cleaned, first.id);
  assert.equal(chooseContract(active, first.id), active);
  assert.equal(chooseContract(active, "missing"), active);
  assert.equal(declineContract(active, "missing"), active);
  assert.equal(
    declineContract(active, active.board.contracts[1].id).accepted,
    first.id,
  );
  assert.equal(finishContractGame(active, first.game, "C").completed, null);
  assert.equal(
    finishContractGame(active, first.game, "S", "stale").completed,
    null,
  );
  const done = finishContractGame(active, first.game, "S");
  assert.equal(done.completed?.id, first.id);
  assert.deepEqual(cleanContractSession(done.state), done.state);
});
