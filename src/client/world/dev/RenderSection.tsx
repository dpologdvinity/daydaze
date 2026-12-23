// The dev panel's render controls: exposure, fog, the field of view and every
// light in the scene with its own switch, color swatch and intensity. Edits
// only touch the running scene and are lost on a room change or reload.
// Development only.
import { useState } from "react";
import * as THREE from "three";
import { canvas, patch, useDev } from "./store.ts";
import { Section, SliderRow } from "./widgets.tsx";

/** The fog taken out by the switch, put back when it is switched on again. */
let stashedFog: THREE.Scene["fog"] = null;

function LightRow({ light }: { light: THREE.Light }) {
  const name = light.name || light.type;
  return (
    <div className="dp-light-row">
      <label className="dp-light-name" title={name}>
        <input
          type="checkbox"
          checked={light.visible}
          onChange={(e) => {
            light.visible = e.target.checked;
            patch({});
          }}
        />
        <span>{name}</span>
      </label>
      <input
        type="color"
        className="dp-color"
        aria-label={`${name} color`}
        value={`#${light.color.getHexString()}`}
        onChange={(e) => {
          light.color.set(e.target.value);
          patch({});
        }}
      />
      <input
        type="range"
        className="dp-range"
        aria-label={`${name} intensity`}
        min={0}
        max={Math.max(10, light.intensity * 2)}
        step={0.1}
        value={light.intensity}
        onChange={(e) => {
          light.intensity = Number(e.target.value);
          patch({});
        }}
      />
      <span className="dp-mono" style={{ textAlign: "right", fontSize: 10.5 }}>
        {light.intensity.toFixed(1)}
      </span>
    </div>
  );
}

export function RenderSection() {
  // re-reads the live values on every stats tick
  const { freeCam } = useDev();
  const [lightFilter, setLightFilter] = useState("");
  const { scene, gl } = canvas;
  const camera = canvas.camera();
  if (!scene || !gl) return null;
  const lights: THREE.Light[] = [];
  scene.traverse((o) => {
    if (o instanceof THREE.Light) lights.push(o);
  });
  const q = lightFilter.trim().toLowerCase();
  const visibleLights = q
    ? lights.filter((l) => `${l.name} ${l.type}`.toLowerCase().includes(q))
    : lights;
  const fogOn = scene.fog !== null;

  return (
    <>
      <Section
        title="Rendering"
        right={
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              gl.toneMappingExposure = 1;
              patch({});
            }}
          >
            Reset exposure
          </button>
        }
      >
        <SliderRow
          label="Exposure"
          min={0}
          max={3}
          step={0.05}
          value={gl.toneMappingExposure}
          onChange={(v) => {
            gl.toneMappingExposure = v;
            patch({});
          }}
        />
        {camera instanceof THREE.PerspectiveCamera && (
          <div className="dp-field">
            <SliderRow
              label="FOV"
              min={10}
              max={120}
              step={1}
              value={camera.fov}
              display={`${camera.fov.toFixed(0)}°`}
              onChange={(v) => {
                camera.fov = v;
                camera.updateProjectionMatrix();
                patch({});
              }}
            />
            {!freeCam && (
              <span className="dp-muted" style={{ fontSize: 10.5 }}>
                Game camera controls FOV unless Free cam is on.
              </span>
            )}
          </div>
        )}
        <div className="dp-row">
          <label className="dp-chip" data-checked={fogOn}>
            <input
              type="checkbox"
              checked={fogOn}
              disabled={!fogOn && stashedFog === null}
              onChange={(e) => {
                if (e.target.checked) {
                  scene.fog = stashedFog;
                  stashedFog = null;
                } else {
                  stashedFog = scene.fog;
                  scene.fog = null;
                }
                patch({});
              }}
            />
            <span>Fog</span>
          </label>
        </div>
      </Section>

      <Section title="Lights" count={lights.length}>
        {lights.length > 6 && (
          <input
            type="search"
            className="dp-input"
            aria-label="Filter lights"
            placeholder="Filter lights…"
            value={lightFilter}
            onChange={(e) => setLightFilter(e.target.value)}
          />
        )}
        <div className="dp-light-list">
          {visibleLights.map((l) => (
            <LightRow key={l.uuid} light={l} />
          ))}
          {visibleLights.length === 0 && (
            <div className="dp-muted" style={{ fontSize: 11 }}>
              No matching lights.
            </div>
          )}
        </div>
      </Section>
    </>
  );
}
