// Tests for scripts/shots/pr-shot-request.ts: reading the opt-in "Shots:" and "Recording:" lines from a PR description.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  MAX_REQUESTED_SHOTS,
  parseRecordingRequest,
  parseShotRequest,
} from "./pr-shot-request.ts";

test("no Shots line, an empty one or none means no capture", () => {
  assert.deepEqual(parseShotRequest(""), { mode: "none", rejected: [] });
  assert.deepEqual(parseShotRequest("Fixes a typo.\n\nCloses #3"), {
    mode: "none",
    rejected: [],
  });
  assert.deepEqual(parseShotRequest("Shots:"), { mode: "none", rejected: [] });
  assert.deepEqual(parseShotRequest("Shots: none"), {
    mode: "none",
    rejected: [],
  });
  assert.deepEqual(parseShotRequest("shots: NONE  "), {
    mode: "none",
    rejected: [],
  });
});

test("auto keeps the file-based selection", () => {
  assert.deepEqual(parseShotRequest("What\n\nShots: auto\n"), {
    mode: "auto",
    rejected: [],
  });
  assert.deepEqual(parseShotRequest("  SHOTS:  Auto"), {
    mode: "auto",
    rejected: [],
  });
});

test("a list of registry names and raw queries is kept in order", () => {
  assert.deepEqual(
    parseShotRequest(
      "Shots: city-day museum-donations room=city&at=10,5&turn=4 spot=galleria&view=full",
    ),
    {
      mode: "list",
      shots: [
        "city-day",
        "museum-donations",
        "room=city&at=10,5&turn=4",
        "spot=galleria&view=full",
      ],
      rejected: [],
    },
  );
});

test("the last Shots line wins, so an added request beats the template's none", () => {
  assert.deepEqual(
    parseShotRequest("Shots: none\n\nShots: city-day city-day"),
    {
      mode: "list",
      shots: ["city-day"],
      rejected: [],
    },
  );
  assert.deepEqual(parseShotRequest("Shots: tour\nShots: none"), {
    mode: "none",
    rejected: [],
  });
});

test("URL-encoded raw queries are allowed", () => {
  assert.deepEqual(parseShotRequest("Shots: room=city&name=Ate%20Rosa+x"), {
    mode: "list",
    shots: ["room=city&name=Ate%20Rosa+x"],
    rejected: [],
  });
});

test("unsafe tokens are rejected, never passed on", () => {
  const r = parseShotRequest(
    "Shots: city-day $(rm -rf /) `id` a;b ../x " + "x".repeat(121),
  );
  assert.deepEqual(r, {
    mode: "list",
    shots: ["city-day"],
    rejected: ["$(rm", "-rf", "/)", "`id`", "a;b", "../x", "x".repeat(121)],
  });
  assert.deepEqual(parseShotRequest("Shots: ;;"), {
    mode: "none",
    rejected: [";;"],
  });
});

test("a long list is capped", () => {
  const names = Array.from(
    { length: MAX_REQUESTED_SHOTS + 3 },
    (_, i) => `s${i}`,
  );
  const r = parseShotRequest(`Shots: ${names.join(" ")}`);
  assert.equal(r.mode, "list");
  assert.deepEqual(
    r.mode === "list" && r.shots,
    names.slice(0, MAX_REQUESTED_SHOTS),
  );
  assert.deepEqual(r.rejected, names.slice(MAX_REQUESTED_SHOTS));
});

test("a Shots line inside a code fence or HTML comment is ignored", () => {
  assert.deepEqual(
    parseShotRequest("```\nShots: city-day\n```\n<!-- Shots: tour -->"),
    { mode: "none", rejected: [] },
  );
});

