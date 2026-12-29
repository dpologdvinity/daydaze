// Espresso Lab barista audio: cue mapping, preload, Opus file and cleanup.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { ESPRESSO } from "../game/venues/dining/barista.ts";
import { CREDITS } from "../game/core/credits.ts";
import { soundsFor } from "./ambience.ts";
import {
  createEspressoAudioController,
  ESPRESSO_START_CUE,
  espressoIngredientCue,
  espressoServeCue,
} from "./espressoSound.ts";
import type { SoundPlayback } from "./soundFiles.ts";
import type { OneShotId } from "./soundIds.ts";

test("every Espresso Lab ingredient maps to a shipped cue", () => {
  for (const ingredient of ESPRESSO.ingredients) {
    const cue = espressoIngredientCue(ingredient.id);
    assert.ok(cue, `missing cue for ${ingredient.id}`);
    assert.ok(cue.gain > 0 && cue.gain <= 1, ingredient.id);
    assert.ok(
      existsSync(new URL(`../../public/audio/${cue.id}.ogg`, import.meta.url)),
      `missing file for ${cue.id}`,
    );
  }
  assert.equal(espressoIngredientCue("unknown"), null);
  assert.equal(ESPRESSO_START_CUE.id, "craft-ceramic");
  assert.deepEqual(espressoServeCue({ right: true, over: false }), {
    id: "craft-ceramic",
    gain: 0.6,
  });
  assert.deepEqual(espressoServeCue({ right: false, over: false }), {
    id: "espresso-clink",
    gain: 0.4,
  });
  assert.deepEqual(espressoServeCue({ right: true, over: true }), {
    id: "shop-checkout",
    gain: 0.65,
  });
});

test("espresso-clink ships as mono Opus with CC0 credit and room preload", () => {
  const bytes = readFileSync(
    new URL("../../public/audio/espresso-clink.ogg", import.meta.url),
  );
  assert.equal(bytes.toString("ascii", 0, 4), "OggS");
  const header = 27 + bytes[26];
  assert.equal(bytes.toString("ascii", header, header + 8), "OpusHead");
  assert.equal(bytes[header + 9], 1); // mono

  const audioCredits =
    CREDITS.find((group) => group.title === "Audio")?.entries ?? [];
  const credit = audioCredits.find((entry) =>
    entry.url.endsWith("/sounds/119839/"),
  );
  assert.equal(credit?.license, "CC0 1.0");
  assert.equal(credit?.author, "kbnevel");

  const preloaded = soundsFor("espresso-lab");
  for (const id of [
    "espresso-clink",
    "street-coffee",
    "street-ice",
    "street-pour",
    "craft-ceramic",
    "shop-checkout",
  ] satisfies readonly OneShotId[]) {
    assert.ok(preloaded.includes(id), `expected ${id} preloaded`);
  }
  assert.equal(soundsFor("apartment").includes("espresso-clink"), false);
});

test("espresso audio controller stops active cues on empty, serve, leave, and close", async () => {
  const stops: string[] = [];
  const calls: { id: OneShotId; gain: () => number }[] = [];
  const pending: { resolve: ((p: SoundPlayback | undefined) => void) | null } =
    { resolve: null };

  const controller = createEspressoAudioController((id, gain) => {
    const readGain = typeof gain === "function" ? gain : () => gain;
    calls.push({ id, gain: readGain });
    if (id === "street-pour") {
      return new Promise((resolve) => {
        pending.resolve = resolve;
      });
    }
    return Promise.resolve({
      setGain: () => undefined,
      stop: () => stops.push(id),
    });
  });

  controller.onAdd("espresso");
  await Promise.resolve();
  assert.equal(calls[0]?.id, "street-coffee");
  assert.ok((calls[0]?.gain() ?? 0) > 0);

  // Dumping the cup stops the active steam cue.
  controller.onEmpty();
  assert.deepEqual(stops, ["street-coffee"]);

  // A clip still decoding when the panel closes gets muted and stopped on arrival.
  controller.onAdd("caramel");
  controller.stop();
  assert.equal(calls[1]?.gain(), 0);
  pending.resolve?.({
    setGain: () => undefined,
    stop: () => stops.push("street-pour"),
  });
  await Promise.resolve();
  assert.deepEqual(stops, ["street-coffee", "street-pour"]);

  // Serving replaces any active cue and leaving stops the serve cue.
  controller.onAdd("ice");
  await Promise.resolve();
  controller.onServe({ right: true, over: false });
  await Promise.resolve();
  assert.ok(stops.includes("street-ice"));
  controller.onLeave();
  assert.ok(stops.includes("craft-ceramic"));
});
