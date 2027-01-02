// Unit tests for pure venue heist stealth mechanics (stealth.ts).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NOT_WANTED, STAR_HEAT, starsOf } from "../wanted/wanted.ts";
import {
  ALARM_MIN_STARS,
  GUARD_FOV_RAD,
  GUARD_RANGE_M,
  PICKPOCKET_MS,
  PICKPOCKET_REACH_M,
  alarmHeat,
  cameraYawAt,
  canPickpocket,
  detectThreat,
  guardPoseAt,
  inVisionCone,
  laserActiveAt,
  normalizeAngle,
  segmentHitsCircle,
  stepPickpocket,
  type CameraSpec,
  type GuardSpec,
  type LaserSpec,
} from "./stealth.ts";

describe("stealth geometry and detection", () => {
  it("normalizes angles into [-pi, pi]", () => {
    assert.ok(Math.abs(normalizeAngle(0)) < 1e-9);
    assert.ok(Math.abs(normalizeAngle(Math.PI * 2)) < 1e-9);
    assert.ok(Math.abs(normalizeAngle(Math.PI * 1.5) + Math.PI / 2) < 1e-9);
    assert.ok(Math.abs(normalizeAngle(-Math.PI * 1.5) - Math.PI / 2) < 1e-9);
  });

  it("checks vision cones with yaw=0 facing +z, range, angle, and blockers", () => {
    // Directly ahead within range.
    assert.equal(
      inVisionCone([0, 0], 0, [0, 4], GUARD_FOV_RAD, GUARD_RANGE_M),
      true,
    );
    // Right on top of the guard always spots.
    assert.equal(
      inVisionCone([2, 3], 0, [2, 3], GUARD_FOV_RAD, GUARD_RANGE_M),
      true,
    );
    // Beyond range does not spot.
    assert.equal(
      inVisionCone(
        [0, 0],
        0,
        [0, GUARD_RANGE_M + 0.5],
        GUARD_FOV_RAD,
        GUARD_RANGE_M,
      ),
      false,
    );
    // Behind or outside the 60-degree cone does not spot.
    assert.equal(
      inVisionCone([0, 0], 0, [0, -2], GUARD_FOV_RAD, GUARD_RANGE_M),
      false,
    );
    assert.equal(
      inVisionCone([0, 0], 0, [4, 2], GUARD_FOV_RAD, GUARD_RANGE_M),
      false,
    );
    // Wall blocker between guard and target hides the player.
    const wall = [
      [-1, 1.5],
      [1, 1.5],
      [1, 2.0],
      [-1, 2.0],
    ] as const;
    assert.equal(
      inVisionCone([0, 0], 0, [0, 4], GUARD_FOV_RAD, GUARD_RANGE_M, [wall]),
      false,
    );
  });

  it("computes standing sweeping guards and patrolling guards without allocating", () => {
    const standing: GuardSpec = {
      id: "g1",
      label: "Bouncer",
      waypoints: [[1, 2]],
      speed: 0,
      baseYaw: 0,
      sweepArc: Math.PI / 2,
      sweepPeriodS: 4,
    };
    const out = { x: 0, z: 0, yaw: 0 };
    assert.equal(guardPoseAt(standing, 0, out), out);
    assert.equal(out.x, 1);
    assert.equal(out.z, 2);
    assert.ok(Math.abs(out.yaw) < 1e-9);
    guardPoseAt(standing, 1, out);
    assert.ok(Math.abs(out.yaw - Math.PI / 4) < 1e-6);

    const patrol: GuardSpec = {
      id: "g2",
      label: "Guard",
      waypoints: [
        [0, 0],
        [4, 0],
      ],
      speed: 2,
    };
    // Moves east along +x -> yaw = pi/2.
    guardPoseAt(patrol, 1, out);
    assert.ok(Math.abs(out.x - 2) < 1e-6);
    assert.ok(Math.abs(out.yaw - Math.PI / 2) < 1e-6);
    // Ping-pongs back west -> yaw = -pi/2.
    guardPoseAt(patrol, 3, out);
    assert.ok(Math.abs(out.x - 2) < 1e-6);
    assert.ok(Math.abs(out.yaw + Math.PI / 2) < 1e-6);

    // Empty waypoints fall back cleanly to origin.
    const empty: GuardSpec = {
      id: "g3",
      label: "Empty",
      waypoints: [],
      speed: 0,
    };
    const pose = guardPoseAt(empty, 5);
    assert.deepEqual(pose, { x: 0, z: 0, yaw: 0 });

    // Coincident waypoints and non-positive camera sweep period stay finite.
    const zeroLen: GuardSpec = {
      id: "g4",
      label: "Stuck",
      waypoints: [
        [2, 3],
        [2, 3],
      ],
      speed: 2,
      baseYaw: 0.5,
    };
    assert.deepEqual(guardPoseAt(zeroLen, 1), { x: 2, z: 3, yaw: 0.5 });
    assert.ok(
      Math.abs(
        cameraYawAt(
          {
            id: "c0",
            position: [0, 0],
            centerYaw: 0.7,
            sweepArc: 1,
            periodS: 0,
          },
          3,
        ) - 0.7,
      ) < 1e-9,
    );
  });

  it("sweeps security camera yaw over its period", () => {
    const cam: CameraSpec = {
      id: "c1",
      position: [0, 0],
      centerYaw: 1,
      sweepArc: 1,
      periodS: 8,
    };
    assert.ok(Math.abs(cameraYawAt(cam, 0) - 1) < 1e-9);
    assert.ok(Math.abs(cameraYawAt(cam, 2) - 1.5) < 1e-9);
    assert.ok(Math.abs(cameraYawAt(cam, 6) - 0.5) < 1e-9);
  });

  it("cycles lasers on/off and tests segment-circle collision", () => {
    const laser: LaserSpec = {
      id: "l1",
      from: [0, 0],
      to: [4, 0],
      onMs: 1000,
      offMs: 1000,
    };
    assert.equal(laserActiveAt(laser, 0), true);
    assert.equal(laserActiveAt(laser, 999), true);
    assert.equal(laserActiveAt(laser, 1000), false);
    assert.equal(laserActiveAt(laser, 1999), false);
    assert.equal(laserActiveAt(laser, 2000), true);

    assert.equal(segmentHitsCircle([0, 0], [4, 0], [2, 0.2], 0.35), true);
    assert.equal(segmentHitsCircle([0, 0], [4, 0], [2, 1.0], 0.35), false);
    assert.equal(segmentHitsCircle([2, 2], [2, 2], [2, 2.2], 0.35), true);
    // Degenerate zero-cycle laser stays inactive.
    assert.equal(
      laserActiveAt(
        { id: "l0", from: [0, 0], to: [1, 0], onMs: 0, offMs: 0 },
        0,
      ),
      false,
    );
  });

  it("allows keycard pickpocketing only from behind within reach", () => {
    // Target at origin facing +z (yaw=0): behind is -z.
    assert.equal(canPickpocket([0, 0], 0, [0, -1.0]), true);
    // Directly in front is blocked.
    assert.equal(canPickpocket([0, 0], 0, [0, 1.0]), false);
    // Behind but out of reach is blocked.
    assert.equal(
      canPickpocket([0, 0], 0, [0, -(PICKPOCKET_REACH_M + 0.5)]),
      false,
    );
    // Exact same spot is eligible.
    assert.equal(canPickpocket([1, 1], 0, [1, 1]), true);
  });

  it("advances pickpocket hold over 2.5 s and resets when interrupted", () => {
    const mid = stepPickpocket(0, 1250, true);
    assert.equal(mid.elapsedMs, 1250);
    assert.equal(mid.progress, 0.5);
    assert.equal(mid.lifted, false);

    const done = stepPickpocket(mid.elapsedMs, 1500, true);
    assert.equal(done.elapsedMs, PICKPOCKET_MS);
    assert.equal(done.progress, 1);
    assert.equal(done.lifted, true);

    const reset = stepPickpocket(mid.elapsedMs, 100, false);
    assert.deepEqual(reset, { elapsedMs: 0, progress: 0, lifted: false });
  });

  it("detects guard, camera, and laser threats and escalates wanted heat", () => {
    const layout = {
      guards: [
        {
          id: "g",
          label: "Guard",
          waypoints: [[0, 0]] as const,
          speed: 0,
          baseYaw: 0,
          sweepArc: 0,
          range: 5,
        },
      ],
      cameras: [
        {
          id: "c",
          position: [10, 0] as const,
          centerYaw: 0,
          sweepArc: 0,
          periodS: 4,
          range: 4,
        },
      ],
      lasers: [
        {
          id: "l",
          from: [20, 0] as const,
          to: [24, 0] as const,
          onMs: 1000,
          offMs: 1000,
        },
      ],
    };
    assert.equal(detectThreat(layout, [0, 2], 0), "vision");
    assert.equal(detectThreat(layout, [10, 2], 0), "camera");
    assert.equal(detectThreat(layout, [22, 0.1], 0), "laser");
    assert.equal(detectThreat(layout, [22, 0.1], 1.5), null);
    assert.equal(detectThreat(layout, [-10, -10], 0), null);

    const alarmed = alarmHeat(NOT_WANTED);
    assert.equal(alarmed.heat, STAR_HEAT[ALARM_MIN_STARS]);
    assert.equal(starsOf(alarmed), ALARM_MIN_STARS);
    // Does not lower already-higher heat.
    const alreadyHigh = { ...NOT_WANTED, heat: STAR_HEAT[5], peak: 5 };
    assert.equal(alarmHeat(alreadyHigh), alreadyHigh);
  });
});
