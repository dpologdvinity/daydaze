// Tests for pure infection-distance readout helpers (dev panel).
import assert from "node:assert/strict";
import test from "node:test";
import {
  COUGH_MAX_DIST,
  SNEEZE_MAX_DIST,
  coughInfectionChance,
  sneezeInfectionChance,
} from "./cold.ts";
import {
  formatReachPct,
  measureColdReach,
  measureColdReachInto,
  type ReachEntry,
} from "./coldReach.ts";

test("measureColdReach computes directional outgoing and incoming chances", () => {
  const player = { x: 0, z: 0, yaw: 0, masked: false };
  const chars = [
    // Directly ahead facing back at player: both directions active.
    { id: "face", x: 0, z: 1.2, yaw: Math.PI, sick: true },
    // Directly ahead facing away: player->npc active, npc->player is 0.
    { id: "away", x: 0, z: 1.2, yaw: 0, sick: false },
    // Far beyond default 12m cutoff.
    { id: "far", x: 0, z: 15, yaw: Math.PI, sick: true },
    // Invalid position skipped.
    { id: "nan", x: Number.NaN, z: 0, yaw: 0 },
  ];
  const res = measureColdReach(player, chars, { avoidRadius: 1.8 });
  assert.equal(res.length, 2);
  // Tie-break by id: "away" < "face".
  assert.equal(res[0].id, "away");
  assert.equal(res[0].inSneeze, 0);
  assert.equal(res[0].inCough, 0);
  assert.ok(res[0].outSneeze > 0);
  assert.ok(res[0].outCough > 0);
  assert.equal(res[0].inAvoidRadius, true);

  assert.equal(res[1].id, "face");
  assert.equal(res[1].sick, true);
  assert.equal(res[1].inSneezeRange, true);
  assert.equal(res[1].inCoughRange, true);
  assert.equal(
    res[1].outSneeze,
    sneezeInfectionChance({
      fromPos: [0, 0],
      fromYaw: 0,
      toPos: [0, 1.2],
      targetMasked: false,
      sneezerMasked: false,
      indoor: false,
    }),
  );
  assert.equal(
    res[1].inCough,
    coughInfectionChance({
      fromPos: [0, 1.2],
      fromYaw: Math.PI,
      toPos: [0, 0],
      targetMasked: false,
      sneezerMasked: false,
      indoor: false,
    }),
  );
});

test("measureColdReach respects masks, missing yaw, range flags, and limit", () => {
  const player = { x: 0, z: 0, yaw: 0, masked: true };
  const res = measureColdReach(
    player,
    [
      { id: "noYaw", x: 0, z: COUGH_MAX_DIST + 0.3 },
      { id: "outer", x: 0, z: SNEEZE_MAX_DIST + 0.4, yaw: Math.PI },
      { id: "third", x: 0, z: 4.0, yaw: Math.PI },
    ],
    { limit: 2, indoor: true },
  );
  assert.equal(res.length, 2);
  assert.equal(res[0].id, "noYaw");
  assert.equal(res[0].yaw, undefined);
  assert.equal(res[0].inSneeze, null);
  assert.equal(res[0].inCough, null);
  assert.equal(res[0].outSneeze, 0);
  assert.equal(res[0].inSneezeRange, true);
  assert.equal(res[0].inCoughRange, false);

  assert.equal(res[1].id, "outer");
  assert.equal(res[1].inSneezeRange, false);
  assert.equal(res[1].inSneeze, 0);
});

test("formatReachPct formats null, zero, and positive values", () => {
  assert.equal(formatReachPct(null), "?");
  assert.equal(formatReachPct(0), "0%");
  assert.equal(formatReachPct(-0.1), "0%");
  assert.equal(formatReachPct(0.284), "28%");
  assert.equal(formatReachPct(1), "100%");
});

test("measureColdReachInto reuses slots, handles limit 0, and inserts sorted", () => {
  const player = { x: 0, z: 0, yaw: 0, masked: false };
  const chars = [
    { id: "c", x: 0, z: 5, yaw: Math.PI },
    { id: "b", x: 0, z: 2, yaw: Math.PI },
    { id: "a", x: 0, z: 2, yaw: Math.PI },
    { id: "d", x: 0, z: 1, yaw: Math.PI },
  ];
  const out: ReachEntry[] = [];
  assert.equal(measureColdReachInto(player, chars, out, { limit: 0 }), 0);
  assert.equal(out.length, 0);

  const count = measureColdReachInto(player, chars, out, { limit: 3 });
  assert.equal(count, 3);
  assert.deepEqual(
    out.map((e) => e.id),
    ["d", "a", "b"],
  );
  // Second call reuses existing array length cleanly.
  const firstSlot = out[0];
  const count2 = measureColdReachInto(player, [chars[0]], out, { limit: 3 });
  assert.equal(count2, 1);
  assert.equal(out.length, 1);
  assert.equal(out[0], firstSlot);
  assert.equal(out[0].id, "c");
});
