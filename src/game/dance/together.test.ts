// Emotes together: each has its own move kept out of the solo picker, piggyback
// roles play their own moves, and the follower faces the leader.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setActiveTier } from "../core/age.ts";
import { decodeAction, encodeAction } from "../social/peerAction.ts";
import { danceMove, eyesShut, PICKER_DANCE_MOVES } from "./moves.ts";
import {
  availableTogether,
  followSpot,
  liftOf,
  mirrored,
  parsePairMessage,
  roleMove,
  TOGETHER,
  togetherAllowed,
} from "./together.ts";
import { must } from "../core/typed.ts";

const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test("every emote together has its own move, kept out of the solo picker", () => {
  for (const e of TOGETHER)
    for (const move of [e.move, e.follow ?? e.move]) {
      assert.equal(danceMove(move).id, move);
      if (move !== "slow-dance")
        assert.ok(!PICKER_DANCE_MOVES.some((m) => m.id === move), e.id);
    }
});

test("a piggyback rider climbs on the leader's back, facing the same way", () => {
  const e = must(TOGETHER.find((x) => x.id === "piggyback"));
  const spot = followSpot("piggyback", [2, 3], 0);
  // yaw 0 faces +z: behind is -z
  assert.ok(close(spot.at[0], 2) && close(spot.at[1], 3 - e.gap));
  assert.ok(close(spot.yaw, 0));
  assert.ok(liftOf("piggyback") > 0.1);
});

test("the piggyback roles play their own moves; the others mirror one", () => {
  assert.equal(roleMove("piggyback", "lead"), "piggyback-carry");
  assert.equal(roleMove("piggyback", "follow"), "piggyback-ride");
  assert.equal(mirrored("piggyback"), false);
  assert.equal(roleMove("hug", "follow"), "hug");
  assert.equal(mirrored("hug"), true);
  assert.equal(liftOf("hug"), 0);
});

test("a piggyback rider's action code carries the riding move", () => {
  const ride = decodeAction("pair:piggyback:f");
  assert.equal(ride.dance, "piggyback-ride");
  assert.deepEqual(ride.pair, { emote: "piggyback", role: "follow" });
  assert.equal(decodeAction("pair:piggyback:l").dance, "piggyback-carry");
});

test("the follower faces the leader, gap meters in front", () => {
  const hug = must(TOGETHER.find((e) => e.id === "hug"));
  const spot = followSpot("hug", [2, 3], 0);
  // yaw 0 faces +z
  assert.ok(close(spot.at[0], 2) && close(spot.at[1], 3 + hug.gap));
  assert.ok(close(spot.yaw, Math.PI));
});

test("dolls face to face never stand inside each other", () => {
  // the doll's chest sits 0.21 m ahead of its origin (measured in the doll
  // lab's together shot), so two chests touch at 0.42 m
  for (const e of TOGETHER)
    if (!e.side && !e.behind) assert.ok(e.gap >= 0.42, e.id);
});

test("holding hands puts the follower at the leader's side, facing the same way", () => {
  const e = must(TOGETHER.find((x) => x.id === "hold-hands"));
  const spot = followSpot("hold-hands", [0, 0], Math.PI / 2);
  assert.ok(close(Math.hypot(...spot.at), e.gap));
  assert.ok(close(spot.yaw, Math.PI / 2));
  // facing +x, the follower stands on the right: +z
  assert.ok(spot.at[1] > 0);
});

test("pair messages over the game relay are validated", () => {
  const parse = (v: unknown) => parsePairMessage(JSON.stringify(v));
  assert.deepEqual(parse({ k: "pair-invite", e: "hug" }), {
    k: "pair-invite",
    e: "hug",
  });
  assert.deepEqual(parse({ k: "pair-accept", e: "slow-dance" }), {
    k: "pair-accept",
    e: "slow-dance",
  });
  assert.deepEqual(parse({ k: "pair-stop" }), { k: "pair-stop" });
  assert.equal(parse({ k: "pair-invite", e: "tango" }), null);
  assert.equal(parse({ k: "invite", seed: 4 }), null);
  assert.equal(parse("hug"), null);
  assert.equal(parse(null), null);
  assert.equal(parsePairMessage("{not json"), null);
  assert.equal(
    parsePairMessage(`{"k":"pair-stop","x":"${"a".repeat(300)}"}`),
    null,
  );
});

test("an emote together rides the action code, buzz and all", () => {
  // the adult tier, so the 18+ joint pass decodes too
  setActiveTier("adult");
  for (const e of TOGETHER)
    for (const role of ["lead", "follow"] as const) {
      const code = encodeAction("dance", "groove", undefined, undefined, 3, {
        emote: e.id,
        role,
      });
      assert.ok(code.length <= 24, code);
      const got = decodeAction(code);
      assert.deepEqual(got.pair, { emote: e.id, role });
      assert.equal(got.mood, "dance");
      // each side's own move: the lead's, or a piggyback rider's
      assert.equal(got.dance, roleMove(e.id, role));
      assert.equal(got.buzz, 3);
    }
  assert.equal(decodeAction("pair:tango:l").pair, undefined);
  setActiveTier("teen");
});

