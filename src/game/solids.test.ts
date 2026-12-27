// Tests for pure 3D solid volume solver: MTV push-out, 8 m spatial grid,
// support height, climbing candidates, front-side auto-sit, and unstick.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BODY_RADIUS } from "./world/areaTypes.ts";
import {
  BODY_HEIGHT,
  CLIMB_MAX_HEIGHT,
  CLIMB_REACH,
  KNEE_HEIGHT,
  SEAT_EXIT_GRACE,
  SEAT_FRONT_DOT,
  autoSitCandidate,
  circleVsSolidMtv,
  climbTarget,
  queryNearbySolids,
  supportAt,
  unstickFromSolids,
  type MtvResult,
  type SolidVolume,
} from "./solids.ts";

const EPS = 1e-6;

function boxSolid(
  id: string,
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  opts: Partial<Omit<SolidVolume, "id" | "shape">> & { yaw?: number } = {},
): SolidVolume {
  const { yaw = 0, ...rest } = opts;
  return {
    id,
    shape: { kind: "obb", cx, cz, hx, hz, yaw },
    baseY: 0,
    topY: 1,
    role: "solid",
    climbable: true,
    ...rest,
  };
}

function cylSolid(
  id: string,
  cx: number,
  cz: number,
  r: number,
  opts: Partial<Omit<SolidVolume, "id" | "shape">> = {},
): SolidVolume {
  return {
    id,
    shape: { kind: "cylinder", cx, cz, r },
    baseY: 0,
    topY: 1,
    role: "solid",
    climbable: true,
    ...opts,
  };
}

function polySolid(
  id: string,
  points: readonly (readonly [number, number])[],
  opts: Partial<Omit<SolidVolume, "id" | "shape">> = {},
): SolidVolume {
  return {
    id,
    shape: { kind: "poly", points },
    baseY: 0,
    topY: 1,
    role: "solid",
    climbable: false,
    ...opts,
  };
}

describe("constants", () => {
  it("exports spec values", () => {
    assert.equal(KNEE_HEIGHT, 0.5);
    assert.equal(CLIMB_MAX_HEIGHT, 1.5);
    assert.equal(BODY_HEIGHT, 1.7);
    assert.equal(SEAT_EXIT_GRACE, 0.65);
    assert.equal(SEAT_FRONT_DOT, 0.35);
    assert.equal(CLIMB_REACH, 0.75);
  });
});

