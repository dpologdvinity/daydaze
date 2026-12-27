// A restoration project cannot skip work, double award furniture, or spend twice.
import test from "node:test";
import assert from "node:assert/strict";
import { restoreFurniture, cleanRestoration } from "./restoration.ts";
import { createDefaultSave, loadSave, serializeSave } from "./core/save.ts";

test("buy, clean, sand and finish an antique with reload between stages", () => {
  const base = { ...createDefaultSave("Mango"), coins: 100 };
  const bought = restoreFurniture(base, "buy");
  assert.ok(bought);
  assert.equal(bought.coins, 75);
  assert.equal(restoreFurniture(bought, "buy"), null);
  assert.equal(restoreFurniture(bought, "walnut"), null);
  const cleaned = restoreFurniture(bought, "clean");
  assert.ok(cleaned);
  const sanded = restoreFurniture(
    loadSave(serializeSave(cleaned), "Mango"),
    "sand",
  );
  assert.ok(sanded);
  const finished = restoreFurniture(sanded, "walnut");
  assert.ok(finished);
  assert.equal(finished.stash["restored-walnut-table"], 1);
  assert.equal(finished.restoration?.stage, "finished");
  assert.equal(restoreFurniture(finished, "walnut"), null);
  assert.deepEqual(
    loadSave(serializeSave(finished), "Mango").restoration,
    finished.restoration,
  );
});

test("invalid, unaffordable and malformed restoration projects are rejected", () => {
  assert.equal(
    restoreFurniture({ ...createDefaultSave("Mango"), coins: 0 }, "buy"),
    null,
  );
  assert.equal(
    cleanRestoration({ stage: "finished", finish: "forged" }),
    undefined,
  );
  assert.equal(cleanRestoration(null), undefined);
});

test("natural oil and preexisting stash are preserved without bypassing the shop", () => {
  const save = {
    ...createDefaultSave("Mango"),
    restoration: { stage: "sanded" } as const,
    stash: { "restored-natural-table": 1 },
  };
  assert.deepEqual(restoreFurniture(save, "natural")?.stash, {
    "restored-natural-table": 2,
  });
  assert.equal(restoreFurniture(save, "clean"), null);
  for (const stage of ["worn", "cleaned", "sanded"] as const)
    assert.deepEqual(cleanRestoration({ stage }), { stage });
  assert.equal(cleanRestoration({ stage: "unknown" }), undefined);
});
