// Pure camera framing presets, screenshot resolution presets, and turntable
// orbit math for the dev panel. Development only; no React or three.js imports.

/** Dev camera shots around the player; the first four mirror the game's views. */
export const CAMERA_PRESETS = [
  "room",
  "full",
  "face",
  "detail",
  "top-down",
] as const;

export type CameraPreset = (typeof CAMERA_PRESETS)[number];

/** Button text per preset. */
export const CAMERA_PRESET_LABELS: Record<CameraPreset, string> = {
  room: "Room",
  full: "Full",
  face: "Face",
  detail: "Detail",
  "top-down": "Top-down",
};

/** x, y, z in meters. */
export type Vec3Tuple = readonly [number, number, number];

/** The point to frame: world x, y, z of her feet and her yaw in radians. */
export type CameraTarget = {
  x: number;
  y: number;
  z: number;
  yaw: number;
};

/** A camera placement: where it sits and what it looks at. */
export type CameraShot = {
  eye: Vec3Tuple;
  look: Vec3Tuple;
};

/** `value`, or `fallback` when it is NaN or infinite. */
function finiteOr(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Computes world-space eye and look positions for a dev camera preset around
 * a target `{ x, y, z, yaw }`, where `yaw` matches player forward `(sin, cos)`.
 */
export function computeCameraPreset(
  preset: CameraPreset,
  target: CameraTarget,
): CameraShot {
  const x = finiteOr(target.x);
  const y = finiteOr(target.y);
  const z = finiteOr(target.z);
  const yaw = finiteOr(target.yaw);

  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  // Perpendicular to forward on the XZ plane: her left, which is the camera's
  // right when it looks back at her from the front (so the offsets below put
  // the camera to her left).
  const rx = fz;
  const rz = -fx;

  switch (preset) {
    case "room":
      return {
        eye: [x - fx * 6.5 + rx * 3.5, y + 3.4, z - fz * 6.5 + rz * 3.5],
        look: [x, y + 1.1, z],
      };
    case "full":
      return {
        eye: [x + fx * 3.2 + rx * 1.1, y + 1.25, z + fz * 3.2 + rz * 1.1],
        look: [x, y + 0.95, z],
      };
    case "face":
      return {
        eye: [x + fx * 1.05 + rx * 0.12, y + 1.56, z + fz * 1.05 + rz * 0.12],
        look: [x, y + 1.52, z],
      };
    case "detail":
      return {
        eye: [x + fx * 1.25 + rx * 0.55, y + 1.15, z + fz * 1.25 + rz * 0.55],
        look: [x, y + 0.9, z],
      };
    case "top-down":
      return {
        eye: [x - fx * 0.6, y + 14, z - fz * 0.6],
        look: [x, y, z],
      };
  }
}

/** Screenshot sizes; null width and height mean "the current viewport". */
export const SHOT_RES_PRESETS = [
  { id: "viewport", label: "Viewport", width: null, height: null },
  { id: "720p", label: "1280×720", width: 1280, height: 720 },
  { id: "1080p", label: "1920×1080", width: 1920, height: 1080 },
  { id: "phone", label: "390×844", width: 390, height: 844 },
] as const;

export type ShotResPresetId = (typeof SHOT_RES_PRESETS)[number]["id"];

/** Type guard for a preset id string. */
export function isShotResPresetId(value: string): value is ShotResPresetId {
  return SHOT_RES_PRESETS.some((p) => p.id === value);
}

/** Resolves a screenshot resolution preset against the current viewport size. */
export function getShotResolution(
  id: ShotResPresetId,
  viewportWidth: number,
  viewportHeight: number,
): { width: number; height: number; resized: boolean } {
  const preset = SHOT_RES_PRESETS.find((p) => p.id === id);
  if (!preset || preset.width === null || preset.height === null) {
    return {
      width: Math.max(1, Math.round(finiteOr(viewportWidth, 1))),
      height: Math.max(1, Math.round(finiteOr(viewportHeight, 1))),
      resized: false,
    };
  }
  return { width: preset.width, height: preset.height, resized: true };
}

/** Rotates `eye` horizontally around `look` by `deltaSec * radPerSec` (radians, height kept); returns `eye` itself when the angle is 0. */
export function stepTurntableOrbit(
  eye: Vec3Tuple,
  look: Vec3Tuple,
  deltaSec: number,
  radPerSec: number,
): Vec3Tuple {
  const dt = finiteOr(deltaSec);
  const speed = finiteOr(radPerSec);
  const angle = dt * speed;
  if (angle === 0) return eye;
  const dx = finiteOr(eye[0]) - finiteOr(look[0]);
  const dz = finiteOr(eye[2]) - finiteOr(look[2]);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [
    finiteOr(look[0]) + dx * cos - dz * sin,
    finiteOr(eye[1]),
    finiteOr(look[2]) + dx * sin + dz * cos,
  ];
}
