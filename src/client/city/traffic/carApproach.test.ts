// A canceled car approach must not leave an old walk target behind.
import assert from "node:assert/strict";
import test from "node:test";
import type { Walker } from "../../../game/walker.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import {
  advanceCarApproach,
  approachStillOwned,
  cancelCarApproach,
  ownsCarApproach,
  startCarApproach,
  stopCarApproach,
} from "./carApproach.ts";
import { driving } from "../../world/driving.ts";

test("canceling an active car approach clears its walk target", () => {
  const walker: Pick<Walker, "target"> = { target: [4, 8] };
  driving.approaching = true;
  cancelCarApproach(walker, walker.target);
  assert.equal(walker.target, null);
  assert.equal(driving.approaching, false);
});

test("canceling an inactive car approach preserves unrelated walks", () => {
  const walker: Pick<Walker, "target"> = { target: [4, 8] };
  driving.approaching = true;
  cancelCarApproach(walker, null);
  assert.deepEqual(walker.target, [4, 8]);
  assert.equal(driving.approaching, true);
});

test("a replacement destination is not owned by the car approach", () => {
  const original = [4, 8] as const;
  const walker: Pick<Walker, "target"> = { target: [9, 3] };
  assert.equal(ownsCarApproach(walker, original), false);
  cancelCarApproach(walker, original);
  assert.deepEqual(walker.target, [9, 3]);
});

test("startCarApproach sets driving.approaching and calls walkToPoint with first waypoint", () => {
  driving.approaching = false;
  const walker: Pick<Walker, "pos" | "target"> = {
    pos: [8, 12],
    target: null,
  };
  let calledWith: Vec2 | null = null;
  const approach = startCarApproach(walker, [14, 5.4], (pt) => {
    calledWith = pt;
    walker.target = pt;
  });

  assert.equal(driving.approaching, true);
  assert.ok(calledWith !== null);
  assert.ok(approach.waypoints.length >= 1);
  assert.deepEqual(calledWith, approach.waypoints[0]);
  assert.deepEqual(approach.target, approach.waypoints[0]);
  assert.deepEqual(
    approach.waypoints[approach.waypoints.length - 1],
    [14, 5.4],
  );
});

test("advanceCarApproach shifts to next waypoint and resets approaching when interrupted", () => {
  driving.approaching = true;
  const walker: Pick<Walker, "pos" | "target"> = {
    pos: [0, 0],
    target: [0, 10],
  };
  const waypoints: [number, number][] = [
    [0, 10],
    [5, 10],
  ];
  const approach = { waypoints, target: waypoints[0] };

  let nextCalled: Vec2 | null = null;
  // still far from current waypoint [0, 10]
  advanceCarApproach(walker, approach, (pt) => {
    nextCalled = pt;
  });
  assert.equal(nextCalled, null);
  assert.deepEqual(approach.target, [0, 10]);

  // walker reaches current waypoint
  walker.pos = [0, 9.5];
  advanceCarApproach(walker, approach, (pt) => {
    nextCalled = pt;
    walker.target = pt;
  });
  assert.deepEqual(nextCalled, [5, 10]);
  assert.deepEqual(approach.target, [5, 10]);
  assert.equal(driving.approaching, true);

  // player clicks elsewhere -> advanceCarApproach resets driving.approaching
  walker.target = [99, 99];
  const cont = advanceCarApproach(walker, approach, () => {});
  assert.equal(cont, false);
  assert.equal(driving.approaching, false);
});

test("a waypoint reached in one step still advances the approach", () => {
  driving.approaching = true;
  const waypoints: Vec2[] = [
    [0, 10],
    [5, 10],
  ];
  const approach = { waypoints, target: waypoints[0] };
  // stepWalker arrived and cleared the target before this frame saw it
  const walker: Pick<Walker, "pos" | "target"> = { pos: [0, 10], target: null };
  let next: Vec2 | null = null;
  const cont = advanceCarApproach(walker, approach, (pt) => {
    next = pt;
    walker.target = pt;
  });
  assert.equal(cont, true);
  assert.deepEqual(next, [5, 10]);
  assert.equal(driving.approaching, true);
});

test("a walk stopped short of its waypoint ends the approach", () => {
  driving.approaching = true;
  const waypoints: Vec2[] = [[0, 10]];
  const approach = { waypoints, target: waypoints[0] };
  const walker: Pick<Walker, "pos" | "target"> = { pos: [0, 4], target: null };
  assert.equal(
    advanceCarApproach(walker, approach, () => {}),
    false,
  );
  assert.equal(driving.approaching, false);
});

test("a new click or movement key replaces the approach, an arrival keeps it", () => {
  const target: Vec2 = [0, 10];
  const pos: Vec2 = [0, 4];
  assert.equal(approachStillOwned({ pos, target: [3, 3] }, target), false);
  assert.equal(approachStillOwned({ pos, target: [0, 10] }, target), true);
  // a movement key clears the target short of the waypoint
  assert.equal(approachStillOwned({ pos, target: null }, target), false);
  assert.equal(
    approachStillOwned({ pos: [0, 9.5], target: null }, target),
    true,
  );
});

test("stopCarApproach resets approaching flag", () => {
  driving.approaching = true;
  stopCarApproach();
  assert.equal(driving.approaching, false);
});

test("advanceCarApproach ends when the final waypoint is reached", () => {
  driving.approaching = true;
  const waypoints: Vec2[] = [[0, 10]];
  const approach = { waypoints, target: waypoints[0] };
  const walker: Pick<Walker, "pos" | "target"> = {
    pos: [0, 10],
    target: null,
  };
  assert.equal(
    advanceCarApproach(walker, approach, () => {}),
    false,
  );
  assert.equal(driving.approaching, false);
  assert.equal(approach.waypoints.length, 0);
});