test("the CLI prints the request from PR_BODY and reports rejected tokens", () => {
  const run = (body: string) =>
    spawnSync(
      process.execPath,
      [
        "--experimental-strip-types",
        resolve("scripts/shots/pr-shot-request.ts"),
      ],
      { env: { ...process.env, PR_BODY: body }, encoding: "utf8" },
    );
  assert.equal(run("Shots: auto").stdout, "auto\n");
  assert.equal(run("Shots: city-day tour").stdout, "city-day tour\n");
  assert.equal(run("no line").stdout, "\n");
  // a rejected token fails the selection, so the author sees it on the PR
  const bad = run("Shots: city-day a;b");
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, "");
  assert.match(bad.stderr, /Rejected unsafe or extra shots: a;b/);
  assert.equal(run("Shots: city-day").status, 0);
  assert.equal(
    spawnSync(
      process.execPath,
      [
        "--experimental-strip-types",
        resolve("scripts/shots/pr-shot-request.ts"),
      ],
      { env: { PATH: process.env.PATH ?? "" }, encoding: "utf8" },
    ).stdout,
    "\n",
  );
});

test("an unclosed comment or fence hides everything after it", () => {
  assert.deepEqual(parseShotRequest("<!-- note\nShots: tour"), {
    mode: "none",
    rejected: [],
  });
  assert.deepEqual(parseShotRequest("```\nShots: tour"), {
    mode: "none",
    rejected: [],
  });
  assert.deepEqual(parseShotRequest("Shots: city-day\n<!-- trailing"), {
    mode: "list",
    shots: ["city-day"],
    rejected: [],
  });
});

const NO_RECORDING = { scene: "", game: "", rejected: [] };

test("no Recording line, an empty one or none means no clip", () => {
  assert.deepEqual(parseRecordingRequest(""), NO_RECORDING);
  assert.deepEqual(parseRecordingRequest("Shots: auto"), NO_RECORDING);
  assert.deepEqual(parseRecordingRequest("Recording:"), NO_RECORDING);
  assert.deepEqual(parseRecordingRequest("recording: NONE "), NO_RECORDING);
});

test("a Recording line names a scene's URL flags or a minigame", () => {
  assert.deepEqual(parseRecordingRequest("Recording: room=karaoke"), {
    scene: "room=karaoke",
    game: "",
    rejected: [],
  });
  assert.deepEqual(
    parseRecordingRequest("  RECORDING: room=plaza&time=23:00"),
    { scene: "room=plaza&time=23:00", game: "", rejected: [] },
  );
  assert.deepEqual(parseRecordingRequest("Recording: game=trivia"), {
    scene: "",
    game: "trivia",
    rejected: [],
  });
});

test("the last Recording line wins and hidden ones are ignored", () => {
  assert.deepEqual(
    parseRecordingRequest("Recording: none\nRecording: room=karaoke"),
    { scene: "room=karaoke", game: "", rejected: [] },
  );
  assert.deepEqual(
    parseRecordingRequest("```\nRecording: room=x\n```\n<!-- Recording: y -->"),
    NO_RECORDING,
  );
});

test("an unsafe, repeated or malformed Recording is rejected whole", () => {
  for (const value of [
    "a;b",
    "../x",
    "room=a room=b",
    "game=Trivia",
    "game=a/b",
    "game=",
    "-x",
  ])
    assert.deepEqual(parseRecordingRequest(`Recording: ${value}`), {
      scene: "",
      game: "",
      rejected: [value],
    });
});

test("the CLI's recording form prints output lines and rejects bad tokens", () => {
  const run = (body: string) =>
    spawnSync(
      process.execPath,
      [
        "--experimental-strip-types",
        resolve("scripts/shots/pr-shot-request.ts"),
        "recording",
      ],
      { env: { ...process.env, PR_BODY: body }, encoding: "utf8" },
    );
  assert.equal(run("Recording: room=karaoke").stdout, "scene=room=karaoke\n");
  assert.equal(run("Recording: game=trivia").stdout, "game=trivia\n");
  assert.equal(run("Shots: auto").stdout, "");
  const bad = run("Recording: a;b");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Rejected unsafe or extra recording: a;b/);
  assert.match(bad.stderr, /Fix the Recording: line/);
});