describe("circleVsSolidMtv", () => {
  it("pushes out of an axis-aligned OBB face to exact radius", () => {
    const solid = boxSolid("b", 0, 0, 1, 2);
    const out: MtvResult = { x: 0, z: 0, depth: 0 };
    const hit = circleVsSolidMtv(1.2, 0, BODY_RADIUS, solid, out);
    assert.equal(hit, true);
    assert.ok(Math.abs(out.x - 1) < EPS);
    assert.ok(Math.abs(out.z) < EPS);
    assert.ok(Math.abs(out.depth - (BODY_RADIUS - 0.2)) < EPS);

    const resolvedX = 1.2 + out.x * out.depth;
    const resolvedZ = 0 + out.z * out.depth;
    assert.ok(Math.abs(resolvedX - (1 + BODY_RADIUS)) < EPS);
    assert.ok(Math.abs(resolvedZ) < EPS);
    assert.equal(
      circleVsSolidMtv(resolvedX + 1e-9, resolvedZ, BODY_RADIUS, solid, out),
      false,
    );
  });

  it("pushes out of a rotated OBB (yaw = PI/2 faces +x) accurately", () => {
    // At yaw = PI/2, local hz = 2 extends along +x/-x, local hx = 0.5 extends along +z/-z.
    const solid = boxSolid("rot", 0, 0, 0.5, 2, { yaw: Math.PI / 2 });
    const out: MtvResult = { x: 0, z: 0, depth: 0 };
    // Touch the +x end face (at x = 2)
    assert.equal(circleVsSolidMtv(2.1, 0, BODY_RADIUS, solid, out), true);
    assert.ok(Math.abs(out.x - 1) < EPS);
    assert.ok(Math.abs(out.z) < EPS);
    assert.ok(Math.abs(out.depth - (BODY_RADIUS - 0.1)) < EPS);
    // Far from the narrow +z side (at z = 1.0, outside hx = 0.5 + radius = 0.85)
    assert.equal(circleVsSolidMtv(0, 1.0, BODY_RADIUS, solid, out), false);
    // Overlapping the narrow +z side (at z = 0.7)
    assert.equal(circleVsSolidMtv(0, 0.7, BODY_RADIUS, solid, out), true);
    assert.ok(Math.abs(out.z - 1) < EPS);
    assert.ok(Math.abs(out.depth - (BODY_RADIUS - 0.2)) < EPS);
  });

  it("pushes out of a circle placed inside an OBB to the nearest face", () => {
    const solid = boxSolid("in", 0, 0, 1, 2);
    const out: MtvResult = { x: 0, z: 0, depth: 0 };
    assert.equal(circleVsSolidMtv(0.6, 0, BODY_RADIUS, solid, out), true);
    assert.ok(Math.abs(out.x - 1) < EPS);
    assert.ok(Math.abs(out.z) < EPS);
    assert.ok(Math.abs(out.depth - (0.4 + BODY_RADIUS)) < EPS);
  });

  it("pushes out of a cylinder to exact sum of radii", () => {
    const solid = cylSolid("c", 2, 0, 0.5);
    const out: MtvResult = { x: 0, z: 0, depth: 0 };
    assert.equal(circleVsSolidMtv(2.6, 0, BODY_RADIUS, solid, out), true);
    assert.ok(Math.abs(out.x - 1) < EPS);
    assert.ok(Math.abs(out.z) < EPS);
    assert.ok(Math.abs(out.depth - (0.5 + BODY_RADIUS - 0.6)) < EPS);
    assert.equal(circleVsSolidMtv(3.5, 0, BODY_RADIUS, solid, out), false);
  });

  it("pushes out of a polygon edge and from inside a polygon", () => {
    const solid = polySolid("p", [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]);
    const out: MtvResult = { x: 0, z: 0, depth: 0 };
    // Outside near +z edge
    assert.equal(circleVsSolidMtv(0, 1.1, BODY_RADIUS, solid, out), true);
    assert.ok(Math.abs(out.x) < EPS);
    assert.ok(Math.abs(out.z - 1) < EPS);
    assert.ok(Math.abs(out.depth - (BODY_RADIUS - 0.1)) < EPS);
    // Inside near -x edge
    assert.equal(circleVsSolidMtv(-0.8, 0, BODY_RADIUS, solid, out), true);
    assert.ok(Math.abs(out.x + 1) < EPS);
    assert.ok(Math.abs(out.z) < EPS);
    assert.ok(Math.abs(out.depth - (0.2 + BODY_RADIUS)) < EPS);
    // Clear
    assert.equal(circleVsSolidMtv(0, 2.0, BODY_RADIUS, solid, out), false);
  });
});

describe("queryNearbySolids", () => {
  it("finds a rotated OBB crossing 8 m bucket boundaries and deduplicates", () => {
    const crossing = boxSolid("cross", 8, 8, 1.5, 3, { yaw: Math.PI / 4 });
    const far = boxSolid("far", 100, 100, 1, 1);
    const dyn = cylSolid("dyn", 7, 7, 0.5);
    const statics = [crossing, far];
    const dynamics = [dyn];
    const out: SolidVolume[] = [];

    const count1 = queryNearbySolids(statics, dynamics, 7.5, 7.5, 1.0, out);
    assert.equal(count1, 2);
    assert.deepEqual(out.map((s) => s.id).sort(), ["cross", "dyn"]);

    // Querying from the opposite bucket corner still finds it once.
    const count2 = queryNearbySolids(statics, [], 9.5, 9.5, 1.0, out);
    assert.equal(count2, 1);
    assert.equal(out[0].id, "cross");
  });
});

describe("supportAt", () => {
  it("returns groundY when clear, picks highest <= feetY + KNEE_HEIGHT, ignores higher/far", () => {
    const statics: SolidVolume[] = [
      boxSolid("step", 0, 0, 1, 1, { topY: 0.4 }),
      boxSolid("low2", 0, 0, 0.8, 0.8, { topY: 0.48 }),
      boxSolid("high", 0, 0, 1, 1, { topY: 0.9 }),
      boxSolid("far", 10, 0, 1, 1, { topY: 0.35 }),
    ];

    assert.deepEqual(supportAt([], [], 0, 0, 0, 0.14, BODY_RADIUS), {
      y: 0.14,
      id: null,
    });
    assert.deepEqual(supportAt(statics, [], 0, 0, 0, 0, BODY_RADIUS), {
      y: 0.48,
      id: "low2",
    });
    // Standing higher puts the 0.90 m box within KNEE_HEIGHT.
    assert.deepEqual(supportAt(statics, [], 0, 0, 0.5, 0, BODY_RADIUS), {
      y: 0.9,
      id: "high",
    });
    // Far off center ignores all boxes.
    assert.deepEqual(supportAt(statics, [], 5, 0, 0, 0.04, BODY_RADIUS), {
      y: 0.04,
      id: null,
    });
  });
});

