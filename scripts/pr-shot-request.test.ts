// Tests for scripts/pr-shot-request.ts: reading the opt-in "Shots:" line from a PR description.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { test } from "node:test";
import { MAX_REQUESTED_SHOTS, parseShotRequest } from "./pr-shot-request.ts";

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

test("only the first Shots line counts, and duplicates collapse", () => {
  assert.deepEqual(parseShotRequest("Shots: tour tour\nShots: city-day"), {
    mode: "list",
    shots: ["tour"],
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
      ["--experimental-strip-types", resolve("scripts/pr-shot-request.ts")],
      { env: { ...process.env, PR_BODY: body }, encoding: "utf8" },
    );
  assert.equal(run("Shots: auto").stdout, "auto\n");
  assert.equal(run("Shots: city-day tour").stdout, "city-day tour\n");
  assert.equal(run("no line").stdout, "\n");
  const bad = run("Shots: city-day a;b");
  assert.equal(bad.stdout, "city-day\n");
  assert.match(bad.stderr, /Ignored unsafe or extra shots: a;b/);
  assert.equal(
    spawnSync(
      process.execPath,
      ["--experimental-strip-types", resolve("scripts/pr-shot-request.ts")],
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
