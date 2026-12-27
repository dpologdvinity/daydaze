// Dance moves: every picker move has an id, label and clip, clips loop cleanly,
// name only rig joints, and sample finite poses that repeat each period.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clipOf } from "./clips.ts";
import {
  ALL_DANCE_MOVES,
  DANCE_MOVE_IDS,
  GAME_CLIP_IDS,
  JOINTS,
  createPose,
  danceMove,
  isDanceMoveId,
  PICKER_DANCE_MOVES,
  poseAt,
  type DanceMove,
  type Pose,
} from "./moves.ts";
import { isOneOf } from "../core/typed.ts";

const FRAME = 1 / 60;
const EPS = 1e-9;

function flatten(p: Pose): number[] {
  return [...p.root, ...JOINTS.flatMap((j) => p.joints[j])];
}

function maxDelta(a: Pose, b: Pose): number {
  const x = flatten(a);
  const y = flatten(b);
  return Math.max(...x.map((v, i) => Math.abs(v - (y[i] ?? 0))));
}

test("every move in the picker has a matching id, label and clip", () => {
  assert.deepEqual(
    ALL_DANCE_MOVES.map((m) => m.id),
    [...DANCE_MOVE_IDS],
  );
  assert.equal(new Set(DANCE_MOVE_IDS).size, DANCE_MOVE_IDS.length);
  for (const m of ALL_DANCE_MOVES) assert.notEqual(m.label.trim(), "");
});

test("every clip loops: positive period, keys start at 0 and stay inside it", () => {
  for (const m of ALL_DANCE_MOVES) {
    assert.ok(m.period > 0, `${m.id} period`);
    assert.equal(m.keys[0]?.at, 0, `${m.id} first key`);
    for (let i = 1; i < m.keys.length; i++) {
      const prev = m.keys[i - 1];
      const key = m.keys[i];
      assert.ok(key && prev && key.at > prev.at, `${m.id} keys ascend`);
      assert.ok(key.at < m.period, `${m.id} key inside the loop`);
    }
  }
});

test("every joint named in a clip is a rig joint", () => {
  for (const m of ALL_DANCE_MOVES) {
    for (const key of m.keys) {
      for (const name of Object.keys(key.joints ?? {})) {
        assert.ok(isOneOf(JOINTS, name), `${m.id} joint ${name}`);
      }
    }
  }
});

test("a sampled pose is finite and has every joint", () => {
  for (const m of ALL_DANCE_MOVES) {
    const p = poseAt(m, 0.37);
    for (const v of flatten(p)) assert.ok(Number.isFinite(v), m.id);
    assert.equal(Object.keys(p.joints).length, JOINTS.length);
  }
});

test("sampling one period later or earlier gives the same pose", () => {
  for (const m of ALL_DANCE_MOVES) {
    const t = m.period * 0.31;
    assert.ok(maxDelta(poseAt(m, t), poseAt(m, t + m.period)) < 1e-6, m.id);
    assert.ok(maxDelta(poseAt(m, t), poseAt(m, t - m.period)) < 1e-6, m.id);
  }
});

test("the wrap from the last key back to the first is continuous", () => {
  for (const m of ALL_DANCE_MOVES) {
    const before = poseAt(m, m.period - FRAME / 10);
    const after = poseAt(m, m.period + FRAME / 10);
    assert.ok(maxDelta(before, after) < (m.captured ? 0.08 : 0.02), m.id);
  }
});

test("moves ease between keys with no frame-to-frame jumps", () => {
  // 0.15 rad per frame is a fast flick; anything bigger would read as a glitch
  for (const m of ALL_DANCE_MOVES) {
    let prev = poseAt(m, 0);
    for (let t = FRAME; t < m.period * 2; t += FRAME) {
      const now = poseAt(m, t);
      // captured dances keep real flicks (a salsa forearm, a body snap)
      const limit = m.captured ? 0.5 : 0.15;
      assert.ok(maxDelta(prev, now) < limit, `${m.id} at ${t.toFixed(3)}`);
      prev = now;
    }
  }
});

test("poseAt writes into the given pose and returns it, without a new one", () => {
  const out = createPose();
  const got = poseAt(danceMove("voguing"), 0.5, out);
  assert.equal(got, out);
  assert.deepEqual(got, poseAt(danceMove("voguing"), 0.5));
});

test("the same time always gives the same pose", () => {
  const m = danceMove("twerk");
  assert.deepEqual(poseAt(m, 0.123), poseAt(m, 0.123));
});

test("a key's own values are reached exactly at its time", () => {
  const m: DanceMove = {
    id: "two-step",
    label: "test",
    period: 2,
    keys: [
      { at: 0, joints: { head: [1, 0, 0] } },
      { at: 1, joints: { head: [3, 0, 0] } },
    ],
  };
  assert.equal(poseAt(m, 0).joints.head[0], 1);
  assert.equal(poseAt(m, 1).joints.head[0], 3);
  // halfway between keys, the eased value is halfway too
  assert.ok(Math.abs(poseAt(m, 0.5).joints.head[0] - 2) < EPS);
});

