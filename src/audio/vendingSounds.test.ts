// Vending sound player: verifies all packaged Ogg Opus cues, cooldown gating,
// accepted purchase sequencing, and timer cleanup on unmount.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { VENDING_SOUND_IDS } from "./soundIds.ts";
import {
  VENDING_COOLDOWN_MS,
  VENDING_DISPENSE_DELAY_MS,
  createVendingSoundPlayer,
} from "./vendingSounds.ts";

test("all vending audio cues are packaged as Ogg Opus files", () => {
  for (const id of VENDING_SOUND_IDS) {
    assert.ok(
      existsSync(new URL(`../../public/audio/${id}.ogg`, import.meta.url)),
      `missing public/audio/${id}.ogg`,
    );
  }
});

test("rapid repeats respect per-cue cooldowns", () => {
  let time = 1000;
  const played: { id: string; gain: number }[] = [];
  const player = createVendingSoundPlayer({
    play: (id, gain) => played.push({ id, gain }),
    now: () => time,
  });

  assert.equal(player.play("button"), true);
  assert.equal(player.play("button"), false);
  time += VENDING_COOLDOWN_MS.button - 1;
  assert.equal(player.play("button"), false);
  time += 1;
  assert.equal(player.play("button"), true);

  assert.equal(player.play("error"), true);
  assert.equal(player.play("error"), false);
  time += VENDING_COOLDOWN_MS.error;
  assert.equal(player.play("error"), true);

  assert.deepEqual(
    played.map((c) => c.id),
    ["vending-button", "vending-button", "vending-error", "vending-error"],
  );
});

test("accepted purchase plays payment immediately then dispense clunk after delay", () => {
  let time = 0;
  const played: string[] = [];
  const scheduled: { fn: () => void; ms: number; cleared: boolean }[] = [];
  const player = createVendingSoundPlayer({
    play: (id) => played.push(id),
    now: () => time,
    schedule: (fn, ms) => {
      const entry = { fn, ms, cleared: false };
      scheduled.push(entry);
      return () => {
        entry.cleared = true;
      };
    },
  });

  player.purchase();
  assert.deepEqual(played, ["vending-payment"]);
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0]?.ms, VENDING_DISPENSE_DELAY_MS);

  // Rapid repeat during payment cooldown must not queue another dispense timer.
  player.purchase();
  assert.deepEqual(played, ["vending-payment"]);
  assert.equal(scheduled.length, 1);

  time += VENDING_DISPENSE_DELAY_MS;
  scheduled[0]?.fn();
  assert.deepEqual(played, ["vending-payment", "vending-dispense"]);

  // Advance past payment cooldown so a fresh purchase plays and can be canceled.
  time += VENDING_COOLDOWN_MS.payment;
  player.purchase();
  assert.equal(scheduled.length, 2);
  player.cancel();
  assert.equal(scheduled[1]?.cleared, true);
});
