// Extra View tab controls for the dev panel: HUD hide toggle, camera presets,
// turntable auto-orbit, resolution-specific PNG screenshot capture, and 3D
// debug overlay toggles. Development only.
import { useState } from "react";
import * as THREE from "three";
import {
  CAMERA_PRESETS,
  CAMERA_PRESET_LABELS,
  SHOT_RES_PRESETS,
  getShotResolution,
  isShotResPresetId,
  type ShotResPresetId,
} from "./cameraPresets.ts";
import { objectBox } from "./sceneUtil.ts";
import {
  MAX_TURNTABLE_SPEED,
  MIN_TURNTABLE_SPEED,
  actions,
  canvas,
  patch,
  useDev,
} from "./store.ts";
import { CopyButton, Section, SliderRow } from "./widgets.tsx";

/**
 * Captures the canvas as a PNG, optionally resizing the renderer temporarily
 * to a preset resolution and restoring size, pixel ratio, and camera aspect
 * immediately after reading back the frame. The frame is a direct scene render,
 * so it has none of the post effects (bloom, tone mapping, occlusion) the live
 * view shows.
 */
export function captureScreenshot(preset: ShotResPresetId): void {
  const { scene, gl } = canvas;
  const camera = canvas.camera();
  if (!scene || !gl || !camera) return;

  const prevSize = new THREE.Vector2();
  gl.getSize(prevSize);
  const prevDpr = gl.getPixelRatio();
  const res = getShotResolution(preset, prevSize.x, prevSize.y);
  const prevAspect =
    camera instanceof THREE.PerspectiveCamera ? camera.aspect : null;

  let dataUrl: string;
  try {
    if (res.resized) {
      gl.setPixelRatio(1);
      gl.setSize(res.width, res.height, false);
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.aspect = res.width / res.height;
        camera.updateProjectionMatrix();
      }
    }
    gl.render(scene, camera);
    dataUrl = gl.domElement.toDataURL("image/png");
  } finally {
    if (res.resized) {
      gl.setPixelRatio(prevDpr);
      gl.setSize(prevSize.x, prevSize.y, false);
      if (camera instanceof THREE.PerspectiveCamera && prevAspect !== null) {
        camera.aspect = prevAspect;
        camera.updateProjectionMatrix();
      }
      gl.render(scene, camera);
    }
  }

  const a = document.createElement("a");
  a.href = dataUrl;
  const tag = res.resized ? `-${res.width}x${res.height}` : "";
  a.download = `daydaze${tag}-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
  a.click();
}

/** The View tab's extra sections: capture, camera presets and turntable, debug overlays. */
export function ViewExtras() {
  const {
    camera,
    hideHud,
    turntable,
    turntableSpeed,
    showWalkArea,
    showShadowFrustums,
    showNormals,
    selection,
  } = useDev();
  const [shotRes, setShotRes] = useState<ShotResPresetId>("viewport");

  const selectionSize = selection
    ? objectBox(selection.object, selection.instanceId, new THREE.Box3())
        .getSize(new THREE.Vector3())
        .toArray()
        .map((n) => n.toFixed(2))
        .join(" × ")
    : null;

  return (
    <>
      <Section title="Capture & HUD">
        <div className="dp-row">
          <label className="dp-chip" data-checked={hideHud}>
            <input
              type="checkbox"
              checked={hideHud}
              onChange={(e) => patch({ hideHud: e.target.checked })}
            />
            <span>Hide HUD</span>
          </label>
          <CopyButton label="Copy cam pos" getText={() => camera} />
        </div>
        <div className="dp-row" style={{ flexWrap: "nowrap" }}>
          <select
            aria-label="Screenshot resolution"
            className="dp-select"
            value={shotRes}
            onChange={(e) => {
              if (isShotResPresetId(e.target.value)) setShotRes(e.target.value);
            }}
          >
            {SHOT_RES_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="dp-btn dp-btn-accent"
            onClick={() => captureScreenshot(shotRes)}
          >
            Screenshot PNG
          </button>
        </div>
      </Section>

      <Section title="Camera presets & turntable">
        <div className="dp-row" style={{ gap: 4 }}>
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="dp-btn dp-btn-sm"
              onClick={() => actions.applyPreset?.(preset)}
            >
              {CAMERA_PRESET_LABELS[preset]}
            </button>
          ))}
        </div>
        <div className="dp-row">
          <label className="dp-chip" data-checked={turntable}>
            <input
              type="checkbox"
              checked={turntable}
              onChange={(e) =>
                patch({
                  turntable: e.target.checked,
                  ...(e.target.checked ? { freeCam: true } : {}),
                })
              }
            />
            <span>Turntable</span>
          </label>
        </div>
        {turntable && (
          <SliderRow
            label="Speed"
            min={MIN_TURNTABLE_SPEED}
            max={MAX_TURNTABLE_SPEED}
            step={0.1}
            value={turntableSpeed}
            display={`${turntableSpeed.toFixed(1)} r/s`}
            onChange={(v) => patch({ turntableSpeed: v })}
          />
        )}
      </Section>

      <Section title="Debug overlays">
        <div className="dp-row">
          <label className="dp-chip" data-checked={showWalkArea}>
            <input
              type="checkbox"
              checked={showWalkArea}
              onChange={(e) => patch({ showWalkArea: e.target.checked })}
            />
            <span>Walk area</span>
          </label>
          <label className="dp-chip" data-checked={showShadowFrustums}>
            <input
              type="checkbox"
              checked={showShadowFrustums}
              onChange={(e) => patch({ showShadowFrustums: e.target.checked })}
            />
            <span>Shadow frustums</span>
          </label>
          <label className="dp-chip" data-checked={showNormals}>
            <input
              type="checkbox"
              checked={showNormals}
              onChange={(e) => patch({ showNormals: e.target.checked })}
            />
            <span>Normals</span>
          </label>
        </div>
        {selectionSize && (
          <div className="dp-mono dp-muted" style={{ fontSize: 10.5 }}>
            Selected box: {selectionSize} m
          </div>
        )}
      </Section>
    </>
  );
}
