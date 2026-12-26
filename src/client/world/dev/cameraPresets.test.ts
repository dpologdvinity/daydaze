// Tests for pure dev panel camera presets, screenshot resolution presets,
// and turntable orbit stepping.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CAMERA_PRESETS,
  computeCameraPreset,
  getShotResolution,
  isShotResPresetId,
  stepTurntableOrbit,
} from "./cameraPresets.ts";

function dist(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

test("computeCameraPreset returns finite eye/look vectors for every preset", () => {
  const target = { x: 2, y: 0, z: -4, yaw: 0 };
  for (const preset of CAMERA_PRESETS) {
    const shot = computeCameraPreset(preset, target);
    for (const v of [...shot.eye, ...shot.look]) {
      assert.ok(Number.isFinite(v), `${preset} produced non-finite value`);
    }
    assert.ok(dist(shot.eye, shot.look) > 0.5, `${preset} too close to target`);
  }
});

test("computeCameraPreset orders heights and distances as expected", () => {
  const target = { x: 0, y: 0, z: 0, yaw: 0 };
  const room = computeCameraPreset("room", target);
  const full = computeCameraPreset("full", target);
  const face = computeCameraPreset("face", target);
  const detail = computeCameraPreset("detail", target);
  const top = computeCameraPreset("top-down", target);

  assert.ok(dist(room.eye, room.look) > dist(full.eye, full.look));
  assert.ok(dist(full.eye, full.look) > dist(face.eye, face.look));
  assert.ok(dist(detail.eye, detail.look) < dist(full.eye, full.look));
  assert.ok(top.eye[1] > room.eye[1] + 8);
  assert.ok(face.eye[1] > full.eye[1]);
});

test("computeCameraPreset rotates eye around target with yaw", () => {
  const a = computeCameraPreset("face", { x: 0, y: 0, z: 0, yaw: 0 });
  const b = computeCameraPreset("face", {
    x: 0,
    y: 0,
    z: 0,
    yaw: Math.PI / 2,
  });
  // At yaw=0 eye is primarily +Z; at yaw=PI/2 eye is primarily +X.
  assert.ok(a.eye[2] > 0.8);
  assert.ok(b.eye[0] > 0.8);
  assert.ok(Math.abs(dist(a.eye, a.look) - dist(b.eye, b.look)) < 1e-9);
});

test("computeCameraPreset sanitizes non-finite target fields", () => {
  const shot = computeCameraPreset("full", {
    x: Number.NaN,
    y: Number.POSITIVE_INFINITY,
    z: Number.NEGATIVE_INFINITY,
    yaw: Number.NaN,
  });
  for (const v of [...shot.eye, ...shot.look]) {
    assert.ok(Number.isFinite(v));
  }
});

test("getShotResolution and isShotResPresetId resolve all presets", () => {
  assert.equal(isShotResPresetId("viewport"), true);
  assert.equal(isShotResPresetId("720p"), true);
  assert.equal(isShotResPresetId("1080p"), true);
  assert.equal(isShotResPresetId("phone"), true);
  assert.equal(isShotResPresetId("8k"), false);

  assert.deepEqual(getShotResolution("viewport", 1024, 768), {
    width: 1024,
    height: 768,
    resized: false,
  });
  assert.deepEqual(getShotResolution("720p", 1024, 768), {
    width: 1280,
    height: 720,
    resized: true,
  });
  assert.deepEqual(getShotResolution("1080p", 1024, 768), {
    width: 1920,
    height: 1080,
    resized: true,
  });
  assert.deepEqual(getShotResolution("phone", 1024, 768), {
    width: 390,
    height: 844,
    resized: true,
  });
});

test("stepTurntableOrbit preserves radius and Y while rotating around look", () => {
  const eye = [0, 3, 5] as const;
  const look = [0, 1, 0] as const;
  const rotated = stepTurntableOrbit(eye, look, Math.PI / 2, 1);
  assert.ok(Math.abs(rotated[0] - -5) < 1e-9);
  assert.equal(rotated[1], 3);
  assert.ok(Math.abs(rotated[2]) < 1e-9);

  assert.deepEqual(stepTurntableOrbit(eye, look, 0, 1), eye);
  assert.deepEqual(stepTurntableOrbit(eye, look, Number.NaN, 1), eye);
});
