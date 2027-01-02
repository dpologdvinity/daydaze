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
