// Tests for museum physical sound cues: shipped Ogg files, quiet gallery
// gains, cooldown gating, locked-bus non-suppression, preload wiring, and
// keeping static exhibit browsing / unmount silent.
import { describe, before, after, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFileSync } from "node:fs";
import { installDom } from "../../../test-dom.ts";
import {
  MUSEUM_CUE_COOLDOWN_MS,
  MUSEUM_CUE_CONFIG,
  MUSEUM_SOUND_IDS,
  createMuseumSoundPlayer,
  preloadMuseumSounds,
  type MuseumCue,
  type MuseumSoundId,
} from "./museumAudio.ts";
import { look, tour } from "./tour.ts";

test("all museum sound ids have encoded Ogg files in public/audio", () => {
  for (const id of MUSEUM_SOUND_IDS) {
    assert.ok(
      existsSync(
        new URL(`../../../../../public/audio/${id}.ogg`, import.meta.url),
      ),
      `missing public/audio/${id}.ogg`,
    );
  }
});

test("every museum cue uses a shipped id and quiet gallery gain", () => {
  const allowed = new Set<string>(MUSEUM_SOUND_IDS);
  for (const [cue, cfg] of Object.entries(MUSEUM_CUE_CONFIG)) {
    assert.ok(allowed.has(cfg.id), `${cue} uses unmapped id ${cfg.id}`);
    assert.ok(
      cfg.gain > 0 && cfg.gain <= 0.5,
      `${cue} gain ${cfg.gain} should stay within quiet museum bounds (0..0.5]`,
    );
    assert.ok(cfg.rate > 0.5 && cfg.rate < 1.5, `${cue} rate out of range`);
  }
});

test("cooldown suppresses rapid repeats of the same cue but allows other cues", () => {
  let time = 1000;
  const calls: { cue: MuseumSoundId; gain: number; rate: number }[] = [];
  const player = createMuseumSoundPlayer(
    (id, gain, rate) => {
      calls.push({ cue: id, gain, rate });
      return true;
    },
    () => time,
  );

  assert.equal(player.play("plaque"), true);
  assert.equal(player.play("plaque"), false);
  assert.equal(player.play("step"), true);
  assert.equal(player.play("note-collect"), true);

  time += MUSEUM_CUE_COOLDOWN_MS - 1;
  assert.equal(player.play("plaque"), false);

  time += 1;
  assert.equal(player.play("plaque"), true);
  assert.equal(calls.length, 4);
  assert.equal(calls[0].cue, "vending-button");
  assert.equal(calls[1].cue, "apartment-switch");
  assert.equal(calls[2].cue, "craft-paper");
  assert.equal(calls[3].cue, "vending-button");
});

test("a muted or locked SFX bus does not consume the cooldown window", () => {
  let unlocked = false;
  const calls: MuseumSoundId[] = [];
  const player = createMuseumSoundPlayer(
    (id) => {
      if (!unlocked) return false;
      calls.push(id);
      return true;
    },
    () => 500,
  );

  assert.equal(player.play("notebook-open"), false);
  unlocked = true;
  assert.equal(player.play("notebook-open"), true);
  assert.deepEqual(calls, ["craft-paper"]);
});

test("reset clears active cooldowns", () => {
  const player = createMuseumSoundPlayer(
    () => true,
    () => 0,
  );
  const cue: MuseumCue = "close";
  assert.equal(player.play(cue), true);
  assert.equal(player.play(cue), false);
  player.reset();
  assert.equal(player.play(cue), true);
});

test("preloadMuseumSounds forwards the shipped museum cue list", () => {
  let seen: readonly string[] = [];
  preloadMuseumSounds((ids) => {
    seen = ids;
  });
  assert.deepEqual(seen, MUSEUM_SOUND_IDS);
});

test("museum donation reward and museum-donation clip remain intact", () => {
  const hook = readFileSync(
    new URL("./useMuseumDonations.ts", import.meta.url),
    "utf8",
  );
  const panel = readFileSync(
    new URL("./DonationsPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(hook, /payHobbyMilestones\(donated\)/);
  assert.match(hook, /playSoundFile\("museum-donation"/);
  assert.match(panel, /preloadSounds\(\["museum-donation"\]\)/);
});

describe("museum panels keep static browsing quiet", () => {
  let restore: () => void;
  before(() => {
    restore = installDom();
  });
  after(() => {
    restore();
  });

  test("ExhibitsPanel mounts and unmounts quietly and clears focus on unmount", async () => {
    const { createElement } = await import("react");
    const { render, cleanup } = await import("@testing-library/react");
    const { ExhibitsPanel } = await import("./ExhibitsPanel.tsx");

    look(0);
    const view = render(createElement(ExhibitsPanel));
    assert.ok(view.getByRole("button", { name: "Previous" }));
    assert.ok(view.getByRole("button", { name: "Next" }));
    assert.ok(view.getByRole("button", { name: "Back to the hall" }));
    view.unmount();
    // useEndOnUnmount runs in a microtask so StrictMode remounts don't cancel focus
    await Promise.resolve();
    assert.equal(tour.get().focus, null);
    cleanup();
  });

  test("ExhibitsPanel list mounts quietly without errors", async () => {
    const { createElement } = await import("react");
    const { render, cleanup } = await import("@testing-library/react");
    const { ExhibitsPanel } = await import("./ExhibitsPanel.tsx");

    look(null);
    const exhibits = render(createElement(ExhibitsPanel));
    assert.ok(exhibits.getByText("Eight exhibits on Filipino life and craft."));
    exhibits.unmount();
    await Promise.resolve();
    cleanup();
  });

  test("TrailPanel and Museum wire cues only to active user controls", () => {
    const trail = readFileSync(
      new URL("./TrailPanel.tsx", import.meta.url),
      "utf8",
    );
    const scene = readFileSync(
      new URL("../Museum.tsx", import.meta.url),
      "utf8",
    );
    const exhibits = readFileSync(
      new URL("./ExhibitsPanel.tsx", import.meta.url),
      "utf8",
    );
    const display = readFileSync(
      new URL("./DonationDisplay.tsx", import.meta.url),
      "utf8",
    );

    assert.match(trail, /playMuseumCue\("notebook-open"\)/);
    assert.match(trail, /playMuseumCue\("notebook-close"\)/);
    assert.match(trail, /playMuseumCue\("trail-start"\)/);
    assert.match(trail, /playMuseumCue\("note-collect"\)/);
    assert.match(exhibits, /playMuseumCue\("plaque"\)/);
    assert.match(exhibits, /playMuseumCue\("step"\)/);
    assert.match(exhibits, /playMuseumCue\("close"\)/);
    assert.match(
      scene,
      /if \(tour\.get\(\)\.focus !== i\) playMuseumCue\("plaque"\)/,
    );
    assert.doesNotMatch(display, /playMuseumCue|playSoundFile|playCachedSound/);
  });
});