test("the kisses face each other unmirrored, so heads tilt opposite ways", () => {
  for (const id of ["cheek-kiss", "kiss", "forehead-kiss"] as const) {
    const e = must(TOGETHER.find((x) => x.id === id));
    // a mirrored follow tilts its head the same way the lead does, nose into nose
    assert.equal(mirrored(id), false, id);
    assert.equal(roleMove(id, "lead"), roleMove(id, "follow"), id);
    assert.equal(liftOf(id), 0, id);
    const spot = followSpot(id, [0, 0], 0);
    assert.ok(close(spot.at[1], e.gap) && close(spot.yaw, Math.PI), id);
    // close enough for lips to meet, never inside each other
    assert.ok(e.gap > 0.6 && e.gap < 1, id);
  }
});

test("a kiss runs on the pair clock, eyes closed while the lips meet", () => {
  for (const id of ["cheek-kiss", "kiss", "forehead-kiss"] as const) {
    const move = danceMove(roleMove(id, "lead"));
    // both partners at the same moment of it, on any screen
    assert.equal(move.synced, true, id);
    const shut = must(move.shut);
    assert.ok(shut[0] > 0 && shut[1] < move.period, id);
    assert.equal(eyesShut(move, (shut[0] + shut[1]) / 2), true, id);
    assert.equal(eyesShut(move, shut[1] + 0.2), false, id);
    // a loop later: the same moment
    assert.equal(eyesShut(move, move.period + shut[0] + 0.05), true, id);
  }
  // the lips kiss holds about a second and a half
  const kiss = must(danceMove("kiss").shut);
  assert.ok(kiss[1] - kiss[0] >= 1.4 && kiss[1] - kiss[0] <= 1.8);
  assert.equal(eyesShut(danceMove("hug"), 1), false);
});

test("pass the joint is 18+ and Green Haze only", () => {
  const ids = (tier: "teen" | "adult", room: "green-haze" | "city") =>
    availableTogether(tier, room).map((e) => e.id);
  assert.ok(ids("adult", "green-haze").includes("pass-joint"));
  assert.ok(!ids("teen", "green-haze").includes("pass-joint"));
  assert.ok(!ids("adult", "city").includes("pass-joint"));
  // the hugs and kisses stay everywhere
  assert.ok(ids("teen", "city").includes("hug"));
  // an invite to it is refused at 13+, wherever it came from
  assert.equal(togetherAllowed("pass-joint", "teen"), false);
  assert.equal(togetherAllowed("pass-joint", "adult"), true);
  assert.equal(togetherAllowed("hug", "teen"), true);
  assert.ok(parsePairMessage('{"k":"pair-invite","e":"pass-joint"}'));
});

test("the joint goes from the lead's right hand to the follow's left, side by side", () => {
  assert.equal(roleMove("pass-joint", "lead"), "pass-joint");
  assert.equal(roleMove("pass-joint", "follow"), "take-joint");
  assert.equal(mirrored("pass-joint"), false);
  // yaw 0 faces +z: the follow stands on the lead's right (-x), facing the same way
  const spot = followSpot("pass-joint", [0, 0], 0);
  assert.ok(spot.at[0] < -0.5 && close(spot.at[1], 0) && close(spot.yaw, 0));
  const pass = danceMove("pass-joint");
  const take = danceMove("take-joint");
  // one clock, one length: the take lands as the hand comes out
  assert.equal(pass.synced, true);
  assert.equal(take.synced, true);
  assert.equal(pass.period, take.period);
  // each draws on it eyes closed, one after the other
  const [a, b] = [must(pass.shut), must(take.shut)];
  assert.ok(a[1] <= b[0]);
  assert.equal(eyesShut(pass, (a[0] + a[1]) / 2), true);
  assert.equal(eyesShut(take, (b[0] + b[1]) / 2), true);
  setActiveTier("adult");
  try {
    assert.equal(decodeAction("pair:pass-joint:f").dance, "take-joint");
    assert.deepEqual(decodeAction("pair:pass-joint:l").pair, {
      emote: "pass-joint",
      role: "lead",
    });
  } finally {
    setActiveTier("teen");
  }
});

test("a peer's pass-the-joint action plays nothing at 13+", () => {
  assert.deepEqual(decodeAction("pair:pass-joint:f"), { mood: "idle" });
  // nor by naming its moves as a plain dance
  for (const move of ["pass-joint", "take-joint"])
    assert.deepEqual(decodeAction(`dance:${move}`), { mood: "dance" });
  assert.equal(decodeAction("dance:hug").dance, "hug");
  assert.equal(decodeAction("pair:hug:f").dance, "hug");
});