describe("climbTarget", () => {
  it("returns a waist-high climbable solid ahead within CLIMB_REACH", () => {
    const crate = boxSolid("crate", 0, 1.5, 1, 0.8, {
      topY: 0.9,
      climbable: true,
    });
    // Player at (0, 0.2) facing +z (yaw = 0); front face is at z = 0.7 (0.5 m ahead)
    const target = climbTarget([crate], [], 0, 0.2, 0, 0, BODY_RADIUS);
    assert.ok(target !== null);
    assert.equal(target.solid.id, "crate");
    assert.equal(target.landing[1], 0.9);
  });

  it("returns null when facing away", () => {
    const crate = boxSolid("crate", 0, 1.5, 1, 0.8, {
      topY: 0.9,
      climbable: true,
    });
    // Facing -z (yaw = PI)
    assert.equal(
      climbTarget([crate], [], 0, 0.2, Math.PI, 0, BODY_RADIUS),
      null,
    );
  });

  it("returns null when topY <= KNEE_HEIGHT or topY > CLIMB_MAX_HEIGHT", () => {
    const low = boxSolid("low", 0, 1.5, 1, 0.8, { topY: 0.5, climbable: true });
    const tall = boxSolid("tall", 0, 1.5, 1, 0.8, {
      topY: 1.55,
      climbable: true,
    });
    assert.equal(climbTarget([low], [], 0, 0.2, 0, 0, BODY_RADIUS), null);
    assert.equal(climbTarget([tall], [], 0, 0.2, 0, 0, BODY_RADIUS), null);
  });

  it("returns null when another solid blocks headroom above topY", () => {
    const crate = boxSolid("crate", 0, 1.5, 1, 0.8, {
      topY: 0.9,
      climbable: true,
    });
    const overhang = boxSolid("overhang", 0, 1.5, 1, 0.8, {
      baseY: 1.8,
      topY: 2.5,
      climbable: false,
    });
    assert.equal(
      climbTarget([crate, overhang], [], 0, 0.2, 0, 0, BODY_RADIUS),
      null,
    );
  });
});

describe("autoSitCandidate", () => {
  const bench = boxSolid("bench", 0, 0, 1, 0.35, {
    baseY: 0,
    topY: 0.48,
    role: "seat",
    seatId: "bench-1",
    seatFacing: [0, 1], // faces +z
  });

  it("matches front-side approach within vertical tolerance", () => {
    const hit = autoSitCandidate([bench], 0, 0.55, 0, BODY_RADIUS, null, 0);
    assert.equal(hit?.id, "bench");
  });

  it("rejects back and side contacts", () => {
    assert.equal(
      autoSitCandidate([bench], 0, -0.55, 0, BODY_RADIUS, null, 0),
      null,
    );
    assert.equal(
      autoSitCandidate([bench], 1.2, 0, 0, BODY_RADIUS, null, 0),
      null,
    );
  });

  it("rejects when standing above seat baseY + 0.30", () => {
    assert.equal(
      autoSitCandidate([bench], 0, 0.55, 0.48, BODY_RADIUS, null, 0),
      null,
    );
  });

  it("matches approaching either front end of a long 5 m bench while rejecting back and sides", () => {
    const longBench = boxSolid("long-bench", 0, 0, 2.5, 0.35, {
      baseY: 0,
      topY: 0.48,
      role: "seat",
      seatId: "long-bench-1",
      seatFacing: [0, 1],
    });
    // Near left and right front ends (center-to-player dot would be < 0.35)
    assert.equal(
      autoSitCandidate([longBench], -2.2, 0.55, 0, BODY_RADIUS, null, 0)?.id,
      "long-bench",
    );
    assert.equal(
      autoSitCandidate([longBench], 2.2, 0.55, 0, BODY_RADIUS, null, 0)?.id,
      "long-bench",
    );
    // Back face near end and side ends reject
    assert.equal(
      autoSitCandidate([longBench], -2.2, -0.55, 0, BODY_RADIUS, null, 0),
      null,
    );
    assert.equal(
      autoSitCandidate([longBench], -2.7, 0, 0, BODY_RADIUS, null, 0),
      null,
    );
    assert.equal(
      autoSitCandidate([longBench], 2.7, 0, 0, BODY_RADIUS, null, 0),
      null,
    );
  });

  it("rejects during seat exit cooldown or when occupied", () => {
    assert.equal(
      autoSitCandidate([bench], 0, 0.55, 0, BODY_RADIUS, "bench-1", 0.3),
      null,
    );
    assert.equal(
      autoSitCandidate(
        [bench],
        0,
        0.55,
        0,
        BODY_RADIUS,
        null,
        0,
        new Set(["bench-1"]),
      ),
      null,
    );
    // Once cooldown expires, matches again.
    assert.equal(
      autoSitCandidate([bench], 0, 0.55, 0, BODY_RADIUS, "bench-1", 0)?.id,
      "bench",
    );
  });
});