test("danceMove finds a move by id and rejects unknown ids", () => {
  assert.equal(danceMove("slow-dance").id, "slow-dance");
  // Reflect.apply takes untyped arguments: the id is deliberately not a DanceMoveId
  assert.throws(() => Reflect.apply(danceMove, undefined, ["not-a-dance"]));
  assert.equal(isDanceMoveId("body-roll"), true);
  assert.equal(isDanceMoveId("__proto__"), false);
  assert.equal(isDanceMoveId(3), false);
});

test("captured moves are baked clips: no 13-joint keys, loops capped", () => {
  for (const m of ALL_DANCE_MOVES) {
    if (!m.captured) continue;
    assert.equal(m.keys.length, 1, `${m.id} keys`);
    assert.ok(clipOf(m.id), `${m.id} baked`);
  }
  assert.ok(
    ALL_DANCE_MOVES.every((m) => m.period <= 8.1),
    "loops capped",
  );
});

test("NPC emotes play as moves but stay out of the Dance picker", () => {
  const picker = new Set(PICKER_DANCE_MOVES.map((m) => m.id));
  for (const id of ["clap", "cheer", "bartending"] as const) {
    assert.equal(isDanceMoveId(id), true, id);
    assert.equal(picker.has(id), false, id);
  }
  assert.ok(picker.has("charleston"));
});

test("clip ids the game names stay generated", () => {
  for (const id of [
    "walk-relaxed",
    "walk-brisk",
    "walk-catwalk",
    "walk-normal",
    "walk-sexy",
    "walk-easy",
    "walk-feminine",
    "walk-casual",
  ])
    assert.equal(clipOf(id)?.kind, "walk", id);
  for (const id of [
    "pose-arms-down",
    "pose-over-shoulder",
    "pose-arms-raised",
    "pose-wave",
    "sit-lean-back",
    "sit-elbows",
    "sit-crossed",
    "lay-arched",
  ])
    assert.ok(clipOf(id), id);
  for (const id of [
    "salsa",
    "salsa-turns",
    "lambada",
    "expressive",
    "belly-dance",
    "breakdance",
    "afrobeat",
    "body-wave",
    "salsa-solo",
    "hip-hop",
    "side-to-side",
    "samba",
  ])
    assert.equal(isDanceMoveId(id), true, id);
});

test("game clips resolve, carry real keys and stay out of the Dance picker", () => {
  const want = [
    "dig",
    "spike",
    "sing",
    "tuck",
    "dive-pencil",
    "dive-swan",
    "dive-backflip",
    "dive-twist",
    "stir",
    "chop",
    "aim-pistol",
    "aim-rifle",
    "hands-up",
    "farm-plant",
    "farm-water",
    "farm-harvest",
    "climb",
    "throw",
    "fishing-cast",
    "fishing-idle",
    "interact",
    "pick-up",
  ];
  assert.deepEqual([...GAME_CLIP_IDS].sort(), [...want].sort());
  const picker = new Set(PICKER_DANCE_MOVES.map((m) => m.id));
  for (const id of GAME_CLIP_IDS) {
    const move = danceMove(id);
    assert.ok(!picker.has(id), `${id} is in the picker`);
    // a captured one plays from the clip file
    if (move.captured) {
      assert.ok(clipOf(id), `${id} baked`);
      continue;
    }
    // a real pose, not the still placeholder: some joint leaves rest
    const pose = poseAt(move, move.period / 3);
    const furthest = Math.max(...flatten(pose).map(Math.abs));
    assert.ok(furthest > 0.3, `${id} barely moves (${furthest})`);
  }
});

test("hug wraps both arms forward and inward around the partner without overreaching", () => {
  const hug = danceMove("hug");
  for (const t of [0, hug.period * 0.25, hug.period * 0.5, hug.period * 0.75]) {
    const p = poseAt(hug, t);
    // Upper arms swing forward (negative X) to clear the partner's torso
    assert.ok(p.joints.lArm[0] <= -0.8, `lArm X at ${t}: ${p.joints.lArm[0]}`);
    assert.ok(p.joints.rArm[0] <= -0.8, `rArm X at ${t}: ${p.joints.rArm[0]}`);
    // Forearms bend inward (positive Z left, negative Z right) to wrap around the back
    assert.ok(
      p.joints.lFore[2] >= 0.8,
      `lFore Z at ${t}: ${p.joints.lFore[2]}`,
    );
    assert.ok(
      p.joints.rFore[2] <= -0.8,
      `rFore Z at ${t}: ${p.joints.rFore[2]}`,
    );
    // Neither arm overreaches past the partner's back
    assert.ok(
      p.joints.lArm[0] >= -1.2,
      `lArm X overreach at ${t}: ${p.joints.lArm[0]}`,
    );
    assert.ok(
      p.joints.rArm[0] >= -1.2,
      `rArm X overreach at ${t}: ${p.joints.rArm[0]}`,
    );
    assert.ok(
      p.joints.lFore[2] <= 1.15,
      `lFore Z overreach at ${t}: ${p.joints.lFore[2]}`,
    );
    assert.ok(
      p.joints.rFore[2] >= -1.15,
      `rFore Z overreach at ${t}: ${p.joints.rFore[2]}`,
    );
  }
});
