// Unit tests for scripts/probe.ts argument parsing and report formatting.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatComparison,
  formatReport,
  isCityQuery,
  normalizeQuery,
  parseProbeArgs,
  type ProbeResult,
} from "./probe.ts";

describe("probe arg parsing", () => {
  it("parses query with defaults", () => {
    const opts = parseProbeArgs(["room=city&at=-100,262"]);
    assert.deepEqual(opts, {
      query: "room=city&at=-100,262",
      port: 5195,
      comparePort: null,
      seconds: 20,
    });
  });

  it("strips leading ? or /? from query", () => {
    assert.equal(normalizeQuery("/?room=pulse"), "room=pulse");
    assert.equal(normalizeQuery("?room=city"), "room=city");
    assert.equal(normalizeQuery("room=city"), "room=city");
  });

  it("parses --port, --compare, and --seconds", () => {
    const opts = parseProbeArgs([
      "/?room=city&quality=low",
      "--port",
      "5173",
      "--compare",
      "5196",
      "--seconds",
      "10",
    ]);
    assert.deepEqual(opts, {
      query: "room=city&quality=low",
      port: 5173,
      comparePort: 5196,
      seconds: 10,
    });
  });

  it("rejects missing query or invalid port", () => {
    assert.throws(() => parseProbeArgs([]), /Missing <query>/);
    assert.throws(
      () => parseProbeArgs(["room=city", "--port", "70000"]),
      /--port must be <= 65535/,
    );
    assert.throws(
      () => parseProbeArgs(["room=city", "--seconds", "0"]),
      /--seconds must be a positive integer/,
    );
  });

  it("detects city queries", () => {
    assert.equal(isCityQuery("room=city&at=-100,262"), true);
    assert.equal(isCityQuery("room=pulse"), false);
  });
});

describe("probe arg errors", () => {
  it("requires a value after each value flag", () => {
    assert.throws(() => parseProbeArgs(["q", "--port"]), /--port requires/);
    assert.throws(
      () => parseProbeArgs(["q", "--compare"]),
      /--compare requires/,
    );
    assert.throws(
      () => parseProbeArgs(["q", "--seconds"]),
      /--seconds requires/,
    );
  });
  it("rejects bad flags, extra arguments, help and a missing query", () => {
    assert.throws(() => parseProbeArgs(["q", "--bogus"]), /Unknown flag/);
    assert.throws(() => parseProbeArgs(["a", "b"]), /Unexpected extra/);
    assert.throws(() => parseProbeArgs(["--help"]), /Usage|usage/i);
    assert.throws(() => parseProbeArgs(["-h"]), /Usage|usage/i);
    assert.throws(() => parseProbeArgs(["--"]), /Missing <query>/);
  });
  it("skips a bare -- and reads --compare and --seconds", () => {
    const o = parseProbeArgs([
      "--",
      "q",
      "--compare",
      "6000",
      "--seconds",
      "5",
    ]);
    assert.equal(o.comparePort, 6000);
    assert.equal(o.seconds, 5);
  });
});

describe("probe formatting", () => {
  const sample = (
    port: number,
    fps: number,
    triangles: number,
  ): ProbeResult => ({
    port,
    query: "room=city&quality=low",
    fps,
    calls: 120,
    triangles,
    programs: 18,
    geometries: 90,
    textures: 40,
    instanced: [{ name: "palm_tree", count: 24, triangles: 800, total: 19200 }],
    groups: [
      { name: "City", triangles: 50000, meshes: 40, skinned: 2, textured: 15 },
    ],
  });

  it("formats single-server report with instanced and group lines", () => {
    const out = formatReport(sample(5195, 4.3, 66000));
    assert.match(out, /fps:\s+4\.30/);
    assert.match(out, /palm_tree: 24 x 800 = 19200/);
    assert.match(out, /City: 50000 tris \(40 meshes, 2 skinned, 15 textured\)/);
  });

  it("formats comparison columns with deltas", () => {
    const out = formatComparison(
      sample(5195, 4.3, 66000),
      sample(5196, 0.38, 2900000),
    );
    assert.match(out, /:5195\s+:5196\s+Delta/);
    assert.match(out, /\+3\.92/);
    assert.match(out, /-2834000/);
  });
});

describe("probe formatting of empty lists", () => {
  it("prints (none) when there are no instanced meshes or groups", () => {
    const out = formatReport({
      port: 5195,
      query: "room=pulse",
      fps: 60,
      calls: 1,
      triangles: 2,
      programs: 3,
      geometries: 4,
      textures: 5,
      instanced: [],
      groups: [],
    });
    assert.equal(out.match(/\(none\)/g)?.length, 2);
  });
});