describe("unstickFromSolids", () => {
  it("pushes a circle spawned inside a solid out to the nearest clear edge within 2 m", () => {
    const wall = boxSolid("wall", 0, 0, 0.8, 2, { topY: 3 });
    const [ux, uz] = unstickFromSolids([wall], [], 0.3, 0, 0, BODY_RADIUS);
    assert.ok(Math.abs(ux - (0.8 + BODY_RADIUS)) < EPS);
    assert.ok(Math.abs(uz) < EPS);
    assert.ok(Math.hypot(ux - 0.3, uz - 0) <= 2);
  });

  it("leaves position unchanged when clear or trapped further than 2 m", () => {
    assert.deepEqual(unstickFromSolids([], [], 1, 2, 0, BODY_RADIUS), [1, 2]);
    const big = boxSolid("big", 0, 0, 5, 5, { topY: 3 });
    assert.deepEqual(
      unstickFromSolids([big], [], 0, 0, 0, BODY_RADIUS),
      [0, 0],
    );
  });
});

describe("edge cases for query, MTV, and climb landing", () => {
  it("handles non-finite query inputs and invalid circle radii safely", () => {
    const crate = boxSolid("crate", 0, 0, 1, 1, { topY: 1 });
    const out: SolidVolume[] = [];
    assert.equal(queryNearbySolids([crate], [], Number.NaN, 0, 1, out), 0);
    const mtv = { x: 0, z: 0, depth: 0 };
    assert.equal(circleVsSolidMtv(0, 0, 0, crate, mtv), false);
    assert.equal(
      circleVsSolidMtv(Number.POSITIVE_INFINITY, 0, 0.3, crate, mtv),
      false,
    );
  });

  it("resolves exact polygon boundary overlap and empty polygon safely", () => {
    const mtv = { x: 0, z: 0, depth: 0 };
    const emptyPoly: SolidVolume = {
      id: "empty-poly",
      shape: { kind: "poly", points: [] },
      baseY: 0,
      topY: 1,
      role: "solid",
      climbable: false,
    };
    assert.equal(circleVsSolidMtv(0, 0, 0.3, emptyPoly, mtv), false);
    const square: SolidVolume = {
      id: "sq-poly",
      shape: {
        kind: "poly",
        points: [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ],
      },
      baseY: 0,
      topY: 0.9,
      role: "solid",
      climbable: true,
    };
    // Center sitting right on an edge -> distSq < DIST_SQ_EPS fallback
    assert.equal(circleVsSolidMtv(1, 0, BODY_RADIUS, square, mtv), true);
    assert.equal(mtv.depth, BODY_RADIUS);
    // Climb landing onto polygon and cylinder shapes
    const polyClimb = climbTarget([square], [], 0, -1.35, 0, 0, BODY_RADIUS);
    assert.equal(polyClimb?.solid.id, "sq-poly");
    assert.equal(polyClimb?.landing[1], 0.9);
    const cyl: SolidVolume = {
      id: "barrel",
      shape: { kind: "cylinder", cx: 0, cz: 1.2, r: 0.5 },
      baseY: 0,
      topY: 0.95,
      role: "solid",
      climbable: true,
    };
    const cylClimb = climbTarget([cyl], [], 0, 0.3, 0, 0, BODY_RADIUS);
    assert.equal(cylClimb?.solid.id, "barrel");
    assert.equal(cylClimb?.landing[1], 0.95);
    // Player center inside climbable solid falls back to direction toward center
    const insideClimb = climbTarget([square], [], 0, -0.5, 0, 0, BODY_RADIUS);
    assert.equal(insideClimb?.solid.id, "sq-poly");
  });
});
